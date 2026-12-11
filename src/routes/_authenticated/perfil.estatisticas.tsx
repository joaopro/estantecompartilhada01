import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ClipboardList, Users, CheckCircle2, Handshake, BookMarked, Clock3, LibraryBig } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/perfil/estatisticas")({
  head: () => pageHead("Estatísticas — Estante", "Painel interativo da sua atividade na biblioteca compartilhada."),
  component: ProfileStatisticsPage,
});

type Period = "all" | "30" | "90" | "365";
type ActivityRow = { date: string; books: number; loans: number; reviews: number };

function ProfileStatisticsPage() {
  const [period, setPeriod] = useState<Period>("all");
  const { data, isLoading, error } = useQuery({
    queryKey: ["profile-statistics-dashboard"],
    queryFn: async () => {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) throw new Error("Sessão não encontrada.");
      const userId = auth.user.id;
      const [books, loans, groups, reviews, progress] = await Promise.all([
        supabase.from("books").select("id,lendable,is_lent,created_at").eq("owner_id", userId),
        supabase.from("loans").select("id,status,owner_id,borrower_id,requested_at"),
        supabase.from("group_members").select("group_id,joined_at").eq("user_id", userId),
        supabase.from("book_reviews").select("id,created_at").eq("reviewer_id", userId),
        supabase.from("group_reading_progress").select("id,status,updated_at").eq("user_id", userId),
      ]);
      for (const result of [books, loans, groups, reviews, progress]) if (result.error) throw result.error;
      const ownLoans = loans.data ?? [];
      const ownProgress = progress.data ?? [];
      return {
        books: books.data ?? [],
        loans: ownLoans,
        groups: groups.data ?? [],
        reviews: reviews.data ?? [],
        progress: ownProgress,
      };
    },
  });

  const summary = useMemo(() => {
    if (!data) return null;
    const books = data.books;
    const loans = data.loans;
    const progress = data.progress;
    const now = new Date();
    const cutoff = period === "all" ? null : new Date(now.getTime() - Number(period) * 86400000);
    const inPeriod = (value: string | null) => !cutoff || (value ? new Date(value) >= cutoff : false);
    const monthly = new Map<string, ActivityRow>();
    const add = (dateValue: string, key: "books" | "loans" | "reviews") => {
      const date = new Date(dateValue);
      if (!inPeriod(dateValue)) return;
      const month = date.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      const row = monthly.get(month) ?? { date: month, books: 0, loans: 0, reviews: 0 };
      row[key] += 1;
      monthly.set(month, row);
    };
    books.forEach((item) => add(item.created_at, "books"));
    loans.filter((item) => item.owner_id === data.loans.find((loan) => loan.id === item.id)?.owner_id || item.borrower_id !== null)
      .forEach((item) => add(item.requested_at, "loans"));
    data.reviews.forEach((item) => add(item.created_at, "reviews"));
    const rows = Array.from(monthly.values()).slice(-12);
    return {
      totalBooks: books.length,
      available: books.filter((book) => book.lendable && !book.is_lent).length,
      lent: books.filter((book) => book.is_lent).length,
      totalLoans: loans.length,
      activeLoans: loans.filter((loan) => loan.status === "approved").length,
      pendingLoans: loans.filter((loan) => loan.status === "pending").length,
      returnedLoans: loans.filter((loan) => loan.status === "returned").length,
      groups: data.groups.length,
      reviews: data.reviews.length,
      reading: progress.filter((item) => item.status === "reading").length,
      completed: progress.filter((item) => item.status === "completed").length,
      notStarted: progress.filter((item) => item.status === "not_started").length,
      rows,
    };
  }, [data, period]);

  const chartMax = Math.max(1, ...(summary?.rows ?? []).flatMap((row) => [row.books, row.loans, row.reviews]));
  const cards = summary ? [
    { label: "Livros cadastrados", value: summary.totalBooks, detail: `${summary.available} disponíveis · ${summary.lent} emprestados`, icon: BookOpen },
    { label: "Empréstimos", value: summary.totalLoans, detail: `${summary.activeLoans} ativos · ${summary.pendingLoans} pendentes`, icon: ClipboardList },
    { label: "Devoluções", value: summary.returnedLoans, detail: "Empréstimos concluídos", icon: CheckCircle2 },
    { label: "Grupos", value: summary.groups, detail: "Participações em grupos", icon: Users },
    { label: "Resenhas", value: summary.reviews, detail: "Avaliações publicadas", icon: Handshake },
    { label: "Leituras em andamento", value: summary.reading, detail: `${summary.completed} concluídas · ${summary.notStarted} não iniciadas`, icon: BookMarked },
  ] : [];

  return <div className="mx-auto max-w-6xl space-y-6">
    <Link to="/estante" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Voltar à estante</Link>
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Seu percurso na comunidade</p><h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Painel de estatísticas</h1><p className="mt-2 text-sm text-muted-foreground">Acompanhe o catálogo, os empréstimos, os grupos e as listas de leitura.</p></div>
      <div className="flex flex-wrap gap-2" aria-label="Período das atividades">
        {[["all","Todo o período"],["30","30 dias"],["90","90 dias"],["365","12 meses"]].map(([value,label]) => <Button key={value} size="sm" variant={period === value ? "default" : "outline"} onClick={() => setPeriod(value as Period)}>{label}</Button>)}
      </div>
    </header>
    {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Calculando suas estatísticas…</p>}
    {error && <p role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">Não foi possível carregar o painel: {error.message}</p>}
    {summary && <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map(({label,value,icon:Icon,detail}) => <Card key={label}><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm text-muted-foreground">{label}</CardTitle><Icon className="size-4 text-primary" /></CardHeader><CardContent><p className="font-display text-3xl font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></CardContent></Card>)}</div>
      <Card><CardHeader><CardTitle className="font-display text-xl">Atividade ao longo do tempo</CardTitle><p className="text-sm text-muted-foreground">Registros de livros, empréstimos e resenhas no período selecionado.</p></CardHeader><CardContent>
        {summary.rows.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Ainda não há atividade registrada neste período.</p> : <div className="space-y-4">
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground"><span>■ Livros</span><span>■ Empréstimos</span><span>■ Resenhas</span></div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-12">{summary.rows.map((row) => <div key={row.date} className="min-w-0"><div className="flex h-40 items-end justify-center gap-1 border-b border-border px-1">{([[row.books,"bg-primary"],[row.loans,"bg-secondary-foreground"],[row.reviews,"bg-amber-600"]] as const).map(([value,color],index) => <div key={index} title={`${value}`} className={`w-full max-w-5 rounded-t-sm ${color}`} style={{height:`${Math.max(value ? 4 : 0, value / chartMax * 100)}%`}} />)}</div><p className="mt-2 truncate text-center text-[10px] text-muted-foreground">{row.date}</p></div>)}</div>
        </div>}
      </CardContent></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader><CardTitle className="font-display text-xl">Situação do catálogo</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div className="flex justify-between"><span>Disponíveis para empréstimo</span><strong>{summary.available}</strong></div><div className="flex justify-between"><span>Atualmente emprestados</span><strong>{summary.lent}</strong></div><div className="flex justify-between"><span>Não disponíveis</span><strong>{summary.totalBooks-summary.available-summary.lent}</strong></div></CardContent></Card>
        <Card><CardHeader><CardTitle className="font-display text-xl">Percurso de leitura</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div className="flex justify-between"><span>Em andamento</span><strong>{summary.reading}</strong></div><div className="flex justify-between"><span>Concluídas</span><strong>{summary.completed}</strong></div><div className="flex justify-between"><span>Não iniciadas</span><strong>{summary.notStarted}</strong></div><p className="text-xs text-muted-foreground">Considera o progresso pessoal nas listas de leitura compartilhadas dos grupos.</p></CardContent></Card>
      </div>
    </>}
    <p className="text-xs text-muted-foreground">Os indicadores refletem os registros disponíveis na sua conta. Empréstimos e grupos respeitam as permissões de acesso; não há rankings ou pontuações.</p>
  </div>;
}
