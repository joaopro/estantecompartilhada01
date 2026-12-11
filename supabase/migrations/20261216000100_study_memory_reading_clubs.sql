-- Caderno de estudo, memória intelectual e clube de leitura por grupo.
create table if not exists public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id uuid references public.books(id) on delete set null,
  title text not null check (length(trim(title)) between 1 and 180),
  content text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists study_notes_user_updated_idx on public.study_notes(user_id, updated_at desc);
alter table public.study_notes enable row level security;
drop policy if exists "Users manage own study notes" on public.study_notes;
create policy "Users manage own study notes" on public.study_notes for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop trigger if exists study_notes_updated_at on public.study_notes;
create trigger study_notes_updated_at before update on public.study_notes
for each row execute function public.set_reader_library_updated_at();
grant select, insert, update, delete on public.study_notes to authenticated;

create table if not exists public.intellectual_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_type text not null default 'thought' check (entry_type in ('thought','quote','reference','learning')),
  title text not null check (length(trim(title)) between 1 and 180),
  content text not null default '',
  source text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists intellectual_entries_user_updated_idx on public.intellectual_entries(user_id, updated_at desc);
alter table public.intellectual_entries enable row level security;
drop policy if exists "Users manage own intellectual entries" on public.intellectual_entries;
create policy "Users manage own intellectual entries" on public.intellectual_entries for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop trigger if exists intellectual_entries_updated_at on public.intellectual_entries;
create trigger intellectual_entries_updated_at before update on public.intellectual_entries
for each row execute function public.set_reader_library_updated_at();
grant select, insert, update, delete on public.intellectual_entries to authenticated;

create table if not exists public.group_reading_club_readings (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 180),
  authors text not null default '',
  start_date date,
  target_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint group_reading_dates_check check (start_date is null or target_date is null or target_date >= start_date)
);
create unique index if not exists group_reading_one_active_per_group
on public.group_reading_club_readings(group_id) where is_active;
create index if not exists group_reading_group_created_idx on public.group_reading_club_readings(group_id, created_at desc);
alter table public.group_reading_club_readings enable row level security;
drop policy if exists "Members read club readings" on public.group_reading_club_readings;
create policy "Members read club readings" on public.group_reading_club_readings for select to authenticated
using (
  exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
  or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = (select auth.uid()))
);
drop policy if exists "Managers create club readings" on public.group_reading_club_readings;
create policy "Managers create club readings" on public.group_reading_club_readings for insert to authenticated
with check (created_by = (select auth.uid()) and public.can_manage_group(group_id));
drop policy if exists "Managers update club readings" on public.group_reading_club_readings;
create policy "Managers update club readings" on public.group_reading_club_readings for update to authenticated
using (public.can_manage_group(group_id)) with check (created_by = (select auth.uid()) and public.can_manage_group(group_id));
drop policy if exists "Managers delete club readings" on public.group_reading_club_readings;
create policy "Managers delete club readings" on public.group_reading_club_readings for delete to authenticated
using (public.can_manage_group(group_id));
grant select, insert, update, delete on public.group_reading_club_readings to authenticated;

create table if not exists public.group_reading_club_posts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  reading_id uuid references public.group_reading_club_readings(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists group_reading_posts_group_created_idx on public.group_reading_club_posts(group_id, created_at desc);
alter table public.group_reading_club_posts enable row level security;
drop policy if exists "Members read club discussions" on public.group_reading_club_posts;
create policy "Members read club discussions" on public.group_reading_club_posts for select to authenticated
using (
  exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
  or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = (select auth.uid()))
);
drop policy if exists "Members create club discussions" on public.group_reading_club_posts;
create policy "Members create club discussions" on public.group_reading_club_posts for insert to authenticated
with check (
  user_id = (select auth.uid()) and (
    exists (select 1 from public.groups g where g.id = group_id and g.created_by = (select auth.uid()))
    or exists (select 1 from public.group_members gm where gm.group_id = group_id and gm.user_id = (select auth.uid()))
  )
);
drop policy if exists "Authors and managers moderate club discussions" on public.group_reading_club_posts;
create policy "Authors and managers moderate club discussions" on public.group_reading_club_posts for delete to authenticated
using (
  user_id = (select auth.uid()) or public.can_manage_group(group_id)
);
grant select, insert, delete on public.group_reading_club_posts to authenticated;
