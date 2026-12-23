-- Row Level Security. Everything is denied unless a grant AND a policy allow it.

alter table public.properties enable row level security;
alter table public.profiles enable row level security;
alter table public.user_invitations enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_messages enable row level security;
alter table public.announcements enable row level security;
alter table public.announcement_recipients enable row level security;
alter table public.documents enable row level security;
alter table public.notifications enable row level security;
alter table public.email_delivery_logs enable row level security;
alter table public.audit_logs enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public;
grant execute on function private.viewer_role(), private.is_active(), private.is_admin(), private.is_board_member() to authenticated;

grant select on
  public.properties, public.profiles, public.conversations, public.conversation_messages,
  public.announcements, public.announcement_recipients, public.documents,
  public.notifications, public.email_delivery_logs, public.audit_logs
to authenticated;

-- token_hash is withheld even from administrators.
grant select (id, email, full_name, role, property_id, expires_at, invited_by, claimed_at,
  accepted_at, accepted_user_id, revoked_at, created_at, updated_at)
on public.user_invitations to authenticated;

-- The only column a user may change directly. Role, status, property and email
-- change only through the administrative functions.
grant update (full_name) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated using (
  (select private.is_admin())
  or (id = (select auth.uid()) and (select private.is_active()))
  -- Board members see the homeowners whose requests are assigned to them.
  or ((select private.is_board_member()) and exists (
    select 1 from public.conversations c
    where c.submitted_by = profiles.id and c.assigned_to = (select auth.uid())
  ))
);

create policy profiles_update_own_name on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active()))
  with check (id = (select auth.uid()));

-- The subquery is itself filtered by profiles_select: a property is visible
-- only through a profile the caller may see.
create policy properties_select on public.properties for select to authenticated using (
  (select private.is_admin())
  or exists (select 1 from public.profiles p where p.property_id = properties.id)
);

create policy user_invitations_select on public.user_invitations for select to authenticated
  using ((select private.is_admin()));

create policy conversations_select on public.conversations for select to authenticated using (
  (select private.is_admin())
  or (submitted_by = (select auth.uid()) and (select private.is_active()))
  or (assigned_to = (select auth.uid()) and (select private.is_board_member()))
);

-- Inherits conversations_select through the subquery.
create policy conversation_messages_select on public.conversation_messages for select to authenticated using (
  exists (select 1 from public.conversations c where c.id = conversation_messages.conversation_id)
);

create policy announcement_recipients_select on public.announcement_recipients for select to authenticated using (
  (select private.is_admin())
  or (user_id = (select auth.uid()) and (select private.is_active()))
);

create policy announcements_select on public.announcements for select to authenticated using (
  (select private.is_admin())
  or (created_by = (select auth.uid()) and (select private.is_board_member()))
  or (
    (select private.is_active())
    and status = 'published' and published_at <= now()
    and (
      audience = 'all_homeowners'
      or exists (
        select 1 from public.announcement_recipients r
        where r.announcement_id = announcements.id and r.user_id = (select auth.uid())
      )
    )
  )
);

create policy documents_select on public.documents for select to authenticated using (
  (select private.is_admin())
  or (archived_at is null and (
    (access_level = 'all_members' and (select private.is_active()))
    or (access_level = 'board' and (select private.is_board_member()))
  ))
);

create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_active()));

create policy email_delivery_logs_select on public.email_delivery_logs for select to authenticated
  using ((select private.is_admin()));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select private.is_admin()));
