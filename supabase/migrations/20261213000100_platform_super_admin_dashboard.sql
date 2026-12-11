-- Grant the initial platform super-admin by verified Supabase Auth email.
do $$
declare
  target_user_id uuid;
begin
  select id into target_user_id
  from auth.users
  where lower(email) = lower('jvbracal@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception 'A conta jvbracal@gmail.com ainda não existe em Auth. Crie a conta e execute esta migração novamente.';
  end if;

  insert into public.platform_admins (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;
end;
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid()
  );
$$;

create or replace function public.platform_admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a superadministradores.';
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

revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.platform_admin_stats() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.platform_admin_stats() to authenticated;

drop policy if exists "Admins can read their own platform role" on public.platform_admins;
create policy "Admins can read their own platform role"
on public.platform_admins for select to authenticated
using (user_id = auth.uid());