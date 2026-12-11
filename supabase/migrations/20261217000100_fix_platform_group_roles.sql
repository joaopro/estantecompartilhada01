-- Corrige a divergência entre a ação administrativa e os cargos permitidos em group_members.
-- O modelo de grupos usa somente member e moderator; "admin" é reservado à plataforma.
create or replace function public.platform_admin_action(
  p_action text,
  p_id uuid,
  p_payload jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare affected integer := 0;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a superadministradores.' using errcode = '42501';
  end if;

  case p_action
    when 'rename_user' then
      update public.profiles set display_name = left(coalesce(p_payload->>'display_name',''), 80)
      where id = p_id and length(trim(coalesce(p_payload->>'display_name',''))) > 0;
    when 'remove_group_member' then
      delete from public.group_members where group_id = p_id and user_id = (p_payload->>'user_id')::uuid;
    when 'set_group_role' then
      if coalesce(p_payload->>'role','') not in ('member','moderator') then
        raise exception 'Função de membro inválida.';
      end if;
      update public.group_members set role = p_payload->>'role'
      where group_id = p_id and user_id = (p_payload->>'user_id')::uuid;
    when 'update_group' then
      update public.groups set
        name = left(coalesce(p_payload->>'name', name), 80),
        description = left(coalesce(p_payload->>'description', description), 500)
      where id = p_id;
    when 'delete_group' then
      delete from public.groups where id = p_id;
    when 'delete_book' then
      delete from public.books where id = p_id;
    when 'delete_review' then
      delete from public.book_reviews where id = p_id;
    when 'set_loan_status' then
      if coalesce(p_payload->>'status','') not in ('pending','approved','rejected','returned','cancelled') then
        raise exception 'Estado de empréstimo inválido.';
      end if;
      update public.loans set status = p_payload->>'status',
        decided_at = case when p_payload->>'status' in ('approved','rejected') then now() else decided_at end,
        returned_at = case when p_payload->>'status' = 'returned' then now() else returned_at end
      where id = p_id;
    when 'delete_loan' then
      delete from public.loans where id = p_id;
    when 'delete_notification' then
      delete from public.notifications where id = p_id;
    else
      raise exception 'Ação administrativa desconhecida.';
  end case;

  get diagnostics affected = row_count;
  if affected = 0 then
    raise exception 'Nenhum registro foi alterado. Verifique se ele ainda existe.';
  end if;
  return jsonb_build_object('success', true, 'affected', affected);
end;
$$;

