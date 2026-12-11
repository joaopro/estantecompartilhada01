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
