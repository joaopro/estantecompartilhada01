-- Keep privileged group-management RPCs callable only by authenticated users.
revoke all on function public.can_manage_group(uuid) from public, anon;
revoke all on function public.set_group_member_role(uuid, uuid, text) from public, anon;
revoke all on function public.remove_group_member(uuid, uuid) from public, anon;

grant execute on function public.can_manage_group(uuid) to authenticated;
grant execute on function public.set_group_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;

create or replace function public.set_group_avatar(p_group_id uuid, p_avatar_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_group(p_group_id) then
    raise exception 'Você não tem permissão para alterar a imagem deste grupo.';
  end if;
  update public.groups set avatar_url = p_avatar_url where id = p_group_id;
  if not found then raise exception 'Grupo não encontrado.'; end if;
end;
$$;

revoke all on function public.set_group_avatar(uuid, text) from public, anon;
grant execute on function public.set_group_avatar(uuid, text) to authenticated;
