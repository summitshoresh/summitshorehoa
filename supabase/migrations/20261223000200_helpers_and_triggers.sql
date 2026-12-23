-- Private helpers used by RLS policies and functions, plus table triggers.

-- Role of the caller. Null unless the caller has an ACTIVE profile, so
-- deactivation and role changes apply immediately to existing sessions.
create function private.viewer_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid()) and status = 'active'
$$;

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.viewer_role() is not null
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.viewer_role() = 'super_admin', false)
$$;

create function private.is_board_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.viewer_role() = 'board_member', false)
$$;

create function private.assert_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
end $$;

create function private.write_audit(p_action text, p_entity_type text, p_entity_id uuid, p_details jsonb default '{}'::jsonb, p_actor uuid default auth.uid())
returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, actor_name, action, entity_type, entity_id, details)
  values (p_actor, (select full_name from public.profiles where id = p_actor), p_action, p_entity_type, p_entity_id, p_details)
$$;

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger set_updated_at before update on public.properties for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.user_invitations for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.conversations for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.announcements for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.documents for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.email_delivery_logs for each row execute function private.set_updated_at();

-- The association can never be left without an active super admin.
create function private.protect_last_super_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'super_admin' and old.status = 'active'
     and (tg_op = 'DELETE' or new.role <> 'super_admin' or new.status <> 'active') then
    -- Serialise, so two admins cannot demote each other at the same moment.
    perform pg_advisory_xact_lock(hashtext('summit_shores_super_admin'));
    if not exists (
      select 1 from public.profiles
      where role = 'super_admin' and status = 'active' and id <> old.id
    ) then
      raise exception 'last_super_admin' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger protect_last_super_admin before update or delete on public.profiles
  for each row execute function private.protect_last_super_admin();

create function private.reject_audit_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log_is_append_only' using errcode = '42501';
end $$;

create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function private.reject_audit_change();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function private.reject_audit_change();
