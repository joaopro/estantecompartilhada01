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
