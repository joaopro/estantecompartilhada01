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
