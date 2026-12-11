import { useMemo } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Activity, BookOpen, ChartNoAxesCombined, ClipboardList, LibraryBig, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { supabase } from "@/integrations/supabase/client";
import { loansQuery, myBooksQuery } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/estatisticas")({
  head: () => pageHead("Estatísticas — Estante", "Visão geral da sua biblioteca e atividade."),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(myBooksQuery(context.user.id)),
      context.queryClient.ensureQueryData(loansQuery()),
      context.queryClient.ensureQueryData({ queryKey: ["statistics-groups", context.user.id], queryFn: async () => {
        const { data, error } = await supabase.from("group_members").select("group_id").eq("user_id", context.user.id);
        if (error) throw error;
        return data ?? [];
      }}),
    ]);
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: StatisticsPage,
});

function StatisticsPage() {
  const { user } = Route.useRouteContext();
  const { data: books } = useSuspenseQuery(myBooksQuery(user.id));
  const { data: allLoans } = useSuspenseQuery(loansQuery());
  const { data: groups } = useSuspenseQuery({
    queryKey: ["statistics-groups", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("group_members").select("group_id").eq("user_id", user.id);
      if (error) throw error;
      return data ?? [];
    },
  });
  const loans = allLoans.filter((item) => item.owner_id === user.id || item.borrower_id === user.id);
  const stats = useMemo(() => {
    const categories = new Map<string, number>();
    books.forEach((book) => { const key = book.category?.trim() || "Sem categoria"; categories.set(key, (categories.get(key) ?? 0) + 1); });
    const months = Array.from({ length: 12 }, (_, i) => {
      const date = new Date(new Date().getFullYear(), new Date().getMonth() - 11 + i, 1);
      return { key: date.getFullYear() + "-" + date.getMonth(), label: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), books: 0, loans: 0 };
    });
    const map = new Map(months.map((item) => [item.key, item]));
    const monthKey = (value: string) => { const date = new Date(value); return date.getFullYear() + "-" + date.getMonth(); };
    books.forEach((book) => { const item = map.get(monthKey(book.created_at)); if (item) item.books++; });
    loans.forEach((loan) => { const item = map.get(monthKey(loan.requested_at)); if (item) item.loans++; });
    const count = (...statuses: string[]) => loans.filter((loan) => statuses.includes(loan.status.toLowerCase())).length;
    return {
      books: books.length, available: books.filter((book) => book.lendable && !book.is_lent).length,
      lent: books.filter((book) => book.is_lent).length, groups: new Set(groups.map((g) => g.group_id)).size,
      loans: loans.length, pending: count("pending"), active: count("approved"), returned: count("returned"),
      sent: loans.filter((loan) => loan.borrower_id === user.id).length,
      received: loans.filter((loan) => loan.owner_id === user.id).length,
      categories: [...categories.entries()].sort((a,b) => b[1]-a[1]), months,
    };
  }, [books, loans, groups, user.id]);
  const peak = Math.max(1, ...stats.months.flatMap((m) => [m.books, m.loans]));
  const categoryPeak = Math.max(1, ...stats.categories.map((c) => c[1]));
  const cards = [
    { title: "Livros cadastrados", value: stats.books, note: stats.available + " disponíveis para empréstimo", Icon: BookOpen },
    { title: "Empréstimos", value: stats.loans, note: stats.pending + " pendentes · " + stats.active + " ativos", Icon: ClipboardList },
    { title: "Grupos", value: stats.groups, note: "Grupos dos quais participa", Icon: Users },
    { title: "Livros emprestados", value: stats.lent, note: "Do seu acervo", Icon: LibraryBig },
  ];
  return <div className="mx-auto max-w-6xl space-y-7 pb-10">
    <header className="border-b border-border/70 pb-6">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-primary"><ChartNoAxesCombined className="size-4" /> Painel de atividade</p>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Estatísticas</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Acompanhe o crescimento do seu acervo, a circulação dos livros e sua participação nos grupos.</p>
    </header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({title,value,note,Icon}) => <Card key={title} className="border-border/80 shadow-sm"><CardContent className="flex justify-between p-5"><div><p className="text-sm text-muted-foreground">{title}</p><p className="mt-2 font-display text-4xl font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</p><p className="mt-1 text-xs text-muted-foreground">{note}</p></div><span className="rounded-xl bg-primary/10 p-3 text-primary"><Icon className="size-5"/></span></CardContent></Card>)}
    </section>
    <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
      <Card className="border-border/80 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 font-display text-xl"><Activity className="size-5 text-primary"/> Atividade nos últimos 12 meses</CardTitle><p className="text-sm text-muted-foreground">Livros adicionados e empréstimos solicitados por mês.</p></CardHeader><CardContent>
        <div className="mb-4 flex gap-5 text-xs text-muted-foreground"><span>■ Livros</span><span className="text-amber-700">■ Empréstimos</span></div>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">{stats.months.map((m)=><div key={m.key} className="min-w-0"><div className="flex h-36 items-end justify-center gap-1 border-b border-border"><div title={m.books + " livros"} className="w-2.5 rounded-t bg-primary" style={{height:m.books?Math.max(4,m.books/peak*100)+"%":"2px"}}/><div title={m.loans + " empréstimos"} className="w-2.5 rounded-t bg-amber-600" style={{height:m.loans?Math.max(4,m.loans/peak*100)+"%":"2px"}}/></div><p className="mt-2 truncate text-center text-[10px] capitalize text-muted-foreground">{m.label}</p></div>)}</div>
      </CardContent></Card>
      <Card className="border-border/80 shadow-sm"><CardHeader><CardTitle className="font-display text-xl">Acervo por categoria</CardTitle><p className="text-sm text-muted-foreground">Distribuição dos livros cadastrados.</p></CardHeader><CardContent className="space-y-4">{stats.categories.length?stats.categories.slice(0,8).map(([name,n])=><div key={name} className="space-y-1.5"><div className="flex justify-between gap-3 text-xs"><span className="truncate text-muted-foreground">{name}</span><b>{n}</b></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:n/categoryPeak*100+"%"}}/></div></div>):<p className="py-8 text-center text-sm text-muted-foreground">Cadastre livros para visualizar as categorias.</p>}</CardContent></Card>
    </section>
    <section className="grid gap-4 md:grid-cols-2">
      <Card className="border-border/80 shadow-sm"><CardHeader><CardTitle className="font-display text-xl">Circulação de livros</CardTitle></CardHeader><CardContent className="space-y-4"><div className="flex justify-between border-b pb-3 text-sm"><span className="text-muted-foreground">Solicitações feitas</span><b className="font-display text-2xl">{stats.sent}</b></div><div className="flex justify-between border-b pb-3 text-sm"><span className="text-muted-foreground">Solicitações recebidas</span><b className="font-display text-2xl">{stats.received}</b></div><div className="grid grid-cols-3 gap-2 text-center">{[{label:"Pendentes",value:stats.pending},{label:"Ativos",value:stats.active},{label:"Devolvidos",value:stats.returned}].map((x)=><div key={x.label} className="rounded-lg bg-muted/50 p-3"><p className="font-display text-xl font-semibold">{x.value}</p><p className="text-[11px] text-muted-foreground">{x.label}</p></div>)}</div></CardContent></Card>
      <Card className="border-border/80 shadow-sm"><CardHeader><CardTitle className="font-display text-xl">Resumo da biblioteca</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-3">{[{label:"Disponíveis",value:stats.available},{label:"Emprestados",value:stats.lent},{label:"Categorias",value:stats.categories.length},{label:"Grupos",value:stats.groups}].map((x)=><div key={x.label} className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">{x.label}</p><p className="mt-1 font-display text-3xl font-semibold">{x.value}</p></div>)}</CardContent></Card>
    </section>
  </div>;
}
