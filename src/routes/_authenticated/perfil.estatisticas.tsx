import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ClipboardList, Users, ChartNoAxesCombined, LibraryBig, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/perfil/estatisticas")({
  head: () => pageHead("Estatísticas — Estante", "Painel pessoal de atividade na Estante Compartilhada."),
  component: ProfileStatisticsPage,
});

type BookRow = { id: string; title: string; category: string | null; created_at: string };
type LoanRow = { id: string; status: string; owner_id: string; borrower_id: string; requested_at: string };

function ProfileStatisticsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["profile-statistics-dashboard"],
    queryFn: async () => {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) throw new Error("Sessão não encontrada.");
      const userId = auth.user.id;
      const [books, loans, groups] = await Promise.all([
        supabase.from("books").select("id,title,category,created_at").eq("owner_id", userId),
        supabase.from("loans").select("id,status,owner_id,borrower_id,requested_at").or(`owner_id.eq.${userId},borrower_id.eq.${userId}`),
        supabase.from("group_members").select("group_id").eq("user_id", userId),
      ]);
      for (const result of [books, loans, groups]) {
        if (result.error) throw result.error;
      }
      return {
        books: (books.data ?? []) as BookRow[],
        loans: (loans.data ?? []) as LoanRow[],
        groups: groups.data ?? [],
        userId,
      };
    },
    staleTime: 60_000,
  });

  const stats = useMemo(() => {
    if (!data) return null;
    const countStatus = (...statuses: string[]) =>
      data.loans.filter((loan) => statuses.includes(loan.status.toLowerCase())).length;
    const categoriesMap = new Map<string, number>();
    data.books.forEach((book) => {
      const name = book.category?.trim() || "Sem categoria";
      categoriesMap.set(name, (categoriesMap.get(name) ?? 0) + 1);
    });
    const categories = [...categoriesMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);

    const now = new Date();
    const months = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (11 - index), 1);
      return {
        key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
        label: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
        books: 0,
        loans: 0,
      };
    });
    const monthMap = new Map(months.map((month) => [month.key, month]));
    const monthKey = (value: string) => {
      const date = new Date(value);
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    };
    data.books.forEach((book) => {
      const month = monthMap.get(monthKey(book.created_at));
      if (month) month.books += 1;
    });
    data.loans.forEach((loan) => {
      const month = monthMap.get(monthKey(loan.requested_at));
      if (month) month.loans += 1;
    });

    return {
      books: data.books.length,
      loans: data.loans.length,
      groups: new Set(data.groups.map((item) => item.group_id)).size,
      pending: countStatus("pending"),
      active: countStatus("approved", "accepted", "active"),
      returned: countStatus("returned", "completed"),
      rejected: countStatus("rejected", "declined", "cancelled"),
      sent: data.loans.filter((loan) => loan.borrower_id === data.userId).length,
      received: data.loans.filter((loan) => loan.owner_id === data.userId).length,
      categories,
      months,
    };
  }, [data]);

  const maxMonthly = Math.max(1, ...(stats?.months ?? []).flatMap((month) => [month.books, month.loans]));
  const maxCategory = Math.max(1, ...(stats?.categories ?? []).map(([, count]) => count));

  const cards = stats ? [
    { label: "Livros cadastrados", value: stats.books, detail: "Obras no seu catálogo", icon: BookOpen },
    { label: "Empréstimos", value: stats.loans, detail: `${stats.pending} aguardando · ${stats.active} ativos`, icon: ClipboardList },
    { label: "Grupos", value: stats.groups, detail: "Grupos dos quais participa", icon: Users },
  ] : [];

  return (
    <main className="mx-auto max-w-6xl space-y-7 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/perfil" className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card px-3.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
          <ArrowLeft className="size-4" /> Voltar ao perfil
        </Link>
        <span className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
          <ChartNoAxesCombined className="size-4 text-primary" /> Painel pessoal
        </span>
      </div>

      <nav aria-label="Seções do perfil" className="grid grid-cols-2 gap-2 rounded-xl border border-border/80 bg-muted/40 p-1.5">
        <Link to="/perfil" className="flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground">Meu perfil</Link>
        <div aria-current="page" className="flex items-center justify-center gap-2 rounded-lg bg-card px-3 py-2.5 text-sm font-semibold text-foreground shadow-sm">
          <ChartNoAxesCombined className="size-4" /> Estatísticas
        </div>
      </nav>

      <header className="border-b border-border/70 pb-6">
        <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-primary">Seu percurso na Estante</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Minhas estatísticas</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Acompanhe seu catálogo, a circulação dos seus livros e sua participação nos grupos em um só lugar.
        </p>
      </header>

      {isLoading && <div className="rounded-2xl border border-border/70 bg-card px-6 py-12 text-center text-sm text-muted-foreground">Carregando seu painel de estatísticas…</div>}
      {error && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">Não foi possível carregar as estatísticas: {error.message}</div>}

      {stats && <>
        <section className="grid gap-4 sm:grid-cols-3">
          {cards.map(({ label, value, detail, icon: Icon }) => (
            <Card key={label} className="overflow-hidden border-border/80 shadow-sm">
              <CardContent className="flex items-start justify-between p-5 sm:p-6">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{label}</p>
                  <p className="mt-3 font-display text-4xl font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
                </div>
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
              </CardContent>
            </Card>
          ))}
        </section>

        <section className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
          <Card className="border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="font-display text-xl">Atividade nos últimos 12 meses</CardTitle>
              <p className="text-sm text-muted-foreground">Novos livros cadastrados e empréstimos registrados por mês.</p>
            </CardHeader>
            <CardContent>
              <div className="mb-5 flex flex-wrap gap-5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-sm bg-primary" /> Livros</span>
                <span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-sm bg-amber-600" /> Empréstimos</span>
              </div>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">
                {stats.months.map((month) => (
                  <div key={month.key} className="min-w-0">
                    <div className="flex h-36 items-end justify-center gap-1 border-b border-border px-0.5">
                      <div title={`${month.books} livros`} className="w-2.5 rounded-t-sm bg-primary transition-all" style={{ height: month.books ? `${Math.max(5, month.books / maxMonthly * 100)}%` : "2px" }} />
                      <div title={`${month.loans} empréstimos`} className="w-2.5 rounded-t-sm bg-amber-600 transition-all" style={{ height: month.loans ? `${Math.max(5, month.loans / maxMonthly * 100)}%` : "2px" }} />
                    </div>
                    <p className="mt-2 truncate text-center text-[10px] capitalize text-muted-foreground">{month.label}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/80 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-display text-xl"><LibraryBig className="size-5 text-primary" /> Categorias da estante</CardTitle>
              <p className="text-sm text-muted-foreground">Como seu catálogo está distribuído.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              {stats.categories.length ? stats.categories.map(([name, count]) => (
                <div key={name} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="truncate text-muted-foreground">{name}</span>
                    <strong className="tabular-nums">{count}</strong>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${count / maxCategory * 100}%` }} />
                  </div>
                </div>
              )) : <p className="py-8 text-center text-sm text-muted-foreground">As categorias aparecerão quando você cadastrar livros.</p>}
            </CardContent>
          </Card>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <Card className="border-border/80 shadow-sm">
            <CardHeader><CardTitle className="font-display text-xl">Movimentação de empréstimos</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3">
                <span className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowUpRight className="size-4" /> Pedidos que você fez</span>
                <strong className="font-display text-2xl tabular-nums">{stats.sent}</strong>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3">
                <span className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowDownLeft className="size-4" /> Pedidos recebidos</span>
                <strong className="font-display text-2xl tabular-nums">{stats.received}</strong>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="rounded-lg bg-muted/50 p-3"><p className="font-display text-xl font-semibold">{stats.pending}</p><p className="mt-1 text-[11px] text-muted-foreground">Pendentes</p></div>
                <div className="rounded-lg bg-muted/50 p-3"><p className="font-display text-xl font-semibold">{stats.active}</p><p className="mt-1 text-[11px] text-muted-foreground">Ativos</p></div>
                <div className="rounded-lg bg-muted/50 p-3"><p className="font-display text-xl font-semibold">{stats.returned}</p><p className="mt-1 text-[11px] text-muted-foreground">Devolvidos</p></div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border/80 shadow-sm">
            <CardHeader><CardTitle className="font-display text-xl">Resumo da sua biblioteca</CardTitle></CardHeader>
            <CardContent className="flex h-full flex-col justify-center gap-3">
              <div className="rounded-xl border border-border/70 p-4">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Livros no catálogo</p>
                <p className="mt-1 font-display text-3xl font-semibold">{stats.books.toLocaleString("pt-BR")}</p>
              </div>
              <div className="rounded-xl border border-border/70 p-4">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Participação em grupos</p>
                <p className="mt-1 font-display text-3xl font-semibold">{stats.groups.toLocaleString("pt-BR")}</p>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">Os indicadores são calculados a partir dos registros vinculados à sua conta e atualizados quando o painel é consultado.</p>
            </CardContent>
          </Card>
        </section>
      </>}
    </main>
  );
}
