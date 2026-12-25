-- Permanently deletes an account and its login, for people added by mistake or
-- who never took part. Anyone who wrote or received something is kept: those
-- records belong to other people too, and their foreign keys refuse the delete.
-- Returns the photo, if any, so its file can be erased.
create function public.delete_member(p_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_old public.profiles;
begin
  perform private.assert_admin();
  if p_id = auth.uid() then
    raise exception 'cannot_delete_self' using errcode = 'P0001';
  end if;
  select * into v_old from public.profiles where id = p_id for update;
  if not found then
    raise exception 'member_not_found' using errcode = 'P0001';
  end if;
  begin
    -- The profile, notifications and drafts go with the login.
    delete from auth.users where id = p_id;
  exception when foreign_key_violation or restrict_violation then
    raise exception 'member_has_records' using errcode = 'P0001';
  end;
  perform private.write_audit('member.deleted', 'profile', p_id,
    jsonb_build_object('full_name', v_old.full_name, 'email', v_old.email, 'role', v_old.role));
  return v_old.photo_id;
end $$;

revoke execute on function public.delete_member(uuid) from public, anon, authenticated;
grant execute on function public.delete_member(uuid) to authenticated;
