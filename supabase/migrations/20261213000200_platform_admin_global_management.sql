-- ESTANTE COMPARTILHADA — CONTROLE GLOBAL DO SUPERADMIN
-- Execute este script inteiro no SQL Editor do Lovable/Supabase.
-- Não remove dados ao ser executado.

create or replace function public.platform_admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare result jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a superadministradores.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'users', coalesce((select jsonb_agg(jsonb_build_object(
      'id', u.id, 'email', u.email, 'created_at', u.created_at,
      'display_name', coalesce(p.display_name, ''),
      'avatar_url', p.avatar_url,
      'books_count', (select count(*) from public.books b where b.owner_id = u.id),
      'groups_count', (select count(*) from public.group_members gm where gm.user_id = u.id),
      'is_admin', exists(select 1 from public.platform_admins pa where pa.user_id = u.id)
    ) order by u.created_at desc) from auth.users u left join public.profiles p on p.id = u.id), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'description', g.description,
      'created_at', g.created_at, 'created_by', g.created_by,
      'creator_name', coalesce(cp.display_name, 'Leitor'),
      'members', coalesce((select jsonb_agg(jsonb_build_object(
        'user_id', gm.user_id, 'display_name', coalesce(mp.display_name, 'Leitor'),
        'email', mu.email, 'role', gm.role
      ) order by gm.joined_at) from public.group_members gm
      left join public.profiles mp on mp.id = gm.user_id
      left join auth.users mu on mu.id = gm.user_id
      where gm.group_id = g.id), '[]'::jsonb),
      'members_count', (select count(*) from public.group_members gm where gm.group_id = g.id),
      'books_count', (select count(*) from public.books b where b.owner_id in
        (select gm.user_id from public.group_members gm where gm.group_id = g.id))
    ) order by g.created_at desc) from public.groups g
      left join public.profiles cp on cp.id = g.created_by), '[]'::jsonb),
    'books', coalesce((select jsonb_agg(jsonb_build_object(
      'id', b.id, 'title', b.title, 'authors', b.authors, 'category', b.category,
      'owner_id', b.owner_id, 'owner_name', coalesce(p.display_name, 'Leitor'),
      'owner_email', u.email, 'created_at', b.created_at, 'lendable', b.lendable,
      'is_lent', b.is_lent
    ) order by b.created_at desc) from public.books b
      left join public.profiles p on p.id = b.owner_id
      left join auth.users u on u.id = b.owner_id), '[]'::jsonb),
    'loans', coalesce((select jsonb_agg(jsonb_build_object(
      'id', l.id, 'status', l.status, 'requested_at', l.requested_at,
      'book_title', coalesce(b.title, 'Livro removido'),
      'owner_name', coalesce(op.display_name, 'Leitor'),
      'borrower_name', coalesce(bp.display_name, 'Leitor')
    ) order by l.requested_at desc) from public.loans l
      left join public.books b on b.id = l.book_id
      left join public.profiles op on op.id = l.owner_id
      left join public.profiles bp on bp.id = l.borrower_id), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'title', r.title, 'body', r.body, 'rating', r.rating,
      'group_name', coalesce(g.name, 'Grupo removido'),
      'reviewer_name', coalesce(p.display_name, 'Leitor'),
      'created_at', r.created_at
    ) order by r.created_at desc) from public.book_reviews r
      left join public.groups g on g.id = r.group_id
      left join public.profiles p on p.id = r.reviewer_id), '[]'::jsonb),
    'notifications', (select count(*) from public.notifications)
  ) into result;
  return result;
end;
$$;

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
      if coalesce(p_payload->>'role','') not in ('member','moderator','admin') then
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

revoke all on function public.platform_admin_overview() from public, anon;
revoke all on function public.platform_admin_action(text, uuid, jsonb) from public, anon;
grant execute on function public.platform_admin_overview() to authenticated;
grant execute on function public.platform_admin_action(text, uuid, jsonb) to authenticated;
