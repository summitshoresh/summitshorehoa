-- Server functions. Each one authorises its caller and writes its audit entry
-- in the same transaction as the change.

-- ---------------------------------------------------------------- admin: called with the administrator's own session

create function public.create_property(p_unit_number text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.assert_admin();
  insert into public.properties (unit_number) values (btrim(p_unit_number)) returning id into v_id;
  perform private.write_audit('property.created', 'property', v_id, jsonb_build_object('unit_number', btrim(p_unit_number)));
  return v_id;
exception when unique_violation then
  raise exception 'property_exists' using errcode = 'P0001';
end $$;

create function public.create_invitation(p_email text, p_full_name text, p_role public.user_role, p_property_id uuid, p_token_hash text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_email text := lower(btrim(p_email));
begin
  perform private.assert_admin();
  if exists (select 1 from public.profiles where email = v_email) then
    raise exception 'account_exists' using errcode = 'P0001';
  end if;
  insert into public.user_invitations (email, full_name, role, property_id, token_hash, expires_at, invited_by)
  values (v_email, btrim(p_full_name), p_role, p_property_id, p_token_hash, now() + interval '7 days', auth.uid())
  returning id into v_id;
  perform private.write_audit('invitation.created', 'invitation', v_id, jsonb_build_object('email', v_email, 'role', p_role));
  return v_id;
exception when unique_violation then
  raise exception 'invitation_exists' using errcode = 'P0001';
end $$;

-- Replaces the token, which invalidates the previous link.
create function public.regenerate_invitation(p_id uuid, p_token_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  perform private.assert_admin();
  update public.user_invitations
  set token_hash = p_token_hash, expires_at = now() + interval '7 days', claimed_at = null
  where id = p_id and accepted_at is null and revoked_at is null
  returning email into v_email;
  if v_email is null then
    raise exception 'invitation_not_open' using errcode = 'P0001';
  end if;
  perform private.write_audit('invitation.regenerated', 'invitation', p_id, jsonb_build_object('email', v_email));
end $$;

create function public.revoke_invitation(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text;
begin
  perform private.assert_admin();
  update public.user_invitations set revoked_at = now()
  where id = p_id and accepted_at is null and revoked_at is null
  returning email into v_email;
  if v_email is null then
    raise exception 'invitation_not_open' using errcode = 'P0001';
  end if;
  perform private.write_audit('invitation.revoked', 'invitation', p_id, jsonb_build_object('email', v_email));
end $$;

-- Requests held by someone who can no longer handle them return to the queue.
create function private.release_assignments(p_user_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversations set assigned_to = null
  where assigned_to = p_user_id and status in ('pending', 'in_progress')
$$;

create function public.update_member(p_id uuid, p_full_name text, p_role public.user_role, p_property_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_old public.profiles;
begin
  perform private.assert_admin();
  select * into v_old from public.profiles where id = p_id for update;
  if not found then
    raise exception 'member_not_found' using errcode = 'P0001';
  end if;
  update public.profiles
  set full_name = btrim(p_full_name), role = p_role, property_id = p_property_id
  where id = p_id;
  if p_role = 'homeowner' and v_old.role <> 'homeowner' then
    perform private.release_assignments(p_id);
  end if;
  perform private.write_audit('member.updated', 'profile', p_id, jsonb_build_object(
    'before', jsonb_build_object('full_name', v_old.full_name, 'role', v_old.role, 'property_id', v_old.property_id),
    'after', jsonb_build_object('full_name', btrim(p_full_name), 'role', p_role, 'property_id', p_property_id)));
end $$;

create function public.set_member_status(p_id uuid, p_status public.account_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin();
  if p_id = auth.uid() then
    raise exception 'cannot_change_own_status' using errcode = 'P0001';
  end if;
  update public.profiles
  set status = p_status, deactivated_at = case when p_status = 'deactivated' then now() end
  where id = p_id and status <> p_status;
  if not found then
    raise exception 'member_not_found' using errcode = 'P0001';
  end if;
  if p_status = 'deactivated' then
    perform private.release_assignments(p_id);
  end if;
  perform private.write_audit(
    case when p_status = 'deactivated' then 'member.deactivated' else 'member.reactivated' end, 'profile', p_id);
end $$;

-- Security invoker: results are limited by the caller's own RLS visibility.
create function public.search_members(p_query text, p_role public.user_role, p_status public.account_status, p_limit integer, p_offset integer)
returns table (id uuid, full_name text, email text, role public.user_role, status public.account_status, unit_number text, created_at timestamptz, total_count bigint)
language sql stable set search_path = '' as $$
  select p.id, p.full_name, p.email, p.role, p.status, pr.unit_number, p.created_at, count(*) over ()
  from public.profiles p
  left join public.properties pr on pr.id = p.property_id
  where (p_role is null or p.role = p_role)
    and (p_status is null or p.status = p_status)
    and (coalesce(btrim(p_query), '') = ''
      or position(lower(btrim(p_query)) in lower(p.full_name)) > 0
      or position(lower(btrim(p_query)) in p.email) > 0
      or position(lower(btrim(p_query)) in lower(pr.unit_number)) > 0)
  order by p.full_name, p.id
  limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)
$$;

-- A number only: board members do not get access to every homeowner record.
create function public.active_homeowner_count() returns bigint
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (private.is_admin() or private.is_board_member()) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  return (select count(*) from public.profiles where role = 'homeowner' and status = 'active');
end $$;

-- ---------------------------------------------------------------- server only: called with the secret key

create function public.claim_invitation(p_token_hash text)
returns table (id uuid, email text, full_name text)
language sql security definer set search_path = '' as $$
  update public.user_invitations i set claimed_at = now()
  where i.token_hash = p_token_hash
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
    -- An abandoned claim (for example a crashed request) frees itself.
    and (i.claimed_at is null or i.claimed_at < now() - interval '5 minutes')
  returning i.id, i.email, i.full_name
$$;

create function public.release_invitation(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.user_invitations set claimed_at = null where id = p_id and accepted_at is null
$$;

-- Role, email, name and property all come from the invitation, never from the request.
create function public.complete_invitation(p_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_inv public.user_invitations;
begin
  select * into v_inv from public.user_invitations
  where id = p_id and claimed_at is not null and accepted_at is null and revoked_at is null
  for update;
  if not found then
    raise exception 'invitation_not_open' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id and lower(email) = v_inv.email) then
    raise exception 'invitation_email_mismatch' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, full_name, email, role, property_id)
  values (p_user_id, v_inv.full_name, v_inv.email, v_inv.role, v_inv.property_id);
  update public.user_invitations set accepted_at = now(), accepted_user_id = p_user_id where id = p_id;
  perform private.write_audit('invitation.accepted', 'profile', p_user_id,
    jsonb_build_object('invitation_id', p_id, 'role', v_inv.role), p_user_id);
end $$;

create function public.bootstrap_super_admin(p_user_id uuid, p_full_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('summit_shores_super_admin'));
  if exists (select 1 from public.profiles where role = 'super_admin') then
    raise exception 'super_admin_exists' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, full_name, email, role)
  select id, btrim(p_full_name), lower(email), 'super_admin' from auth.users where id = p_user_id;
  if not found then
    raise exception 'member_not_found' using errcode = 'P0001';
  end if;
  perform private.write_audit('super_admin.bootstrapped', 'profile', p_user_id, '{}'::jsonb, p_user_id);
end $$;

-- ---------------------------------------------------------------- privileges

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon;

grant execute on function
  public.create_property(text),
  public.create_invitation(text, text, public.user_role, uuid, text),
  public.regenerate_invitation(uuid, text),
  public.revoke_invitation(uuid),
  public.update_member(uuid, text, public.user_role, uuid),
  public.set_member_status(uuid, public.account_status),
  public.search_members(text, public.user_role, public.account_status, integer, integer),
  public.active_homeowner_count()
to authenticated;

grant execute on function
  public.claim_invitation(text),
  public.release_invitation(uuid),
  public.complete_invitation(uuid, uuid),
  public.bootstrap_super_admin(uuid, text)
to service_role;
