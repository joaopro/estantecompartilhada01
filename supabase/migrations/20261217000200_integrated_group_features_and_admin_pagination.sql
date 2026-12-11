-- Recursos integrados para listas, discussões e painel administrativo paginado.
alter table public.group_book_discussions
  add column if not exists parent_id uuid references public.group_book_discussions(id) on delete cascade;
create index if not exists group_book_discussions_parent_idx
  on public.group_book_discussions(group_id, book_id, parent_id, created_at);

create table if not exists public.group_reading_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.group_reading_lists(id) on delete cascade,
  book_id uuid references public.books(id) on delete set null,
  title_snapshot text not null check (length(trim(title_snapshot)) between 1 and 300),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists group_reading_list_items_order_idx
  on public.group_reading_list_items(list_id, sort_order, created_at);
alter table public.group_reading_list_items enable row level security;
drop policy if exists "Members read shared list items" on public.group_reading_list_items;
create policy "Members read shared list items" on public.group_reading_list_items
for select to authenticated using (
  exists (select 1 from public.group_reading_lists l where l.id = list_id and (
    exists (select 1 from public.groups g where g.id = l.group_id and g.created_by = (select auth.uid()))
    or exists (select 1 from public.group_members gm where gm.group_id = l.group_id and gm.user_id = (select auth.uid()))
  ))
);
drop policy if exists "Managers manage shared list items" on public.group_reading_list_items;
create policy "Managers manage shared list items" on public.group_reading_list_items
for all to authenticated using (
  exists (select 1 from public.group_reading_lists l where l.id = list_id and public.can_manage_group(l.group_id))
) with check (
  exists (select 1 from public.group_reading_lists l where l.id = list_id and public.can_manage_group(l.group_id))
);
grant select, insert, update, delete on public.group_reading_list_items to authenticated;

-- Migra os títulos antigos para itens estruturados e associa livros existentes do próprio grupo.
insert into public.group_reading_list_items(list_id, book_id, title_snapshot, sort_order)
select l.id, matched.id, title_entry.title, title_entry.ordinality::integer
from public.group_reading_lists l
cross join lateral unnest(l.book_titles) with ordinality as title_entry(title, ordinality)
left join lateral (
  select b.id from public.books b
  where lower(trim(b.title)) = lower(trim(title_entry.title))
    and (
      exists (select 1 from public.groups g where g.id = l.group_id and g.created_by = b.owner_id)
      or exists (select 1 from public.group_members gm where gm.group_id = l.group_id and gm.user_id = b.owner_id)
    )
  order by b.created_at desc limit 1
) matched on true
where not exists (select 1 from public.group_reading_list_items i where i.list_id = l.id);

create table if not exists public.group_reading_progress (
  id uuid primary key default gen_random_uuid(),
  list_item_id uuid not null references public.group_reading_list_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'not_started'
    check (status in ('not_started','reading','completed')),
  updated_at timestamptz not null default now(),
  unique(list_item_id, user_id)
);
alter table public.group_reading_progress enable row level security;
drop policy if exists "Members manage own shared reading progress" on public.group_reading_progress;
create policy "Members manage own shared reading progress" on public.group_reading_progress
for all to authenticated using (
  user_id = (select auth.uid()) and exists (
    select 1 from public.group_reading_list_items i
    join public.group_reading_lists l on l.id = i.list_id
    where i.id = list_item_id and (
      exists (select 1 from public.groups g where g.id = l.group_id and g.created_by = (select auth.uid()))
      or exists (select 1 from public.group_members gm where gm.group_id = l.group_id and gm.user_id = (select auth.uid()))
    )
  )
) with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.group_reading_list_items i
    join public.group_reading_lists l on l.id = i.list_id
    where i.id = list_item_id and (
      exists (select 1 from public.groups g where g.id = l.group_id and g.created_by = (select auth.uid()))
      or exists (select 1 from public.group_members gm where gm.group_id = l.group_id and gm.user_id = (select auth.uid()))
    )
  )
);
grant select, insert, update, delete on public.group_reading_progress to authenticated;

