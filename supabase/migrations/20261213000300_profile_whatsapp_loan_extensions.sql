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
