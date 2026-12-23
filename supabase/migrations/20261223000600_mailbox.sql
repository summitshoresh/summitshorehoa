-- Mail-style folders, flags and drafts for private messages.
-- Folder state belongs to each participant: archiving or deleting a conversation
-- never changes the other person's copy.

alter table public.direct_thread_participants
  add column flagged_at timestamptz,
  add column archived_at timestamptz,
  add column trashed_at timestamptz;

create table public.message_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid references public.profiles (id) on delete set null,
  subject text not null default '' check (char_length(subject) <= 200),
  body text not null default '' check (char_length(body) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index message_drafts_user_idx on public.message_drafts (user_id, updated_at desc);
create index message_drafts_recipient_idx on public.message_drafts (recipient_id);
create trigger set_updated_at before update on public.message_drafts for each row execute function private.set_updated_at();

alter table public.message_drafts enable row level security;
revoke all on public.message_drafts from anon, authenticated;
grant select on public.message_drafts to authenticated;
grant all on public.message_drafts to service_role;
create policy message_drafts_select on public.message_drafts for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()));

create function public.save_draft(p_id uuid, p_recipient_id uuid, p_subject text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active(); v_id uuid;
begin
  if p_id is not null then
    update public.message_drafts set recipient_id = p_recipient_id, subject = p_subject, body = p_body
    where id = p_id and user_id = v_uid returning id into v_id;
    if v_id is null then
      raise exception 'draft_not_found' using errcode = 'P0001';
    end if;
    return v_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 3));
  if (select count(*) from public.message_drafts where user_id = v_uid) >= 50 then
    raise exception 'draft_limit' using errcode = 'P0001';
  end if;
  insert into public.message_drafts (user_id, recipient_id, subject, body)
  values (v_uid, p_recipient_id, p_subject, p_body) returning id into v_id;
  return v_id;
end $$;

