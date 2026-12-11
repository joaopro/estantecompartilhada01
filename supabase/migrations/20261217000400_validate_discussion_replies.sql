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
