-- Group community profile and moderation helpers
alter table public.groups add column if not exists avatar_url text;
alter table public.group_members add column if not exists role text not null default 'member';
alter table public.group_members drop constraint if exists group_members_role_check;
alter table public.group_members add constraint group_members_role_check check (role in ('member','moderator'));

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
