

-- ============================================================
-- supabase/migrations/20261210000100_add_reading_duration.sql
-- ============================================================

-- Optional reading-time range selected when adding a book.
ALTER TABLE public.books
ADD COLUMN IF NOT EXISTS reading_duration text;

ALTER TABLE public.books DROP CONSTRAINT IF EXISTS books_reading_duration_check;
ALTER TABLE public.books
ADD CONSTRAINT books_reading_duration_check
CHECK (reading_duration IS NULL OR reading_duration IN (
  'under_day',
  '1_3_days',
  '4_7_days',
  '1_2_weeks',
  '3_4_weeks',
  'over_month'
));



-- ============================================================
-- supabase/migrations/20261211000100_profiles_notifications_admin.sql
-- ============================================================

-- Estante Compartilhada: perfis, notificações e administração
-- Execute no SQL Editor do Lovable Cloud/Supabase.
begin;

alter table public.profiles
  add column if not exists avatar_url text;

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in ('loan_requested','loan_approved','loan_rejected','loan_returned')),
  loan_id uuid references public.loans(id) on delete cascade,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('loan_requested','loan_approved','loan_rejected','loan_returned','extension_request','extension_decision','loan_due'));
create index if not exists notifications_user_created_idx
  on public.notifications(user_id, created_at desc);
alter table public.notifications enable row level security;
grant select, update on public.notifications to authenticated;

drop policy if exists "Users read own notifications" on public.notifications;
create policy "Users read own notifications"
on public.notifications for select to authenticated
using (user_id = auth.uid());

drop policy if exists "Users mark own notifications read" on public.notifications;
create policy "Users mark own notifications read"
on public.notifications for update to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

create or replace function public.notify_loan_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recipient uuid;
  actor uuid;
  notification_type text;
  notification_message text;
begin
  if tg_op = 'INSERT' then
    recipient := new.owner_id;
    actor := new.borrower_id;
    notification_type := 'loan_requested';
    notification_message := 'Você recebeu um novo pedido de empréstimo.';
  elsif new.status is distinct from old.status then
    if new.status in ('approved','accepted') then
      recipient := new.borrower_id;
      actor := new.owner_id;
      notification_type := 'loan_approved';
      notification_message := 'Seu pedido de empréstimo foi aprovado.';
    elsif new.status in ('rejected','declined') then
      recipient := new.borrower_id;
      actor := new.owner_id;
      notification_type := 'loan_rejected';
      notification_message := 'Seu pedido de empréstimo não foi aprovado.';
    elsif new.status in ('returned','completed') then
      recipient := new.owner_id;
      actor := new.borrower_id;
      notification_type := 'loan_returned';
      notification_message := 'Um empréstimo foi marcado como devolvido.';
    else
      return new;
    end if;
  else
    return new;
  end if;

  insert into public.notifications(user_id, actor_id, type, loan_id, message)
  values (recipient, actor, notification_type, new.id, notification_message);

  return new;
end;
$$;

drop trigger if exists loans_notify_activity on public.loans;
create trigger loans_notify_activity
after insert or update of status on public.loans
for each row execute function public.notify_loan_activity();

-- Permissões administrativas de grupo: criador do grupo é administrador.
create table if not exists public.platform_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
grant select on public.platform_admins to authenticated;
drop policy if exists "Users can see own platform admin status" on public.platform_admins;
create policy "Users can see own platform admin status"
on public.platform_admins for select to authenticated
using (user_id = auth.uid());

-- Somente service_role pode conceder superadmin. Não há autoelevação pelo cliente.

-- Avatar storage bucket e políticas restritas ao diretório do próprio usuário.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = true, file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy "Avatar images are publicly readable"
on storage.objects for select
using (bucket_id = 'avatars');

drop policy if exists "Users upload their own avatar" on storage.objects;
create policy "Users upload their own avatar"
on storage.objects for insert to authenticated
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users update their own avatar" on storage.objects;
create policy "Users update their own avatar"
on storage.objects for update to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Users delete their own avatar" on storage.objects;
create policy "Users delete their own avatar"
on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

commit;



-- ============================================================
-- supabase/migrations/20261212000100_group_community_management.sql
-- ============================================================

-- Group community profile and moderation helpers
alter table public.groups add column if not exists avatar_url text;
alter table public.group_members add column if not exists role text not null default 'member';
alter table public.group_members drop constraint if exists group_members_role_check;
alter table public.group_members add constraint group_members_role_check check (role in ('member','moderator','admin'));