create function public.delete_draft(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.message_drafts where id = p_id and user_id = private.assert_active();
end $$;

-- As before, and a new message now brings the conversation back to the recipient's
-- inbox even if they had archived or deleted it.
create or replace function private.post_message(p_thread_id uuid, p_body text, p_attachment_ids uuid[]) returns uuid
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
  update public.direct_thread_participants set last_read_at = now(), trashed_at = null
  where thread_id = p_thread_id and user_id = v_uid;
  update public.direct_thread_participants set archived_at = null, trashed_at = null
  where thread_id = p_thread_id and user_id = v_other;
  return v_message;
end $$;

create function public.change_thread(p_thread_id uuid, p_change text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active();
begin
  if p_change not in ('flag', 'unflag', 'archive', 'trash', 'restore', 'unread') then
    raise exception 'unknown_change' using errcode = 'P0001';
  end if;
  update public.direct_thread_participants p set
    flagged_at = case p_change when 'flag' then now() when 'unflag' then null else flagged_at end,
    archived_at = case when p_change = 'archive' then now() when p_change = 'restore' then null else archived_at end,
    trashed_at = case when p_change = 'trash' then now() when p_change in ('restore', 'archive') then null else trashed_at end,
    -- Just before the latest message received, so exactly that one counts as unread.
    last_read_at = case when p_change = 'unread' then coalesce(
      (select max(m.created_at) - interval '1 microsecond' from public.direct_messages m where m.thread_id = p.thread_id and m.sender_id <> v_uid),
      last_read_at) else last_read_at end
  where p.thread_id = p_thread_id and p.user_id = v_uid;
  if not found then
    raise exception 'thread_not_found' using errcode = 'P0001';
  end if;
end $$;

drop function public.my_threads(text, integer, integer);
create function public.mailbox_threads(p_folder text, p_query text, p_unread_only boolean, p_limit integer, p_offset integer)
returns table (id uuid, subject text, other_name text, preview text, last_message_at timestamptz, last_from_me boolean,
  unread boolean, flagged boolean, has_attachments boolean, message_count bigint, total_count bigint)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select t.id, t.subject, t.last_message_at, me.user_id, me.flagged_at, o.full_name,
      exists (select 1 from public.direct_messages u where u.thread_id = t.id and u.sender_id <> me.user_id and u.created_at > me.last_read_at) as unread
    from public.direct_thread_participants me
    join public.direct_threads t on t.id = me.thread_id
    join public.direct_thread_participants op on op.thread_id = t.id and op.user_id <> me.user_id
    join public.profiles o on o.id = op.user_id
    where me.user_id = private.assert_active()
      and case p_folder
        when 'inbox' then me.archived_at is null and me.trashed_at is null
          and exists (select 1 from public.direct_messages r where r.thread_id = t.id and r.sender_id <> me.user_id)
        when 'sent' then me.trashed_at is null
          and exists (select 1 from public.direct_messages s where s.thread_id = t.id and s.sender_id = me.user_id)
        when 'flagged' then me.flagged_at is not null and me.trashed_at is null
        when 'archive' then me.archived_at is not null and me.trashed_at is null
        when 'trash' then me.trashed_at is not null
        else false end
      and (coalesce(btrim(p_query), '') = ''
        or position(lower(btrim(p_query)) in lower(t.subject)) > 0
        or position(lower(btrim(p_query)) in lower(o.full_name)) > 0
        or exists (select 1 from public.direct_messages b where b.thread_id = t.id and position(lower(btrim(p_query)) in lower(b.body)) > 0))
  )
  select mine.id, mine.subject, mine.full_name,
    case when m.removed_at is not null then 'Message removed' when m.body = '' then 'Attachment' else left(m.body, 160) end,
    mine.last_message_at, m.sender_id = mine.user_id, mine.unread, mine.flagged_at is not null,
    exists (select 1 from public.message_attachments a join public.direct_messages am on am.id = a.message_id
      where am.thread_id = mine.id and am.removed_at is null),
    (select count(*) from public.direct_messages c where c.thread_id = mine.id),
    count(*) over ()
  from mine
  cross join lateral (select body, removed_at, sender_id from public.direct_messages where thread_id = mine.id order by created_at desc, id limit 1) m
  where not coalesce(p_unread_only, false) or mine.unread
  order by mine.last_message_at desc, mine.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

create or replace function public.unread_thread_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.direct_thread_participants me
  where me.user_id = auth.uid() and private.is_active() and me.archived_at is null and me.trashed_at is null and exists (
    select 1 from public.direct_messages u
    where u.thread_id = me.thread_id and u.sender_id <> me.user_id and u.created_at > me.last_read_at)
$$;

drop function public.get_thread(uuid);
create function public.get_thread(p_thread_id uuid)
returns table (subject text, other_id uuid, other_name text, other_role public.user_role, can_reply boolean, can_block boolean,
  blocked_by_me boolean, unread boolean, flagged boolean, archived boolean, trashed boolean)
language sql stable security definer set search_path = '' as $$
  select t.subject, o.id, o.full_name, o.role,
    o.status = 'active' and not private.is_blocked(me.user_id, o.id),
    o.role = 'homeowner' and private.viewer_role() = 'homeowner',
    exists (select 1 from public.member_blocks b where b.blocker_id = me.user_id and b.blocked_id = o.id),
    exists (select 1 from public.direct_messages u where u.thread_id = t.id and u.sender_id <> me.user_id and u.created_at > me.last_read_at),
    me.flagged_at is not null, me.archived_at is not null, me.trashed_at is not null
  from public.direct_thread_participants me
  join public.direct_threads t on t.id = me.thread_id
  join public.direct_thread_participants op on op.thread_id = t.id and op.user_id <> me.user_id
  join public.profiles o on o.id = op.user_id
  where me.thread_id = p_thread_id and me.user_id = private.assert_active()
$$;

revoke execute on function
  public.save_draft(uuid, uuid, text, text), public.delete_draft(uuid), public.change_thread(uuid, text),
  public.mailbox_threads(text, text, boolean, integer, integer), public.get_thread(uuid)
from public, anon, authenticated;
grant execute on function
  public.save_draft(uuid, uuid, text, text), public.delete_draft(uuid), public.change_thread(uuid, text),
  public.mailbox_threads(text, text, boolean, integer, integer), public.get_thread(uuid)
to authenticated;
