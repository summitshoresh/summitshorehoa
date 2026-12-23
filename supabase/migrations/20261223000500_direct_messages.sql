-- Private one-to-one messages between members, with attachments, blocking and reporting.
-- Separate from "conversations", which are requests to the association.
--
-- Privacy: only the two participants can read a thread. Administrators can read
-- a message only after a participant has reported it.

create table public.direct_threads (
  id uuid primary key default gen_random_uuid(),
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  created_by uuid not null references public.profiles (id) on delete restrict,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index direct_threads_created_by_idx on public.direct_threads (created_by, created_at desc);

create table public.direct_thread_participants (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.direct_threads (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete restrict,
  last_read_at timestamptz not null default '-infinity',
  created_at timestamptz not null default now(),
  unique (thread_id, user_id)
);
create index direct_thread_participants_user_idx on public.direct_thread_participants (user_id);

create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.direct_threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete restrict,
  body text not null default '' check (char_length(body) <= 10000),
  removed_at timestamptz,
  created_at timestamptz not null default now()
);
create index direct_messages_thread_idx on public.direct_messages (thread_id, created_at desc);
create index direct_messages_sender_idx on public.direct_messages (sender_id, created_at desc);

create table public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  -- Empty between choosing a file and sending the message.
  message_id uuid references public.direct_messages (id) on delete cascade,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  -- Set by the server once the stored file's real contents have been checked.
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (message_id is null or verified_at is not null)
);
create index message_attachments_message_idx on public.message_attachments (message_id);
create index message_attachments_uploader_idx on public.message_attachments (uploaded_by, created_at desc);

create table public.member_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index member_blocks_blocked_idx on public.member_blocks (blocked_id);

create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.direct_messages (id) on delete cascade,
  reported_by uuid not null references public.profiles (id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  -- Kept as evidence, since removing a message clears its text.
  message_body text not null,
  resolution text check (resolution in ('dismissed', 'removed')),
  resolved_by uuid references public.profiles (id) on delete restrict,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (message_id, reported_by),
  check ((resolution is null) = (resolved_at is null))
);
create index message_reports_open_idx on public.message_reports (created_at) where resolved_at is null;
create index message_reports_reported_by_idx on public.message_reports (reported_by);
create index message_reports_resolved_by_idx on public.message_reports (resolved_by);

-- Private bucket. No storage policies are created, so only the server can issue links to it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('message-attachments', 'message-attachments', false, 10485760, array[
  'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

-- ---------------------------------------------------------------- access

alter table public.direct_threads enable row level security;
alter table public.direct_thread_participants enable row level security;
alter table public.direct_messages enable row level security;
alter table public.message_attachments enable row level security;
alter table public.member_blocks enable row level security;
alter table public.message_reports enable row level security;

revoke all on public.direct_threads, public.direct_thread_participants, public.direct_messages,
  public.message_attachments, public.member_blocks, public.message_reports from anon, authenticated;
grant select on public.direct_threads, public.direct_thread_participants, public.direct_messages,
  public.message_attachments, public.member_blocks, public.message_reports to authenticated;
grant all on public.direct_threads, public.direct_thread_participants, public.direct_messages,
  public.message_attachments, public.member_blocks, public.message_reports to service_role;

create policy direct_thread_participants_select on public.direct_thread_participants for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()));

create policy direct_threads_select on public.direct_threads for select to authenticated using (
  exists (select 1 from public.direct_thread_participants p where p.thread_id = direct_threads.id)
);

create policy message_reports_select on public.message_reports for select to authenticated
  using ((select private.is_admin()));

create policy direct_messages_select on public.direct_messages for select to authenticated using (
  exists (select 1 from public.direct_thread_participants p where p.thread_id = direct_messages.thread_id)
  -- message_reports is visible to administrators only.
  or exists (select 1 from public.message_reports r where r.message_id = direct_messages.id)
);

-- Files follow their message. A removed message's files stay visible to administrators only.
create policy message_attachments_select on public.message_attachments for select to authenticated using (
  exists (
    select 1 from public.direct_messages m
    where m.id = message_attachments.message_id and (m.removed_at is null or (select private.is_admin()))
  )
);

create policy member_blocks_select on public.member_blocks for select to authenticated
  using (blocker_id = (select auth.uid()) and (select private.is_active()));

-- ---------------------------------------------------------------- functions

create function private.assert_active() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_active() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- Blocks apply between homeowners only, so nobody can cut off the association.
create function private.is_blocked(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.member_blocks
    where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)
  ) and not exists (select 1 from public.profiles where id in (p_a, p_b) and role <> 'homeowner')
$$;