create or replace function public.can_manage_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.groups g
    where g.id = p_group_id and g.created_by = auth.uid()
  ) or exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = auth.uid()
      and gm.role = 'moderator'
  );
$$;

create or replace function public.set_group_member_role(p_group_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.groups where id = p_group_id and created_by = auth.uid()) then
    raise exception 'Somente o criador pode alterar cargos.';
  end if;
  if p_role not in ('member','moderator') then
    raise exception 'Cargo inválido.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'O criador não pode alterar o próprio cargo.';
  end if;
  update public.group_members set role = p_role
  where group_id = p_group_id and user_id = p_user_id;
  if not found then raise exception 'Membro não encontrado.'; end if;
end;
$$;

create or replace function public.remove_group_member(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_group(p_group_id) then
    raise exception 'Você não tem permissão para remover membros.';
  end if;
  if exists (select 1 from public.groups where id = p_group_id and created_by = p_user_id) then
    raise exception 'O criador não pode ser removido.';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Use a opção sair do grupo.';
  end if;
  delete from public.group_members where group_id = p_group_id and user_id = p_user_id;
end;
$$;

grant execute on function public.can_manage_group(uuid) to authenticated;
grant execute on function public.set_group_member_role(uuid, uuid, text) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('group-avatars', 'group-avatars', true, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "Group avatars are public" on storage.objects;
create policy "Group avatars are public" on storage.objects for select
using (bucket_id = 'group-avatars');

drop policy if exists "Group managers upload group avatars" on storage.objects;
create policy "Group managers upload group avatars" on storage.objects for insert to authenticated
with check (
  bucket_id = 'group-avatars'
  and public.can_manage_group(((storage.foldername(name))[1])::uuid)
);

drop policy if exists "Group managers update group avatars" on storage.objects;
create policy "Group managers update group avatars" on storage.objects for update to authenticated
using (
  bucket_id = 'group-avatars'
  and public.can_manage_group(((storage.foldername(name))[1])::uuid)
)
with check (
  bucket_id = 'group-avatars'
  and public.can_manage_group(((storage.foldername(name))[1])::uuid)
);

drop policy if exists "Group managers delete group avatars" on storage.objects;
create policy "Group managers delete group avatars" on storage.objects for delete to authenticated
using (
  bucket_id = 'group-avatars'
  and public.can_manage_group(((storage.foldername(name))[1])::uuid)
);



-- ============================================================
-- supabase/migrations/20261212000200_secure_group_management_functions.sql
-- ============================================================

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



-- ============================================================
-- supabase/migrations/20261213000100_platform_super_admin_dashboard.sql
-- ============================================================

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


-- ============================================================
-- supabase/migrations/20261213000200_platform_admin_global_management.sql
-- ============================================================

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

revoke all on function public.platform_admin_overview() from public, anon;
revoke all on function public.platform_admin_action(text, uuid, jsonb) from public, anon;
grant execute on function public.platform_admin_overview() to authenticated;
grant execute on function public.platform_admin_action(text, uuid, jsonb) to authenticated;



-- ============================================================
-- supabase/migrations/20261213000300_profile_whatsapp_loan_extensions.sql
-- ============================================================

-- Perfil com WhatsApp e fluxo interno de prorrogação de empréstimos.
alter table public.profiles add column if not exists whatsapp text;

create table if not exists public.loan_extension_requests (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id) on delete cascade,
  borrower_id uuid not null references auth.users(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  requested_days integer not null check (requested_days between 1 and 30),
  message text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists loan_extension_requests_loan_idx on public.loan_extension_requests(loan_id, created_at desc);
alter table public.loan_extension_requests enable row level security;
drop policy if exists "Loan participants read extension requests" on public.loan_extension_requests;
create policy "Loan participants read extension requests" on public.loan_extension_requests
for select to authenticated using (auth.uid() = borrower_id or auth.uid() = owner_id);
grant select on public.loan_extension_requests to authenticated;

create or replace function public.request_loan_extension(p_loan_id uuid,p_days integer,p_message text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare l public.loans%rowtype; request_id uuid;
begin
  if auth.uid() is null or p_days < 1 or p_days > 30 then raise exception 'Pedido inválido.'; end if;
  select * into l from public.loans where id=p_loan_id for update;
  if not found or l.borrower_id <> auth.uid() or l.status <> 'approved' then
    raise exception 'Somente quem está com o livro pode pedir prorrogação de empréstimo ativo.';
  end if;
  if exists(select 1 from public.loan_extension_requests r where r.loan_id=p_loan_id and r.status='pending') then
    raise exception 'Já existe um pedido de prorrogação aguardando resposta.';
  end if;
  insert into public.loan_extension_requests(loan_id,borrower_id,owner_id,requested_days,message)
  values(p_loan_id,auth.uid(),l.owner_id,p_days,left(coalesce(p_message,''),500))
  returning id into request_id;
  insert into public.notifications(user_id,actor_id,type,loan_id,message)
  values(l.owner_id,auth.uid(),'extension_request',p_loan_id,'Um leitor pediu mais tempo para devolver "' ||
    coalesce((select title from public.books where id=l.book_id),'o livro') || '".');
  return request_id;
end; $$;

create or replace function public.decide_loan_extension(p_request_id uuid,p_approve boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.loan_extension_requests%rowtype; l public.loans%rowtype;
begin
  select * into r from public.loan_extension_requests where id=p_request_id for update;
  if not found or r.owner_id <> auth.uid() or r.status <> 'pending' then
    raise exception 'Pedido indisponível ou sem permissão.';
  end if;
  select * into l from public.loans where id=r.loan_id for update;
  if not found or l.status <> 'approved' then raise exception 'Este empréstimo não está ativo.'; end if;
  update public.loan_extension_requests set status=case when p_approve then 'approved' else 'rejected' end, decided_at=now() where id=p_request_id;
  if p_approve then
    update public.loans set days=days+r.requested_days,
      due_date=coalesce(due_date,current_date)+r.requested_days where id=r.loan_id;
  end if;
  insert into public.notifications(user_id,actor_id,type,loan_id,message)
  values(r.borrower_id,auth.uid(),'extension_decision',r.loan_id,
    case when p_approve then 'Seu pedido de prorrogação foi aprovado.' else 'Seu pedido de prorrogação não foi aprovado.' end);
end; $$;

revoke all on function public.request_loan_extension(uuid,integer,text) from public,anon;
revoke all on function public.decide_loan_extension(uuid,boolean) from public,anon;
grant execute on function public.request_loan_extension(uuid,integer,text) to authenticated;
grant execute on function public.decide_loan_extension(uuid,boolean) to authenticated;



-- ============================================================
-- supabase/migrations/20261213000400_loan_due_reminders.sql
-- ============================================================

-- Lembretes internos automáticos de devolução: 2 dias antes, no vencimento e em atraso.
create table if not exists public.loan_due_reminders (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reminder_date date not null,
  reminder_kind text not null,
  created_at timestamptz not null default now(),
  unique(loan_id,user_id,reminder_date,reminder_kind)
);
alter table public.loan_due_reminders enable row level security;

create or replace function public.generate_loan_due_reminders()
returns integer language plpgsql security definer set search_path = '' as $$
declare l record; n integer := 0; kind text; message_text text;
begin
  if auth.uid() is null then raise exception 'É necessário entrar na conta.'; end if;
  for l in
    select id,book_id,borrower_id,due_date from public.loans
    where borrower_id=auth.uid() and status='approved' and due_date is not null
      and due_date <= current_date + 2
  loop
    kind := case when l.due_date < current_date then 'overdue'
      when l.due_date = current_date then 'due_today' else 'due_soon' end;
    insert into public.loan_due_reminders(loan_id,user_id,reminder_date,reminder_kind)
    values(l.id,auth.uid(),current_date,kind) on conflict do nothing;
    if found then
      message_text := case kind when 'overdue' then 'Um empréstimo está com a devolução atrasada: '
        when 'due_today' then 'Um livro deve ser devolvido hoje: '
        else 'Faltam até dois dias para devolver: ' end;
      insert into public.notifications(user_id,type,loan_id,message)
      values(auth.uid(),'loan_due',l.id,message_text ||
        coalesce((select title from public.books where id=l.book_id),'livro emprestado') || '.');
      n := n+1;
    end if;
  end loop;
  return n;
end; $$;
revoke all on function public.generate_loan_due_reminders() from public,anon;
grant execute on function public.generate_loan_due_reminders() to authenticated;

-- Estante Compartilhada: percurso pessoal de leitura e Livro de Sabedoria opcional.
create table if not exists public.reader_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  title text not null,
  authors text not null default '',
  cover_url text,
  category text,
  status text not null default 'not_started'
    check (status in ('not_started','wishlist','reading','completed','paused')),
  personal_collection text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reader_library_book_title_check check (length(trim(title)) > 0)
);
create unique index if not exists reader_library_user_book_unique
  on public.reader_library(user_id, book_id);
create index if not exists reader_library_user_status_idx
  on public.reader_library(user_id, status, updated_at desc);

alter table public.reader_library enable row level security;
drop policy if exists "Readers manage their own reading library" on public.reader_library;
create policy "Readers manage their own reading library"
  on public.reader_library for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create or replace function public.set_reader_library_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists reader_library_updated_at on public.reader_library;
create trigger reader_library_updated_at before update on public.reader_library
for each row execute function public.set_reader_library_updated_at();

-- As reflexões são independentes do estado de leitura e nunca são obrigatórias.
create table if not exists public.wisdom_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  central_idea text not null default '',
  teachings text not null default '',
  questions text not null default '',
  personal_response text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, book_id)
);
alter table public.wisdom_entries enable row level security;
drop policy if exists "Readers manage their own wisdom entries" on public.wisdom_entries;
create policy "Readers manage their own wisdom entries"
  on public.wisdom_entries for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop trigger if exists wisdom_entries_updated_at on public.wisdom_entries;
create trigger wisdom_entries_updated_at before update on public.wisdom_entries
for each row execute function public.set_reader_library_updated_at();

grant select, insert, update, delete on public.reader_library to authenticated;
grant select, insert, update, delete on public.wisdom_entries to authenticated;

-- ============================================================
-- supabase/migrations/20261215000100_group_formation_materials.sql
-- ============================================================

-- Formação do grupo: materiais publicados pelo criador e pelos moderadores.
create table if not exists public.group_formation_materials (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  description text not null default '',
  material_type text not null check (material_type in ('text','link','file')),
  content text,
  external_url text,
  file_path text,
  file_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint group_formation_materials_payload_check check (
    (material_type = 'text' and content is not null and length(trim(content)) > 0 and external_url is null and file_path is null)
    or (material_type = 'link' and external_url is not null and file_path is null)
    or (material_type = 'file' and file_path is not null and file_name is not null)
  )
);
create index if not exists group_formation_materials_group_idx
  on public.group_formation_materials(group_id, created_at desc);

alter table public.group_formation_materials enable row level security;
drop policy if exists "Group members read formation materials" on public.group_formation_materials;
create policy "Group members read formation materials"
  on public.group_formation_materials for select to authenticated
  using (
    exists (select 1 from public.groups g where g.id = group_formation_materials.group_id and g.created_by = (select auth.uid()))
    or exists (select 1 from public.group_members gm where gm.group_id = group_formation_materials.group_id and gm.user_id = (select auth.uid()))
  );
drop policy if exists "Group managers add formation materials" on public.group_formation_materials;
create policy "Group managers add formation materials"
  on public.group_formation_materials for insert to authenticated
  with check (created_by = (select auth.uid()) and public.can_manage_group(group_id));
drop policy if exists "Group managers update formation materials" on public.group_formation_materials;
create policy "Group managers update formation materials"
  on public.group_formation_materials for update to authenticated
  using (public.can_manage_group(group_id))
  with check (created_by = (select auth.uid()) and public.can_manage_group(group_id));
drop policy if exists "Group managers delete formation materials" on public.group_formation_materials;
create policy "Group managers delete formation materials"
  on public.group_formation_materials for delete to authenticated
  using (public.can_manage_group(group_id));

grant select, insert, update, delete on public.group_formation_materials to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('group-formation', 'group-formation', false, 15728640,
  array['application/pdf','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 15728640;

drop policy if exists "Group members read formation files" on storage.objects;
create policy "Group members read formation files" on storage.objects for select to authenticated
using (
  bucket_id = 'group-formation'
  and (
    exists (select 1 from public.groups g where g.id = ((storage.foldername(name))[1])::uuid and g.created_by = (select auth.uid()))
    or exists (select 1 from public.group_members gm where gm.group_id = ((storage.foldername(name))[1])::uuid and gm.user_id = (select auth.uid()))
  )
);
drop policy if exists "Group managers upload formation files" on storage.objects;
create policy "Group managers upload formation files" on storage.objects for insert to authenticated
with check (
  bucket_id = 'group-formation'
  and public.can_manage_group(((storage.foldername(name))[1])::uuid)
);
drop policy if exists "Group managers update formation files" on storage.objects;
create policy "Group managers update formation files" on storage.objects for update to authenticated
using (bucket_id = 'group-formation' and public.can_manage_group(((storage.foldername(name))[1])::uuid))
with check (bucket_id = 'group-formation' and public.can_manage_group(((storage.foldername(name))[1])::uuid));
drop policy if exists "Group managers delete formation files" on storage.objects;
create policy "Group managers delete formation files" on storage.objects for delete to authenticated
using (bucket_id = 'group-formation' and public.can_manage_group(((storage.foldername(name))[1])::uuid));


-- Discussões vinculadas a livros e listas de leitura compartilhadas por grupo.
create table if not exists public.group_book_discussions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null check (length(trim(content)) between 1 and 3000),
  created_at timestamptz not null default now()
);
create index if not exists group_book_discussions_book_created_idx
on public.group_book_discussions(group_id, book_id, created_at desc);
alter table public.group_book_discussions enable row level security;
drop policy if exists "Group members read book discussions" on public.group_book_discussions;
create policy "Group members read book discussions" on public.group_book_discussions for select to authenticated
using (
  exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
  or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = (select auth.uid()))
);
drop policy if exists "Group members post book discussions" on public.group_book_discussions;
create policy "Group members post book discussions" on public.group_book_discussions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.books b
    where b.id = book_id and (
      exists (select 1 from public.groups g where g.id = group_id and g.created_by = b.owner_id)
      or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = b.owner_id)
    )
  )
  and (
    exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
    or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = (select auth.uid()))
  )
);
drop policy if exists "Authors and managers delete book discussions" on public.group_book_discussions;
create policy "Authors and managers delete book discussions" on public.group_book_discussions for delete to authenticated
using (user_id = (select auth.uid()) or public.can_manage_group(group_id));
grant select, insert, delete on public.group_book_discussions to authenticated;

