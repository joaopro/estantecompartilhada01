-- Série histórica para o painel interativo de estatísticas do superadministrador.
create or replace function public.platform_admin_analytics(p_days integer default 365)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_days integer := case when p_days in (30,90,365) then p_days else 3650 end;
  v_start timestamptz := now() - make_interval(days => v_days);
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a superadministradores.' using errcode='42501';
  end if;
  return jsonb_build_object(
    'period_days',v_days,
    'timeline',coalesce((
      select jsonb_agg(jsonb_build_object(
        'month',to_char(m.month_start,'YYYY-MM'),
        'users',(select count(*) from auth.users u where u.created_at >= m.month_start and u.created_at < m.month_start + interval '1 month'),
        'books',(select count(*) from public.books b where b.created_at >= m.month_start and b.created_at < m.month_start + interval '1 month'),
        'loans',(select count(*) from public.loans l where l.requested_at >= m.month_start and l.requested_at < m.month_start + interval '1 month'),
        'reviews',(select count(*) from public.book_reviews r where r.created_at >= m.month_start and r.created_at < m.month_start + interval '1 month')
      ) order by m.month_start)
      from generate_series(date_trunc('month',v_start),date_trunc('month',now()),interval '1 month') m(month_start)
    ),'[]'::jsonb),
    'loan_status',coalesce((select jsonb_agg(jsonb_build_object('status',s.status,'total',s.total)) from (
      select status,count(*) total from public.loans group by status
    ) s),'[]'::jsonb),
    'book_categories',coalesce((select jsonb_agg(jsonb_build_object('category',c.category,'total',c.total) order by c.total desc) from (
      select coalesce(nullif(trim(category),''),'Sem categoria') category,count(*) total
      from public.books group by 1 order by 2 desc limit 8
    ) c),'[]'::jsonb),
    'group_activity',coalesce((select jsonb_agg(jsonb_build_object('group',g.name,'members',g.members,'books',g.books) order by g.members desc) from (
      select gr.name,
        (select count(*) from public.group_members gm where gm.group_id=gr.id) members,
        (select count(*) from public.books b where b.owner_id in (select gm.user_id from public.group_members gm where gm.group_id=gr.id)) books
      from public.groups gr order by gr.created_at desc limit 8
    ) g),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.platform_admin_analytics(integer) from public,anon;
grant execute on function public.platform_admin_analytics(integer) to authenticated;
notify pgrst, 'reload schema';
