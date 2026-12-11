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