create table if not exists public.group_reading_lists (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 180),
  description text not null default '',
  book_titles text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists group_reading_lists_group_created_idx
on public.group_reading_lists(group_id, created_at desc);
alter table public.group_reading_lists enable row level security;
drop policy if exists "Group members read shared reading lists" on public.group_reading_lists;
create policy "Group members read shared reading lists" on public.group_reading_lists for select to authenticated
using (
  exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
  or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = (select auth.uid()))
);
drop policy if exists "Managers create shared reading lists" on public.group_reading_lists;
create policy "Managers create shared reading lists" on public.group_reading_lists for insert to authenticated
with check (created_by = (select auth.uid()) and public.can_manage_group(group_id));
drop policy if exists "Managers update shared reading lists" on public.group_reading_lists;
create policy "Managers update shared reading lists" on public.group_reading_lists for update to authenticated
using (public.can_manage_group(group_id)) with check (created_by = (select auth.uid()) and public.can_manage_group(group_id));
drop policy if exists "Managers delete shared reading lists" on public.group_reading_lists;
create policy "Managers delete shared reading lists" on public.group_reading_lists for delete to authenticated
using (public.can_manage_group(group_id));
grant select, insert, update, delete on public.group_reading_lists to authenticated;


-- ============================================================
-- supabase/migrations/20261217000200_integrated_group_features_and_admin_pagination.sql
-- ============================================================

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