create function private.post_message(p_thread_id uuid, p_body text, p_attachment_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := private.assert_active();
  v_other uuid;
  v_message uuid;
  v_ids uuid[] := coalesce(p_attachment_ids, '{}');
  v_linked integer;
begin
  if not exists (select 1 from public.direct_thread_participants where thread_id = p_thread_id and user_id = v_uid) then
    raise exception 'thread_not_found' using errcode = 'P0001';
  end if;
  select p.user_id into v_other from public.direct_thread_participants p
  join public.profiles m on m.id = p.user_id and m.status = 'active'
  where p.thread_id = p_thread_id and p.user_id <> v_uid;
  if v_other is null or private.is_blocked(v_uid, v_other) then
    raise exception 'recipient_unavailable' using errcode = 'P0001';
  end if;
  if btrim(coalesce(p_body, '')) = '' and cardinality(v_ids) = 0 then
    raise exception 'message_empty' using errcode = 'P0001';
  end if;
  if cardinality(v_ids) > 5 then
    raise exception 'too_many_attachments' using errcode = 'P0001';
  end if;
  -- Serialise per sender so parallel requests cannot slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 1));
  if (select count(*) from public.direct_messages where sender_id = v_uid and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'message_limit' using errcode = 'P0001';
  end if;

  insert into public.direct_messages (thread_id, sender_id, body)
  values (p_thread_id, v_uid, btrim(coalesce(p_body, ''))) returning id into v_message;
  update public.message_attachments set message_id = v_message
  where id = any (v_ids) and uploaded_by = v_uid and message_id is null and verified_at is not null;
  get diagnostics v_linked = row_count;
  if v_linked <> cardinality(v_ids) then
    raise exception 'attachment_unavailable' using errcode = 'P0001';
  end if;
  update public.direct_threads set last_message_at = now() where id = p_thread_id;
  update public.direct_thread_participants set last_read_at = now() where thread_id = p_thread_id and user_id = v_uid;
  return v_message;
end $$;

-- One recipient per thread: members cannot broadcast to the community.
create function public.start_thread(p_recipient_id uuid, p_subject text, p_body text, p_attachment_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active(); v_thread uuid;
begin
  if p_recipient_id = v_uid then
    raise exception 'recipient_unavailable' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 1));
  if private.viewer_role() = 'homeowner' and
     (select count(*) from public.direct_threads where created_by = v_uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'thread_limit' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.profiles where id = p_recipient_id) then
    raise exception 'recipient_unavailable' using errcode = 'P0001';
  end if;
  insert into public.direct_threads (subject, created_by) values (btrim(p_subject), v_uid) returning id into v_thread;
  insert into public.direct_thread_participants (thread_id, user_id) values (v_thread, v_uid), (v_thread, p_recipient_id);
  perform private.post_message(v_thread, p_body, p_attachment_ids);
  return v_thread;
end $$;

create function public.reply_to_thread(p_thread_id uuid, p_body text, p_attachment_ids uuid[]) returns uuid
language sql security definer set search_path = '' as $$
  select private.post_message(p_thread_id, p_body, p_attachment_ids)
$$;

