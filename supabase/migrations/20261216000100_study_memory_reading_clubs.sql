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
