-- Announcement workflow, event calendar and notification bell.

-- ---------------------------------------------------------------- notifications

-- Drives the bell's counter: everything newer than the last time it was opened.
alter table public.profiles add column notifications_seen_at timestamptz not null default now();

create function private.notify(p_user_ids uuid[], p_type public.notification_type, p_title text, p_body text, p_link text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, body, link_path)
  select p.id, p_type, left(p_title, 200), left(p_body, 1000), p_link
  from public.profiles p where p.id = any (p_user_ids) and p.status = 'active'
$$;

create function private.active_members_except(p_user_id uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(id), '{}') from public.profiles where status = 'active' and id <> p_user_id
$$;

create function public.new_notification_count() returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.notifications n join public.profiles p on p.id = n.user_id
  where p.id = auth.uid() and p.status = 'active' and n.created_at > p.notifications_seen_at
$$;

create function public.mark_notifications_seen() returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active();
begin
  update public.profiles set notifications_seen_at = clock_timestamp() where id = v_uid;
end $$;

-- Null marks everything as read.
create function public.mark_notifications_read(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_active();
begin
  update public.notifications set read_at = now()
  where user_id = v_uid and read_at is null and (p_id is null or id = p_id);
end $$;

-- ---------------------------------------------------------------- announcements

create function private.assert_staff() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_admin() or private.is_board_member()) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- Locks and returns an unpublished announcement the caller may change:
-- administrators any, board members their own unless it is awaiting review.
create function private.editable_announcement(p_id uuid) returns public.announcements
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_staff(); v_row public.announcements;
begin
  select * into v_row from public.announcements where id = p_id for update;
  if not found or not (private.is_admin() or v_row.created_by = v_uid) then
    raise exception 'announcement_not_found' using errcode = 'P0001';
  end if;
  if v_row.status = 'published' or (v_row.status = 'pending_approval' and not private.is_admin()) then
    raise exception 'announcement_locked' using errcode = 'P0001';
  end if;
  return v_row;
end $$;

create function public.save_announcement(p_id uuid, p_title text, p_content text, p_category public.announcement_category,
  p_audience public.announcement_audience, p_recipient_ids uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := private.assert_staff(); v_id uuid := p_id; v_row public.announcements;
begin
  if p_audience = 'selected_homeowners' and cardinality(coalesce(p_recipient_ids, '{}')) = 0 then
    raise exception 'recipients_required' using errcode = 'P0001';
  end if;
  if p_id is null then
    insert into public.announcements (title, content, category, audience, created_by)
    values (btrim(p_title), btrim(p_content), p_category, p_audience, v_uid) returning id into v_id;
  else
    v_row := private.editable_announcement(p_id);
    update public.announcements set title = btrim(p_title), content = btrim(p_content), category = p_category, audience = p_audience,
      status = case when v_row.status = 'pending_approval' then v_row.status else 'draft' end
    where id = p_id;
    delete from public.announcement_recipients where announcement_id = p_id;
  end if;
  if p_audience = 'selected_homeowners' then
    insert into public.announcement_recipients (announcement_id, user_id)
    select v_id, p.id from public.profiles p where p.id = any (p_recipient_ids) and p.status = 'active';
    if not found then
      raise exception 'recipients_required' using errcode = 'P0001';
    end if;
  end if;
  return v_id;
end $$;

create function public.submit_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.announcements := private.editable_announcement(p_id);
begin
  if v_row.status = 'pending_approval' then
    raise exception 'announcement_locked' using errcode = 'P0001';
  end if;
  update public.announcements set status = 'pending_approval', rejection_reason = null where id = p_id;
  perform private.notify((select array_agg(id) from public.profiles where role = 'super_admin' and id <> auth.uid()),
    'announcement', 'Announcement waiting for approval', v_row.title, '/admin/announcements/' || p_id);
  perform private.write_audit('announcement.submitted', 'announcement', p_id, jsonb_build_object('title', v_row.title));
end $$;

create function public.publish_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.announcements; v_uid uuid := auth.uid();
begin
  perform private.assert_admin();
  v_row := private.editable_announcement(p_id);
  update public.announcements set status = 'published', reviewed_by = v_uid, reviewed_at = now(), published_at = now(), rejection_reason = null
  where id = p_id;
  perform private.notify(
    case when v_row.audience = 'all_homeowners' then private.active_members_except(v_uid)
      else (select array_agg(user_id) from public.announcement_recipients where announcement_id = p_id and user_id <> v_uid) end,
    case when v_row.category = 'emergency' then 'alert'::public.notification_type else 'announcement' end,
    v_row.title, left(v_row.content, 200), '/announcements/' || p_id);
  perform private.write_audit('announcement.published', 'announcement', p_id, jsonb_build_object('title', v_row.title, 'audience', v_row.audience));
end $$;

create function public.reject_announcement(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.announcements;
begin
  perform private.assert_admin();
  v_row := private.editable_announcement(p_id);
  if v_row.status <> 'pending_approval' then
    raise exception 'announcement_locked' using errcode = 'P0001';
  end if;
  update public.announcements set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(), rejection_reason = btrim(p_reason) where id = p_id;
  perform private.notify(array[v_row.created_by], 'announcement', 'Announcement needs changes', v_row.title, '/admin/announcements/' || p_id);
  perform private.write_audit('announcement.rejected', 'announcement', p_id, jsonb_build_object('title', v_row.title));
end $$;

create function public.delete_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.announcements := private.editable_announcement(p_id);
begin
  delete from public.announcements where id = p_id;
  perform private.write_audit('announcement.deleted', 'announcement', p_id, jsonb_build_object('title', v_row.title));
end $$;

-- Takes a published announcement back to a draft and clears its notifications.
create function public.withdraw_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_title text;
begin
  perform private.assert_admin();
  update public.announcements set status = 'draft', published_at = null where id = p_id and status = 'published' returning title into v_title;
  if v_title is null then
    raise exception 'announcement_not_found' using errcode = 'P0001';
  end if;
  delete from public.notifications where link_path = '/announcements/' || p_id;
  perform private.write_audit('announcement.withdrawn', 'announcement', p_id, jsonb_build_object('title', v_title));
end $$;

-- ---------------------------------------------------------------- events

create type public.event_category as enum ('meeting', 'social', 'maintenance', 'deadline', 'other');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  location text not null default '' check (char_length(location) <= 200),
  category public.event_category not null default 'other',
  -- Local time at Summit Shores, deliberately without a time zone: 6 PM is 6 PM
  -- on the notice board, whatever device or server shows it.
  starts_at timestamp not null,
  ends_at timestamp not null,
  all_day boolean not null default false,
  created_by uuid not null references public.profiles (id) on delete restrict,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at and ends_at < starts_at + interval '60 days')
);
create index events_range_idx on public.events (starts_at, ends_at) where cancelled_at is null;
create index events_created_by_idx on public.events (created_by);
create trigger set_updated_at before update on public.events for each row execute function private.set_updated_at();

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select on public.events to authenticated;
grant all on public.events to service_role;
create policy events_select on public.events for select to authenticated using (
  (select private.is_admin()) or (cancelled_at is null and (select private.is_active()))
);

