-- Impede respostas ligadas a comentários de outro livro ou grupo.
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
  and (
    parent_id is null or exists (
      select 1 from public.group_book_discussions parent
      where parent.id = parent_id and parent.group_id = group_id
        and parent.book_id = book_id and parent.parent_id is null
    )
  )
);