-- ============================================================
-- supabase/migrations/20261217000300_loan_status_history.sql
-- ============================================================

-- Histórico auditável de mudanças de estado dos empréstimos.
create table if not exists public.loan_status_history (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id) on delete cascade,
  changed_by uuid references auth.users(id) on delete set null,
  old_status text,
  new_status text not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists loan_status_history_loan_created_idx
  on public.loan_status_history(loan_id, created_at desc);
alter table public.loan_status_history enable row level security;
drop policy if exists "Loan participants read status history" on public.loan_status_history;
create policy "Loan participants read status history" on public.loan_status_history
for select to authenticated using (
  exists (select 1 from public.loans l where l.id = loan_id and (l.owner_id = (select auth.uid()) or l.borrower_id = (select auth.uid())))
);
grant select on public.loan_status_history to authenticated;

create or replace function public.record_loan_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.loan_status_history(loan_id, changed_by, old_status, new_status, note, created_at)
    values (new.id, new.borrower_id, null, new.status, 'Solicitação criada', coalesce(new.requested_at, now()));
  elsif new.status is distinct from old.status then
    insert into public.loan_status_history(loan_id, changed_by, old_status, new_status, note)
    values (new.id, auth.uid(), old.status, new.status, null);
  end if;
  return new;
end;
$$;
drop trigger if exists loans_status_history_after_insert on public.loans;
create trigger loans_status_history_after_insert after insert on public.loans
for each row execute function public.record_loan_status_change();
drop trigger if exists loans_status_history_after_update on public.loans;
create trigger loans_status_history_after_update after update of status on public.loans
for each row execute function public.record_loan_status_change();

