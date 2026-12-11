import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ClipboardList, Users, CheckCircle2, Handshake } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/perfil/estatisticas")({
  head: () => pageHead("Estatísticas — Estante", "Resumo da sua atividade na biblioteca compartilhada."),
  component: ProfileStatisticsPage,
});

function ProfileStatisticsPage() {
  const { data: stats, isLoading, error } = useQuery({
    queryKey: ["profile-statistics"],
    queryFn: async () => {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) throw new Error("Sessão não encontrada.");
      const userId = auth.user.id;
      const [books, loans, groups, reviews] = await Promise.all([
        supabase.from("books").select("id,lendable,is_lent", { count: "exact" }).eq("owner_id", userId),
        supabase.from("loans").select("id,status,owner_id,borrower_id", { count: "exact" }),
        supabase.from("group_members").select("group_id", { count: "exact" }).eq("user_id", userId),
        supabase.from("book_reviews").select("id", { count: "exact" }).eq("reviewer_id", userId),
      ]);
      for (const result of [books, loans, groups, reviews]) if (result.error) throw result.error;
      const allLoans = loans.data ?? [];
      return {
        books: books.count ?? 0,
        available: (books.data ?? []).filter((book) => book.lendable && !book.is_lent).length,
        loans: loans.count ?? 0,
        activeLoans: allLoans.filter((loan) => loan.status === "approved").length,
        pendingLoans: allLoans.filter((loan) => loan.status === "pending").length,
        returnedLoans: allLoans.filter((loan) => loan.status === "returned").length,
        groups: groups.count ?? 0,
        reviews: reviews.count ?? 0,
      };
    },
  });
  const items = stats ? [
    { label: "Livros cadastrados", value: stats.books, icon: BookOpen, detail: `${stats.available} disponíveis para empréstimo` },
    { label: "Empréstimos", value: stats.loans, icon: ClipboardList, detail: `${stats.activeLoans} ativos · ${stats.pendingLoans} pendentes` },
    { label: "Devoluções concluídas", value: stats.returnedLoans, icon: CheckCircle2, detail: "Empréstimos marcados como devolvidos" },
    { label: "Grupos", value: stats.groups, icon: Users, detail: "Grupos dos quais você participa" },
    { label: "Resenhas", value: stats.reviews, icon: Handshake, detail: "Avaliações publicadas por você" },
  ] : [];
  return <div className="mx-auto max-w-4xl space-y-6">
    <Link to="/estante" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Voltar à estante</Link>
    <header><p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Seu percurso na comunidade</p><h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Minhas estatísticas</h1><p className="mt-2 text-sm text-muted-foreground">Um resumo objetivo da sua contribuição para a biblioteca compartilhada.</p></header>
    {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Calculando suas estatísticas…</p>}
    {error && <p role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">Não foi possível carregar suas estatísticas.</p>}
    {stats && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map(({label,value,icon:Icon,detail}) => <Card key={label}><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm text-muted-foreground">{label}</CardTitle><Icon className="size-4 text-primary" /></CardHeader><CardContent><p className="font-display text-3xl font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></CardContent></Card>)}</div>}
    <p className="text-xs text-muted-foreground">Os números refletem os registros disponíveis na sua conta e não são rankings nem pontuações.</p>
  </div>;
}
