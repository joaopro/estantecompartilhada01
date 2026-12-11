/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase generated types may lag behind the latest migration. */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ClipboardList, Users, CheckCircle2, BookMarked, Star, Handshake, LibraryBig, UserRound, ChartNoAxesCombined } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/perfil/estatisticas")({
  head: () => pageHead("Estatísticas — Estante", "Visão geral da sua atividade na biblioteca compartilhada."),
  component: ProfileStatisticsPage,
});

type LoanRow = { id: string; status: string; owner_id: string; borrower_id: string; requested_at: string };
type ProgressRow = { id: string; status: string; updated_at: string | null };

function ProfileStatisticsPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["profile-statistics-dashboard"],
    queryFn: async () => {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!auth.user) throw new Error("Sessão não encontrada.");
      const userId = auth.user.id;
      const [books, loans, groups, reviews, progress] = await Promise.all([
        supabase.from("books").select("id,title,category,lendable,is_lent,created_at").eq("owner_id", userId),
        supabase.from("loans").select("id,status,owner_id,borrower_id,requested_at").or(`owner_id.eq.${userId},borrower_id.eq.${userId}`),
        supabase.from("group_members").select("group_id,joined_at").eq("user_id", userId),
        supabase.from("book_reviews").select("id,rating,created_at").eq("reviewer_id", userId),
        (supabase as any).from("group_reading_progress").select("id,status,updated_at").eq("user_id", userId),
      ]);
      for (const result of [books, loans, groups, reviews, progress]) if (result.error) throw result.error;
      return {
        books: books.data ?? [],
        loans: (loans.data ?? []) as LoanRow[],
        groups: groups.data ?? [],
        reviews: reviews.data ?? [],
        progress: (progress.data ?? []) as ProgressRow[],
      };
    },
  });

  const stats = useMemo(() => {
    if (!data) return null;
    const statusCount = (status: string) => data.loans.filter((loan) => loan.status === status).length;
    const categoryCounts = new Map<string, number>();
    data.books.forEach((book) => {
      const category = book.category?.trim() || "Sem categoria";
      categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
    });
    const categories = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1]);
    const monthly = new Map<string, { label: string; books: number; loans: number; reviews: number }>();
    const addMonth = (value: string, key: "books" | "loans" | "reviews") => {
      const date = new Date(value);
      const keyDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const label = date.toLocaleDateString("pt-BR", { month: "short", year: "numeric" });
      const row = monthly.get(keyDate) ?? { label, books: 0, loans: 0, reviews: 0 };
      row[key] += 1;
      monthly.set(keyDate, row);
    };
    data.books.forEach((item) => addMonth(item.created_at, "books"));
    data.loans.forEach((item) => addMonth(item.requested_at, "loans"));
    data.reviews.forEach((item) => addMonth(item.created_at, "reviews"));
    const activity = [...monthly.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12).map(([, row]) => row);
    return {
      books: data.books.length,
      available: data.books.filter((book) => book.lendable && !book.is_lent).length,
      lentBooks: data.books.filter((book) => book.is_lent).length,
      notLendable: data.books.filter((book) => !book.lendable).length,
      loans: data.loans.length,
      pending: statusCount("pending"),
      approved: statusCount("approved"),
      returned: statusCount("returned"),
      groups: data.groups.length,
      reviews: data.reviews.length,
      averageRating: data.reviews.length ? data.reviews.reduce((sum, review) => sum + Number(review.rating ?? 0), 0) / data.reviews.length : 0,
      reading: data.progress.filter((item) => item.status === "reading").length,
      completed: data.progress.filter((item) => item.status === "completed").length,
      notStarted: data.progress.filter((item) => item.status === "not_started").length,
      categories,
      activity,
    };
  }, [data]);

  const maxActivity = Math.max(1, ...(stats?.activity ?? []).flatMap((row) => [row.books, row.loans, row.reviews]));
  const maxCategory = Math.max(1, ...(stats?.categories ?? []).map(([, count]) => count));
  const cards = stats ? [
    { label: "Livros no catálogo", value: stats.books, detail: `${stats.available} disponíveis para empréstimo`, icon: BookOpen },
    { label: "Empréstimos", value: stats.loans, detail: `${stats.pending} pendentes · ${stats.approved} ativos · ${stats.returned} devolvidos`, icon: ClipboardList },
    { label: "Grupos", value: stats.groups, detail: "Grupos dos quais participa", icon: Users },
    { label: "Leituras concluídas", value: stats.completed, detail: `${stats.reading} em andamento · ${stats.notStarted} não iniciadas`, icon: BookMarked },
    { label: "Resenhas publicadas", value: stats.reviews, detail: stats.reviews ? `Nota média: ${stats.averageRating.toFixed(1)} de 5` : "Ainda sem avaliações", icon: Star },
    { label: "Livros emprestados", value: stats.lentBooks, detail: `${stats.notLendable} não disponíveis para empréstimo`, icon: Handshake },
  ] : [];

  return <div className="mx-auto max-w-6xl space-y-6">
    <Link to="/perfil" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Voltar ao perfil</Link>
    <nav aria-label="Seções do perfil" className="grid grid-cols-2 gap-2 rounded-xl border border-border/80 bg-muted/40 p-1.5">
      <Link to="/perfil" className="flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"><UserRound className="size-4" /> Meu perfil</Link>
      <div aria-current="page" className="flex items-center justify-center gap-2 rounded-lg bg-card px-3 py-2.5 text-sm font-semibold text-foreground shadow-sm"><ChartNoAxesCombined className="size-4" /> Estatísticas</div>
    </nav>
    <header className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Seu percurso na comunidade</p>
      <h1 className="font-display text-3xl font-semibold sm:text-4xl">Minhas estatísticas</h1>
      <p className="max-w-2xl text-sm text-muted-foreground">Um panorama da sua vida literária na Estante: catálogo, circulação de livros, grupos e leituras. Os números consideram todo o seu histórico.</p>
    </header>
    {isLoading && <p className="py-8 text-center text-sm text-muted-foreground">Reunindo suas estatísticas…</p>}
    {error && <p role="alert" className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">Não foi possível carregar suas estatísticas: {error.message}</p>}
    {stats && <>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ label, value, detail, icon: Icon }) => <Card key={label} className="border-border/80 shadow-sm"><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle><Icon className="size-4 text-primary" /></CardHeader><CardContent><p className="font-display text-3xl font-semibold tabular-nums">{value.toLocaleString("pt-BR")}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></CardContent></Card>)}
      </section>
      <Card className="border-border/80 shadow-sm">
        <CardHeader><CardTitle className="font-display text-xl">Sua atividade ao longo do tempo</CardTitle><p className="text-sm text-muted-foreground">Últimos 12 meses com registros, sem limitar os totais acima.</p></CardHeader>
        <CardContent>
          {stats.activity.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Sua atividade aparecerá aqui conforme você cadastrar livros, participar de empréstimos e publicar resenhas.</p> : <>
            <div className="mb-4 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-primary" /> Livros</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-amber-600" /> Empréstimos</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-muted-foreground" /> Resenhas</span></div>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-12">{stats.activity.map((row) => <div key={row.label} className="min-w-0"><div className="flex h-36 items-end justify-center gap-1 border-b border-border px-1"><div title={`${row.books} livros`} className="w-full max-w-5 rounded-t-sm bg-primary" style={{ height: `${Math.max(row.books ? 4 : 0, row.books / maxActivity * 100)}%` }} /><div title={`${row.loans} empréstimos`} className="w-full max-w-5 rounded-t-sm bg-amber-600" style={{ height: `${Math.max(row.loans ? 4 : 0, row.loans / maxActivity * 100)}%` }} /><div title={`${row.reviews} resenhas`} className="w-full max-w-5 rounded-t-sm bg-muted-foreground" style={{ height: `${Math.max(row.reviews ? 4 : 0, row.reviews / maxActivity * 100)}%` }} /></div><p className="mt-2 truncate text-center text-[10px] text-muted-foreground">{row.label}</p></div>)}</div>
          </>}
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-border/80 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 font-display text-xl"><LibraryBig className="size-5 text-primary" /> Composição da estante</CardTitle></CardHeader><CardContent className="space-y-4">
          <div className="flex justify-between text-sm"><span>Disponíveis para empréstimo</span><strong>{stats.available}</strong></div>
          <div className="flex justify-between text-sm"><span>Atualmente emprestados</span><strong>{stats.lentBooks}</strong></div>
          <div className="flex justify-between text-sm"><span>Não emprestáveis</span><strong>{stats.notLendable}</strong></div>
          <div className="border-t border-border pt-3"><p className="mb-3 text-sm font-medium">Categorias mais presentes</p>{stats.categories.length ? <div className="space-y-3">{stats.categories.slice(0, 6).map(([name, count]) => <div key={name} className="space-y-1"><div className="flex justify-between gap-3 text-xs"><span className="truncate">{name}</span><strong>{count}</strong></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${count / maxCategory * 100}%` }} /></div></div>)}</div> : <p className="text-xs text-muted-foreground">As categorias dos seus livros aparecerão aqui.</p>}</div>
        </CardContent></Card>
        <Card className="border-border/80 shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 font-display text-xl"><CheckCircle2 className="size-5 text-primary" /> Seu percurso de leitura</CardTitle></CardHeader><CardContent className="space-y-4">
          {[["Em andamento",stats.reading],["Concluídas",stats.completed],["Não iniciadas",stats.notStarted]].map(([label,value]) => <div key={label} className="flex items-center justify-between border-b border-border/60 pb-3 text-sm last:border-0"><span>{label}</span><strong className="font-display text-xl">{value}</strong></div>)}
          <p className="text-xs leading-relaxed text-muted-foreground">Considera o progresso que você registrou nas listas de leitura compartilhadas dos grupos dos quais participa.</p>
        </CardContent></Card>
      </div>
    </>}
    <p className="text-xs text-muted-foreground">Os dados são pessoais e refletem os registros associados à sua conta. Não há configurações, rankings ou pontuações neste painel.</p>
  </div>;
}
