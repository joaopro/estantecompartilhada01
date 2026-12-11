-- Auditoria administrativa, estatísticas globais e moderação centralizada.
create table if not exists public.platform_admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null,
  table_name text not null,
  record_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists platform_admin_audit_created_idx on public.platform_admin_audit(created_at desc);
alter table public.platform_admin_audit enable row level security;
revoke all on public.platform_admin_audit from anon, authenticated;

create or replace function public.audit_platform_admin_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_old jsonb;
  v_new jsonb;
  v_id text;
begin
  if not public.is_platform_admin() then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;
  v_id := coalesce(v_new->>'id', v_new->>'user_id', v_old->>'id', v_old->>'user_id');
  insert into public.platform_admin_audit(actor_id,action,table_name,record_id,old_data,new_data)
  values(v_actor,tg_op,tg_table_name,v_id,v_old,v_new);
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['profiles','groups','books','loans','book_reviews','group_members','group_book_discussions'] loop
    execute format('drop trigger if exists platform_admin_audit_trigger on public.%I',t);
    execute format('create trigger platform_admin_audit_trigger after insert or update or delete on public.%I for each row execute function public.audit_platform_admin_change()',t);
  end loop;
end;
$$;

create or replace function public.platform_admin_global_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito a superadministradores.' using errcode='42501'; end if;
  return jsonb_build_object(
    'users',(select count(*) from auth.users),
    'new_users_30d',(select count(*) from auth.users where created_at >= now()-interval '30 days'),
    'books',(select count(*) from public.books),
    'books_30d',(select count(*) from public.books where created_at >= now()-interval '30 days'),
    'groups',(select count(*) from public.groups),
    'loans',(select count(*) from public.loans),
    'active_loans',(select count(*) from public.loans where status='approved'),
    'pending_loans',(select count(*) from public.loans where status='pending'),
    'reviews',(select count(*) from public.book_reviews),
    'discussions',(select count(*) from public.group_book_discussions),
    'audit_events',(select count(*) from public.platform_admin_audit),
    'avg_rating',(select round(avg(rating)::numeric,2) from public.book_reviews)
  );
end;
$$;
revoke all on function public.platform_admin_global_stats() from public,anon;
grant execute on function public.platform_admin_global_stats() to authenticated;

create or replace function public.platform_admin_recent_audit(p_limit integer default 100)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito a superadministradores.' using errcode='42501'; end if;
  return query select jsonb_build_object('id',a.id,'actor_id',a.actor_id,
    'actor_name',coalesce(p.display_name,'Administrador'),'action',a.action,
    'table_name',a.table_name,'record_id',a.record_id,'created_at',a.created_at)
  from public.platform_admin_audit a left join public.profiles p on p.id=a.actor_id
  order by a.created_at desc limit least(greatest(coalesce(p_limit,100),1),250);
end;
$$;
revoke all on function public.platform_admin_recent_audit(integer) from public,anon;
grant execute on function public.platform_admin_recent_audit(integer) to authenticated;

create or replace function public.platform_admin_recent_discussions(p_limit integer default 100)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito a superadministradores.' using errcode='42501'; end if;
  return query select jsonb_build_object('id',d.id,'content',d.content,'created_at',d.created_at,
    'group_id',d.group_id,'group_name',coalesce(g.name,'Grupo removido'),
    'book_title',coalesce(b.title,'Livro removido'),'author_name',coalesce(p.display_name,'Leitor'),
    'parent_id',d.parent_id)
  from public.group_book_discussions d
  left join public.groups g on g.id=d.group_id
  left join public.books b on b.id=d.book_id
  left join public.profiles p on p.id=d.user_id
  order by d.created_at desc limit least(greatest(coalesce(p_limit,100),1),250);
end;
$$;
revoke all on function public.platform_admin_recent_discussions(integer) from public,anon;
grant execute on function public.platform_admin_recent_discussions(integer) to authenticated;

create or replace function public.platform_admin_moderate_discussion(p_discussion_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then raise exception 'Acesso restrito a superadministradores.' using errcode='42501'; end if;
  delete from public.group_book_discussions where id=p_discussion_id;
  if not found then raise exception 'Comentário não encontrado.'; end if;
end;
$$;
revoke all on function public.platform_admin_moderate_discussion(uuid) from public,anon;
grant execute on function public.platform_admin_moderate_discussion(uuid) to authenticated;
notify pgrst, 'reload schema';
