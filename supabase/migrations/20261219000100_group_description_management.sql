-- Permite ao criador e aos moderadores editar a descrição do grupo.
create or replace function public.set_group_description(p_group_id uuid, p_description text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_group(p_group_id) then
    raise exception 'Você não tem permissão para editar a descrição deste grupo.';
  end if;

  if length(coalesce(p_description, '')) > 500 then
    raise exception 'A descrição deve ter no máximo 500 caracteres.';
  end if;

  update public.groups
  set description = nullif(trim(coalesce(p_description, '')), '')
  where id = p_group_id;

  if not found then
    raise exception 'Grupo não encontrado.';
  end if;
end;
$$;

revoke all on function public.set_group_description(uuid, text) from public, anon;
grant execute on function public.set_group_description(uuid, text) to authenticated;
notify pgrst, 'reload schema';
