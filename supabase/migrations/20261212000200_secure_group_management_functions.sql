-- Keep privileged group-management RPCs callable only by authenticated users.
revoke all on function public.can_manage_group(uuid) from public, anon;
revoke all on function public.set_group_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.remove_group_member(uuid, uuid) from public, anon;

grant execute on function public.can_manage_group(uuid) to authenticated;
grant execute on function public.set_group_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