create function public.mark_thread_read(p_thread_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.direct_thread_participants set last_read_at = now()
  where thread_id = p_thread_id and user_id = private.assert_active();
end $$;

-- Names and roles only: no email addresses or units.
create function public.member_directory() returns table (id uuid, full_name text, role public.user_role)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role from public.profiles p
  where p.status = 'active' and p.id <> private.assert_active()
  order by p.full_name, p.id
$$;

create function public.my_threads(p_query text, p_limit integer, p_offset integer)
returns table (id uuid, subject text, other_name text, preview text, last_message_at timestamptz, unread boolean, total_count bigint)
language sql stable security definer set search_path = '' as $$
  select t.id, t.subject, o.full_name,
    case when m.removed_at is not null then 'Message removed' when m.body = '' then 'Attachment' else left(m.body, 160) end,
    t.last_message_at,
    exists (select 1 from public.direct_messages u where u.thread_id = t.id and u.sender_id <> me.user_id and u.created_at > me.last_read_at),
    count(*) over ()
  from public.direct_thread_participants me
  join public.direct_threads t on t.id = me.thread_id
  join public.direct_thread_participants op on op.thread_id = t.id and op.user_id <> me.user_id
  join public.profiles o on o.id = op.user_id
  cross join lateral (select body, removed_at from public.direct_messages where thread_id = t.id order by created_at desc, id limit 1) m
  where me.user_id = private.assert_active()
    and (coalesce(btrim(p_query), '') = ''
      or position(lower(btrim(p_query)) in lower(t.subject)) > 0
      or position(lower(btrim(p_query)) in lower(o.full_name)) > 0)
  order by t.last_message_at desc, t.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

create function public.unread_thread_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.direct_thread_participants me
  where me.user_id = auth.uid() and private.is_active() and exists (
    select 1 from public.direct_messages u
    where u.thread_id = me.thread_id and u.sender_id <> me.user_id and u.created_at > me.last_read_at)
$$;

create function public.get_thread(p_thread_id uuid)
returns table (subject text, other_id uuid, other_name text, other_role public.user_role, can_reply boolean, can_block boolean, blocked_by_me boolean, unread boolean)
language sql stable security definer set search_path = '' as $$
  select t.subject, o.id, o.full_name, o.role,
    o.status = 'active' and not private.is_blocked(me.user_id, o.id),
    o.role = 'homeowner' and private.viewer_role() = 'homeowner',
    exists (select 1 from public.member_blocks b where b.blocker_id = me.user_id and b.blocked_id = o.id),
    exists (select 1 from public.direct_messages u where u.thread_id = t.id and u.sender_id <> me.user_id and u.created_at > me.last_read_at)
  from public.direct_thread_participants me
  join public.direct_threads t on t.id = me.thread_id
  join public.direct_thread_participants op on op.thread_id = t.id and op.user_id <> me.user_id
  join public.profiles o on o.id = op.user_id
  where me.thread_id = p_thread_id and me.user_id = private.assert_active()
$$;

create function public.set_member_block(p_user_id uuid, p_blocked boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active();
begin
  if not p_blocked then
    delete from public.member_blocks where blocker_id = v_uid and blocked_id = p_user_id;
    return;
  end if;
  if private.viewer_role() <> 'homeowner'
     or not exists (select 1 from public.profiles where id = p_user_id and role = 'homeowner') then
    raise exception 'cannot_block' using errcode = 'P0001';
  end if;
  insert into public.member_blocks (blocker_id, blocked_id) values (v_uid, p_user_id) on conflict do nothing;
end $$;

create function public.report_message(p_message_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active(); v_body text;
begin
  select m.body into v_body from public.direct_messages m
  join public.direct_thread_participants p on p.thread_id = m.thread_id and p.user_id = v_uid
  where m.id = p_message_id and m.sender_id <> v_uid and m.removed_at is null;
  if not found then
    raise exception 'message_not_found' using errcode = 'P0001';
  end if;
  insert into public.message_reports (message_id, reported_by, reason, message_body)
  values (p_message_id, v_uid, btrim(p_reason), v_body);
exception when unique_violation then
  raise exception 'already_reported' using errcode = 'P0001';
end $$;

create function public.open_reports()
returns table (id uuid, message_id uuid, reason text, message_body text, sender_id uuid, sender_name text, reporter_name text, sent_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  return query
    select r.id, r.message_id, r.reason, r.message_body, m.sender_id, s.full_name, p.full_name, m.created_at, r.created_at
    from public.message_reports r
    join public.direct_messages m on m.id = r.message_id
    join public.profiles s on s.id = m.sender_id
    join public.profiles p on p.id = r.reported_by
    where r.resolved_at is null order by r.created_at limit 100;
end $$;

create function public.resolve_report(p_id uuid, p_remove boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_message uuid;
begin
  perform private.assert_admin();
  select message_id into v_message from public.message_reports where id = p_id and resolved_at is null for update;
  if not found then
    raise exception 'report_not_open' using errcode = 'P0001';
  end if;
  if p_remove then
    update public.direct_messages set body = '', removed_at = now() where id = v_message;
  end if;
  -- Removing a message settles every open report about it.
  update public.message_reports
  set resolution = case when p_remove then 'removed' else 'dismissed' end, resolved_by = auth.uid(), resolved_at = now()
  where resolved_at is null and (id = p_id or (p_remove and message_id = v_message));
  perform private.write_audit(case when p_remove then 'message.removed' else 'report.dismissed' end, 'message', v_message,
    jsonb_build_object('report_id', p_id));
end $$;

-- Reserves a place for a file. Limits are enforced here rather than in the browser.
create function public.reserve_attachment(p_storage_path text, p_file_name text, p_mime_type text, p_size_bytes bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active(); v_id uuid;
begin
  if p_storage_path not like v_uid::text || '/%' then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 2));
  if (select count(*) from public.message_attachments where uploaded_by = v_uid and created_at > now() - interval '1 day') >= 50 then
    raise exception 'upload_limit' using errcode = 'P0001';
  end if;
  insert into public.message_attachments (uploaded_by, storage_path, file_name, mime_type, size_bytes)
  values (v_uid, p_storage_path, p_file_name, p_mime_type, p_size_bytes) returning id into v_id;
  return v_id;
end $$;

revoke execute on function
  private.assert_active(), private.is_blocked(uuid, uuid), private.post_message(uuid, text, uuid[]),
  public.start_thread(uuid, text, text, uuid[]), public.reply_to_thread(uuid, text, uuid[]), public.mark_thread_read(uuid),
  public.member_directory(), public.my_threads(text, integer, integer), public.unread_thread_count(), public.get_thread(uuid),
  public.set_member_block(uuid, boolean), public.report_message(uuid, text), public.open_reports(),
  public.resolve_report(uuid, boolean), public.reserve_attachment(text, text, text, bigint)
from public, anon, authenticated;

grant execute on function
  public.start_thread(uuid, text, text, uuid[]), public.reply_to_thread(uuid, text, uuid[]), public.mark_thread_read(uuid),
  public.member_directory(), public.my_threads(text, integer, integer), public.unread_thread_count(), public.get_thread(uuid),
  public.set_member_block(uuid, boolean), public.report_message(uuid, text), public.open_reports(),
  public.resolve_report(uuid, boolean), public.reserve_attachment(text, text, text, bigint)
to authenticated;