create or replace function public.platform_admin_overview_page(
  p_page integer default 1,
  p_page_size integer default 20,
  p_search text default ''
) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_page integer := greatest(coalesce(p_page,1),1);
  v_size integer := least(greatest(coalesce(p_page_size,20),1),50);
  v_offset integer;
  v_q text := '%' || lower(trim(coalesce(p_search,''))) || '%';
  v_result jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a superadministradores.' using errcode = '42501';
  end if;
  v_offset := (v_page - 1) * v_size;
  select jsonb_build_object(
    'users', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id',u.id,'email',u.email,'created_at',u.created_at,
        'display_name',coalesce(p.display_name,''),'books_count',(select count(*) from public.books b where b.owner_id=u.id),
        'groups_count',(select count(*) from public.group_members gm where gm.user_id=u.id),
        'is_admin',exists(select 1 from public.platform_admins pa where pa.user_id=u.id)) as x
      from auth.users u left join public.profiles p on p.id=u.id
      where v_q='%%' or lower(coalesce(p.display_name,'') || ' ' || coalesce(u.email,'')) like v_q
      order by u.created_at desc limit v_size offset v_offset
    ) page_users),'[]'::jsonb),
    'groups', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id',g.id,'name',g.name,'description',g.description,
        'created_at',g.created_at,'created_by',g.created_by,'creator_name',coalesce(cp.display_name,'Leitor'),
        'members',coalesce((select jsonb_agg(jsonb_build_object('user_id',gm.user_id,'display_name',coalesce(mp.display_name,'Leitor'),'email',mu.email,'role',gm.role) order by gm.joined_at)
          from public.group_members gm left join public.profiles mp on mp.id=gm.user_id left join auth.users mu on mu.id=gm.user_id where gm.group_id=g.id),'[]'::jsonb),
        'members_count',(select count(*) from public.group_members gm where gm.group_id=g.id),
        'books_count',(select count(*) from public.books b where b.owner_id in (select gm.user_id from public.group_members gm where gm.group_id=g.id))) as x
      from public.groups g left join public.profiles cp on cp.id=g.created_by
      where v_q='%%' or lower(g.name || ' ' || coalesce(g.description,'') || ' ' || coalesce(cp.display_name,'')) like v_q
      order by g.created_at desc limit v_size offset v_offset
    ) page_groups),'[]'::jsonb),
    'books', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id',b.id,'title',b.title,'authors',b.authors,'category',b.category,
        'owner_id',b.owner_id,'owner_name',coalesce(p.display_name,'Leitor'),'owner_email',u.email,
        'created_at',b.created_at,'lendable',b.lendable,'is_lent',b.is_lent) as x
      from public.books b left join public.profiles p on p.id=b.owner_id left join auth.users u on u.id=b.owner_id
      where v_q='%%' or lower(b.title || ' ' || b.authors || ' ' || coalesce(p.display_name,'') || ' ' || coalesce(u.email,'')) like v_q
      order by b.created_at desc limit v_size offset v_offset
    ) page_books),'[]'::jsonb),
    'loans', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id',l.id,'status',l.status,'requested_at',l.requested_at,
        'book_title',coalesce(b.title,'Livro removido'),'owner_name',coalesce(op.display_name,'Leitor'),
        'borrower_name',coalesce(bp.display_name,'Leitor')) as x
      from public.loans l left join public.books b on b.id=l.book_id
      left join public.profiles op on op.id=l.owner_id left join public.profiles bp on bp.id=l.borrower_id
      where v_q='%%' or lower(coalesce(b.title,'') || ' ' || coalesce(op.display_name,'') || ' ' || coalesce(bp.display_name,'') || ' ' || l.status) like v_q
      order by l.requested_at desc limit v_size offset v_offset
    ) page_loans),'[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(x) from (
      select jsonb_build_object('id',r.id,'title',r.title,'body',r.body,'rating',r.rating,
        'group_name',coalesce(g.name,'Grupo removido'),'reviewer_name',coalesce(p.display_name,'Leitor'),
        'created_at',r.created_at) as x
      from public.book_reviews r left join public.groups g on g.id=r.group_id left join public.profiles p on p.id=r.reviewer_id
      where v_q='%%' or lower(r.title || ' ' || r.body || ' ' || coalesce(g.name,'') || ' ' || coalesce(p.display_name,'')) like v_q
      order by r.created_at desc limit v_size offset v_offset
    ) page_reviews),'[]'::jsonb),
    'notifications',(select count(*) from public.notifications),
    'totals',jsonb_build_object(
      'users',(select count(*) from auth.users u left join public.profiles p on p.id=u.id where v_q='%%' or lower(coalesce(p.display_name,'') || ' ' || coalesce(u.email,'')) like v_q),
      'groups',(select count(*) from public.groups g left join public.profiles p on p.id=g.created_by where v_q='%%' or lower(g.name || ' ' || coalesce(g.description,'') || ' ' || coalesce(p.display_name,'')) like v_q),
      'books',(select count(*) from public.books b left join public.profiles p on p.id=b.owner_id left join auth.users u on u.id=b.owner_id where v_q='%%' or lower(b.title || ' ' || b.authors || ' ' || coalesce(p.display_name,'') || ' ' || coalesce(u.email,'')) like v_q),
      'loans',(select count(*) from public.loans l left join public.books b on b.id=l.book_id left join public.profiles op on op.id=l.owner_id left join public.profiles bp on bp.id=l.borrower_id where v_q='%%' or lower(coalesce(b.title,'') || ' ' || coalesce(op.display_name,'') || ' ' || coalesce(bp.display_name,'') || ' ' || l.status) like v_q),
      'reviews',(select count(*) from public.book_reviews r left join public.groups g on g.id=r.group_id left join public.profiles p on p.id=r.reviewer_id where v_q='%%' or lower(r.title || ' ' || r.body || ' ' || coalesce(g.name,'') || ' ' || coalesce(p.display_name,'')) like v_q)
    )
  ) into v_result;
  return v_result;
end;
$$;
revoke all on function public.platform_admin_overview_page(integer,integer,text) from public,anon;
grant execute on function public.platform_admin_overview_page(integer,integer,text) to authenticated;
