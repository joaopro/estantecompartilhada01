-- ============================================================
-- ESTANTE COMPARTILHADA — SUPERADMINISTRADOR E PAINEL
-- Execute este script inteiro no SQL Editor do Lovable/Supabase.
-- Seguro para reexecução: não apaga dados existentes.
-- ============================================================

-- 1. Tabela de administradores da plataforma
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 2. Proteção da tabela: cada administrador só pode consultar o próprio vínculo.
alter table public.platform_admins enable row level security;
revoke all on table public.platform_admins from anon, authenticated;
grant select on table public.platform_admins to authenticated;

drop policy if exists "Admins can read their own platform role" on public.platform_admins;
create policy "Admins can read their own platform role"
  on public.platform_admins
  for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Não concedemos INSERT, UPDATE ou DELETE ao cliente autenticado.
-- A concessão de superadmin é feita por este SQL executado pelo operador do projeto.

-- 3. Função segura para verificar o cargo do usuário autenticado
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- 4. Conceder superadmin ao e-mail solicitado.
-- A conta precisa existir previamente em Authentication > Users.
do $$
declare
  target_user_id uuid;
begin
  select u.id
    into target_user_id
  from auth.users u
  where lower(u.email) = lower('jvbracal@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'A conta jvbracal@gmail.com não foi encontrada em Authentication > Users. Crie/confirme essa conta e execute o script novamente.';
  end if;

  insert into public.platform_admins (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;
end;
$$;

-- 5. Estatísticas agregadas para o painel administrativo
create or replace function public.platform_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a superadministradores.'
      using errcode = '42501';
  end if;

  return jsonb_build_object(
    'users', (select count(*) from auth.users),
    'books', (select count(*) from public.books),
    'groups', (select count(*) from public.groups),
    'loans', (select count(*) from public.loans),
    'reviews', (select count(*) from public.book_reviews),
    'notifications', (select count(*) from public.notifications)
  );
end;
$$;

revoke all on function public.platform_admin_stats() from public, anon;
grant execute on function public.platform_admin_stats() to authenticated;

-- 6. Verificação final: deve retornar uma linha com o e-mail e o vínculo criado.
select
  u.email,
  pa.user_id,
  pa.created_at as superadmin_since
from public.platform_admins pa
join auth.users u on u.id = pa.user_id
where lower(u.email) = lower('jvbracal@gmail.com');