create function private.event_when(p_starts timestamp, p_all_day boolean, p_location text) returns text
language sql immutable set search_path = '' as $$
  select to_char(p_starts, 'FMDay, FMMonth FMDD') || case when p_all_day then '' else to_char(p_starts, ' "at" FMHH12:MI AM') end
    || case when p_location = '' then '' else ', ' || p_location end
$$;

create function public.save_event(p_id uuid, p_title text, p_description text, p_location text, p_category public.event_category,
  p_starts_at timestamp, p_ends_at timestamp, p_all_day boolean, p_notify boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id;
begin
  perform private.assert_admin();
  if p_id is null then
    insert into public.events (title, description, location, category, starts_at, ends_at, all_day, created_by)
    values (btrim(p_title), btrim(p_description), btrim(p_location), p_category, p_starts_at, p_ends_at, p_all_day, auth.uid()) returning id into v_id;
  else
    update public.events set title = btrim(p_title), description = btrim(p_description), location = btrim(p_location), category = p_category,
      starts_at = p_starts_at, ends_at = p_ends_at, all_day = p_all_day
    where id = p_id and cancelled_at is null;
    if not found then
      raise exception 'event_not_found' using errcode = 'P0001';
    end if;
  end if;
  if p_notify then
    perform private.notify(private.active_members_except(auth.uid()), 'event',
      case when p_id is null then 'New event: ' else 'Event updated: ' end || btrim(p_title),
      private.event_when(p_starts_at, p_all_day, btrim(p_location)), '/calendar?event=' || v_id);
  end if;
  perform private.write_audit(case when p_id is null then 'event.created' else 'event.updated' end, 'event', v_id, jsonb_build_object('title', btrim(p_title)));
  return v_id;
end $$;

create function public.cancel_event(p_id uuid, p_notify boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.events;
begin
  perform private.assert_admin();
  update public.events set cancelled_at = now() where id = p_id and cancelled_at is null returning * into v_row;
  if v_row.id is null then
    raise exception 'event_not_found' using errcode = 'P0001';
  end if;
  -- Earlier notifications would lead to an event that is no longer there.
  delete from public.notifications where link_path = '/calendar?event=' || p_id;
  if p_notify then
    perform private.notify(private.active_members_except(auth.uid()), 'event', 'Event cancelled: ' || v_row.title,
      private.event_when(v_row.starts_at, v_row.all_day, v_row.location), '/calendar');
  end if;
  perform private.write_audit('event.cancelled', 'event', p_id, jsonb_build_object('title', v_row.title));
end $$;

-- ---------------------------------------------------------------- privileges

revoke execute on all functions in schema private from public, anon;
revoke execute on function
  public.new_notification_count(), public.mark_notifications_seen(), public.mark_notifications_read(uuid),
  public.save_announcement(uuid, text, text, public.announcement_category, public.announcement_audience, uuid[]),
  public.submit_announcement(uuid), public.publish_announcement(uuid), public.reject_announcement(uuid, text),
  public.delete_announcement(uuid), public.withdraw_announcement(uuid),
  public.save_event(uuid, text, text, text, public.event_category, timestamp, timestamp, boolean, boolean), public.cancel_event(uuid, boolean)
from public, anon, authenticated;
grant execute on function
  public.new_notification_count(), public.mark_notifications_seen(), public.mark_notifications_read(uuid),
  public.save_announcement(uuid, text, text, public.announcement_category, public.announcement_audience, uuid[]),
  public.submit_announcement(uuid), public.publish_announcement(uuid), public.reject_announcement(uuid, text),
  public.delete_announcement(uuid), public.withdraw_announcement(uuid),
  public.save_event(uuid, text, text, text, public.event_category, timestamp, timestamp, boolean, boolean), public.cancel_event(uuid, boolean)
to authenticated;

-- Board members may see whom they selected on their own announcements.
create function public.announcement_recipient_ids(p_id uuid) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := private.assert_staff();
begin
  return (select coalesce(array_agg(r.user_id), '{}') from public.announcement_recipients r
    join public.announcements a on a.id = r.announcement_id
    where a.id = p_id and (private.is_admin() or a.created_by = v_uid));
end $$;
revoke execute on function public.announcement_recipient_ids(uuid) from public, anon, authenticated;
grant execute on function public.announcement_recipient_ids(uuid) to authenticated;