insert into public.loan_status_history(loan_id, changed_by, old_status, new_status, note, created_at)
select l.id, l.borrower_id, null, l.status, 'Histórico inicial', coalesce(l.requested_at, now())
from public.loans l
where not exists (select 1 from public.loan_status_history h where h.loan_id=l.id);


-- ============================================================
-- supabase/migrations/20261217000400_validate_discussion_replies.sql
-- ============================================================

-- Valida respostas com função SECURITY DEFINER para evitar recursão de RLS.
create or replace function public.validate_group_discussion_parent()
returns trigger language plpgsql security definer set search_path = '' as $$
declare parent_group uuid; parent_book uuid; parent_parent uuid;
begin
  if new.parent_id is null then return new; end if;
  select d.group_id, d.book_id, d.parent_id
    into parent_group, parent_book, parent_parent
  from public.group_book_discussions d where d.id = new.parent_id;
  if parent_group is null or parent_group <> new.group_id
     or parent_book <> new.book_id or parent_parent is not null then
    raise exception 'A resposta deve pertencer a um comentário do mesmo livro e grupo.';
  end if;
  return new;
end;
$$;
drop trigger if exists validate_group_discussion_parent_before_insert on public.group_book_discussions;
create trigger validate_group_discussion_parent_before_insert
before insert on public.group_book_discussions
for each row execute function public.validate_group_discussion_parent();

