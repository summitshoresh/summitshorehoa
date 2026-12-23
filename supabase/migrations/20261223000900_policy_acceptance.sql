-- Records which version of the user agreement and privacy policy a member accepted, and when.
alter table public.profiles
  add column terms_version text,
  add column terms_accepted_at timestamptz,
  add constraint profiles_terms_pair check ((terms_version is null) = (terms_accepted_at is null));

drop function public.complete_invitation(uuid, uuid);

-- Role, email, name and property all come from the invitation, never from the request.
create function public.complete_invitation(p_id uuid, p_user_id uuid, p_terms_version text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_inv public.user_invitations;
begin
  if coalesce(btrim(p_terms_version), '') = '' then
    raise exception 'terms_not_accepted' using errcode = 'P0001';
  end if;
  select * into v_inv from public.user_invitations
  where id = p_id and claimed_at is not null and accepted_at is null and revoked_at is null
  for update;
  if not found then
    raise exception 'invitation_not_open' using errcode = 'P0001';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id and lower(email) = v_inv.email) then
    raise exception 'invitation_email_mismatch' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, full_name, email, role, property_id, terms_version, terms_accepted_at)
  values (p_user_id, v_inv.full_name, v_inv.email, v_inv.role, v_inv.property_id, p_terms_version, now());
  update public.user_invitations set accepted_at = now(), accepted_user_id = p_user_id where id = p_id;
  perform private.write_audit('invitation.accepted', 'profile', p_user_id,
    jsonb_build_object('invitation_id', p_id, 'role', v_inv.role, 'terms_version', p_terms_version), p_user_id);
end $$;
revoke execute on function public.complete_invitation(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.complete_invitation(uuid, uuid, text) to service_role;
