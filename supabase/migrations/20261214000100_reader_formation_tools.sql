-- Estante Compartilhada: percurso pessoal de leitura e Livro de Sabedoria opcional.
create table if not exists public.reader_library (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid references public.books(id) on delete cascade,
  title text not null,
  authors text not null default '',
  cover_url text,
  category text,
  status text not null default 'wishlist'
    check (status in ('wishlist','reading','completed','paused')),
  personal_collection text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reader_library_book_title_check check (length(trim(title)) > 0)
);
create unique index if not exists reader_library_user_book_unique
  on public.reader_library(user_id, book_id) where book_id is not null;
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