drop policy if exists "Group members post book discussions" on public.group_book_discussions;
create policy "Group members post book discussions" on public.group_book_discussions
for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.books b
    where b.id = book_id and (
      exists (select 1 from public.groups g where g.id = group_id and g.created_by = b.owner_id)
      or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = b.owner_id)
    )
  )
  and (
    exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
    or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = (select auth.uid()))
  )
);


-- ============================================================
-- Corrige a RPC ausente no painel e amplia a edição administrativa de perfis.
-- ============================================================
-- supabase/migrations/20261218000100_restore_admin_rpc_profile_controls.sql
-- ============================================================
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
        'display_name',coalesce(p.display_name,''),'whatsapp',p.whatsapp,'avatar_url',p.avatar_url,'books_count',(select count(*) from public.books b where b.owner_id=u.id),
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

create or replace function public.platform_admin_update_profile(
  p_user_id uuid,
  p_display_name text,
  p_whatsapp text,
  p_avatar_url text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare affected integer;
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito a superadministradores.' using errcode = '42501';
  end if;
  if p_user_id is null or length(trim(coalesce(p_display_name,''))) = 0 then
    raise exception 'Informe um nome válido.';
  end if;
  update public.profiles
    set display_name = left(trim(p_display_name),80),
        whatsapp = nullif(left(trim(coalesce(p_whatsapp,'')),30),''),
        avatar_url = nullif(left(trim(coalesce(p_avatar_url,'')),1000),'')
  where id = p_user_id;
  get diagnostics affected = row_count;
  if affected = 0 then raise exception 'Perfil não encontrado.'; end if;
  return jsonb_build_object('success',true,'affected',affected);
end;
$$;
revoke all on function public.platform_admin_update_profile(uuid,text,text,text) from public,anon;
grant execute on function public.platform_admin_update_profile(uuid,text,text,text) to authenticated;

-- Solicita atualização imediata do cache de funções do PostgREST.
notify pgrst, 'reload schema';



-- ============================================================
-- supabase/migrations/20261218000200_admin_audit_statistics_moderation.sql
-- ============================================================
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



-- ============================================================
-- supabase/migrations/20261218000300_admin_interactive_analytics.sql
-- ============================================================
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


-- ============================================================
-- Gestão da descrição dos grupos (2026-12-19)
-- ============================================================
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
