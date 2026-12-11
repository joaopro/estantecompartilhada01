import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Book = Tables<"books">;
export type Group = Tables<"groups">;
export type Loan = Tables<"loans">;
export type Profile = Tables<"profiles">;

export type LoanView = Loan & {
  book: Pick<Book, "id" | "title" | "authors" | "cover_url"> | null;
  ownerName: string;
  borrowerName: string;
};

export type GroupMember = { userId: string; name: string; avatarUrl: string | null; joinedAt: string; role: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function displayName(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Alguém do grupo";
}

async function profilesFor(ids: string[]): Promise<Map<string, { name: string; avatarUrl: string | null }>> {
  const profiles = new Map<string, { name: string; avatarUrl: string | null }>();
  if (ids.length === 0) return profiles;
  const { data, error } = await supabase.from("profiles").select("id, display_name, avatar_url").in("id", ids);
  if (error) throw error;
  for (const p of data) profiles.set(p.id, { name: p.display_name, avatarUrl: p.avatar_url });
  return profiles;
}

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const myBooksQuery = (userId: string) =>
  queryOptions({
    queryKey: ["books", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("books")
        .select("*")
        .eq("owner_id", userId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

export const groupsQuery = () =>
  queryOptions({
    queryKey: ["groups"],
    queryFn: async () => {
      const [groups, members] = await Promise.all([
        supabase.from("groups").select("*").order("created_at", { ascending: true }),
        supabase.from("group_members").select("group_id"),
      ]);
      if (groups.error) throw groups.error;
      if (members.error) throw members.error;
      const counts = new Map<string, number>();
      for (const m of members.data) counts.set(m.group_id, (counts.get(m.group_id) ?? 0) + 1);
      return groups.data.map((g) => ({ ...g, memberCount: counts.get(g.id) ?? 0 }));
    },
  });

export const groupQuery = (groupId: string) =>
  queryOptions({
    queryKey: ["group", groupId],
    queryFn: async () => {
      if (!UUID.test(groupId)) throw notFound();
      const { data: group, error } = await supabase
        .from("groups")
        .select("*")
        .eq("id", groupId)
        .maybeSingle();
      if (error) throw error;
      if (!group) throw notFound();

      const { data: memberRows, error: membersError } = await supabase
        .from("group_members")
        .select("user_id, joined_at, role")
        .eq("group_id", groupId)
        .order("joined_at", { ascending: true });
      if (membersError) throw membersError;

      const ids = memberRows.map((m) => m.user_id);
      const profiles = await profilesFor(ids);
      const members: GroupMember[] = memberRows.map((m) => ({
        userId: m.user_id,
        name: displayName(profiles.get(m.user_id)?.name),
        avatarUrl: profiles.get(m.user_id)?.avatarUrl ?? null,
        joinedAt: m.joined_at,
        role: m.role,
      }));

      let books: Book[] = [];
      if (ids.length > 0) {
        const res = await supabase
          .from("books")
          .select("*")
          .in("owner_id", ids)
          .order("title", { ascending: true });
        if (res.error) throw res.error;
        books = res.data;
      }

      return { group, members, books };
    },
  });

export const loansQuery = () =>
  queryOptions({
    queryKey: ["loans"],
    queryFn: async (): Promise<LoanView[]> => {
      const { data: loans, error } = await supabase
        .from("loans")
        .select("*")
        .order("requested_at", { ascending: false });
      if (error) throw error;
      if (loans.length === 0) return [];

      const bookIds = [...new Set(loans.map((l) => l.book_id))];
      const userIds = [...new Set(loans.flatMap((l) => [l.owner_id, l.borrower_id]))];
      const [booksRes, profiles] = await Promise.all([
        supabase.from("books").select("id, title, authors, cover_url").in("id", bookIds),
        profilesFor(userIds),
      ]);
      if (booksRes.error) throw booksRes.error;
      const books = new Map(booksRes.data.map((b) => [b.id, b]));

      return loans.map((l) => ({
        ...l,
        book: books.get(l.book_id) ?? null,
        ownerName: displayName(profiles.get(l.owner_id)?.name),
        borrowerName: displayName(profiles.get(l.borrower_id)?.name),
      }));
    },
  });
