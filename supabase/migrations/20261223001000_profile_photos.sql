-- Profile photos. Every active member can see them, like names. Files live at <member id>/<photo id>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-photos', 'profile-photos', false, 524288, array['image/jpeg']);

alter table public.profiles add column photo_id uuid;

-- Sets or, with null, removes the caller's own photo. Returns the previous one so its file can be deleted.
create function public.set_profile_photo(p_photo_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active(); v_old uuid;
begin
  select photo_id into v_old from public.profiles where id = v_uid for update;
  update public.profiles set photo_id = p_photo_id where id = v_uid;
  return v_old;
end $$;

-- True only while this is the member's current photo and the caller is active.
create function public.is_current_photo(p_user_id uuid, p_photo_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_active() and exists (select 1 from public.profiles where id = p_user_id and photo_id = p_photo_id)
$$;

-- The three functions below are unchanged except that they also return the photo.
drop function public.member_directory();
create function public.member_directory() returns table (id uuid, full_name text, role public.user_role, photo_id uuid)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role, p.photo_id from public.profiles p
  where p.status = 'active' and p.id <> private.assert_active()
  order by p.full_name, p.id
$$;

drop function public.mailbox_threads(text, text, boolean, integer, integer);
create function public.mailbox_threads(p_folder text, p_query text, p_unread_only boolean, p_limit integer, p_offset integer)
returns table (id uuid, subject text, other_name text, preview text, last_message_at timestamptz, last_from_me boolean,
  unread boolean, flagged boolean, has_attachments boolean, message_count bigint, total_count bigint, other_id uuid, other_photo_id uuid)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select t.id, t.subject, t.last_message_at, me.user_id, me.flagged_at, o.full_name, o.id as other_id, o.photo_id,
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
    count(*) over (), mine.other_id, mine.photo_id
  from mine
  cross join lateral (select body, removed_at, sender_id from public.direct_messages where thread_id = mine.id order by created_at desc, id limit 1) m
  where not coalesce(p_unread_only, false) or mine.unread
  order by mine.last_message_at desc, mine.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

drop function public.get_thread(uuid);
create function public.get_thread(p_thread_id uuid)
returns table (subject text, other_id uuid, other_name text, other_role public.user_role, can_reply boolean, can_block boolean,
  blocked_by_me boolean, unread boolean, flagged boolean, archived boolean, trashed boolean, other_photo_id uuid)
language sql stable security definer set search_path = '' as $$
  select t.subject, o.id, o.full_name, o.role,
    o.status = 'active' and not private.is_blocked(me.user_id, o.id),
    o.role = 'homeowner' and private.viewer_role() = 'homeowner',
    exists (select 1 from public.member_blocks b where b.blocker_id = me.user_id and b.blocked_id = o.id),
    exists (select 1 from public.direct_messages u where u.thread_id = t.id and u.sender_id <> me.user_id and u.created_at > me.last_read_at),
    me.flagged_at is not null, me.archived_at is not null, me.trashed_at is not null, o.photo_id
  from public.direct_thread_participants me
  join public.direct_threads t on t.id = me.thread_id
  join public.direct_thread_participants op on op.thread_id = t.id and op.user_id <> me.user_id
  join public.profiles o on o.id = op.user_id
  where me.thread_id = p_thread_id and me.user_id = private.assert_active()
$$;

revoke execute on function
  public.set_profile_photo(uuid), public.is_current_photo(uuid, uuid), public.member_directory(),
  public.mailbox_threads(text, text, boolean, integer, integer), public.get_thread(uuid)
from public, anon, authenticated;
grant execute on function
  public.set_profile_photo(uuid), public.is_current_photo(uuid, uuid), public.member_directory(),
  public.mailbox_threads(text, text, boolean, integer, integer), public.get_thread(uuid)
to authenticated;
