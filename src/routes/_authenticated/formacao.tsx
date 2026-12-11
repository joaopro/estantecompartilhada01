/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase does not yet include generated types for reader_library and wisdom_entries. */
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, Bookmark, Check, ChevronRight, History, Plus, Search } from "lucide-react";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { myBooksQuery, type Book } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/formacao")({
  head: () => pageHead("Histórico de leitura — Estante", "Acompanhe os livros que deseja ler, está lendo ou já concluiu."),
  loader: ({ context }) => context.queryClient.ensureQueryData(myBooksQuery(context.user.id)),
  component: FormationPage,
});

type Status = "not_started" | "wishlist" | "reading" | "completed" | "paused";
type Entry = {
  id: string;
  user_id: string;
  book_id: string | null;
  title: string;
  authors: string;
  cover_url: string | null;
  category: string | null;
  status: Status;
  personal_collection: string | null;
  tags: string[];
  created_at: string;
  updated_at?: string;
};

const STATUS_LABEL: Record<Status, string> = {
  not_started: "Ainda não comecei",
  wishlist: "Quero ler",
  reading: "Em leitura",
  completed: "Concluído",
  paused: "Em pausa",
};

const PATHS = [
  { title: "Filosofia", eyebrow: "A busca pela sabedoria", category: "Filosofia", description: "Metafísica, ética, lógica e as grandes perguntas sobre a realidade, o homem e o bem.", note: "Procure distinguir os textos dos próprios filósofos dos comentários e introduções." },
  { title: "Teologia e tradição cristã", eyebrow: "Fé que busca compreender", category: "Religião", description: "Sagrada Escritura, Catecismo, Padres da Igreja, Doutores, documentos do Magistério e espiritualidade.", note: "Identifique sempre se a obra é documento oficial da Igreja, texto de um santo ou estudo de um autor." },
  { title: "História e civilização", eyebrow: "A memória dos povos", category: "História", description: "Antiguidade, Idade Média, história do Brasil, instituições, cultura e formação das sociedades.", note: "Compare fontes e autores; diferencie documentos históricos de interpretações posteriores." },
  { title: "Literatura e clássicos", eyebrow: "A escola da imaginação", category: "Literatura clássica", description: "Grandes romances, poesia, tragédia e obras que atravessaram gerações.", note: "Leia com atenção à linguagem, ao contexto e às virtudes ou vícios representados." },
  { title: "Biografias e grandes homens", eyebrow: "Aprender com vidas concretas", category: "Biografia", description: "Santos, pensadores, cientistas, estadistas, artistas e personagens que marcaram a história.", note: "Uma biografia é uma interpretação da vida: observe o autor, as fontes e o contexto." },
  { title: "Ciências e conhecimento", eyebrow: "A ordem da criação", category: "Didático", description: "Ciências naturais, matemática, técnica e obras de introdução ao conhecimento.", note: "Prefira obras com referências, método explícito e distinção entre evidência e hipótese." },
];

function FormationPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: books } = useSuspenseQuery(myBooksQuery(user.id));
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ["reader-library", user.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("reader_library").select("*").eq("user_id", user.id).order("updated_at", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });
  const { data: activityStats } = useQuery({
    queryKey: ["reading-activity-stats", user.id],
    queryFn: async () => {
      const [loansRes, membershipsRes, ownedGroupsRes] = await Promise.all([
        supabase.from("loans").select("id, returned_at").or("owner_id.eq." + user.id + ",borrower_id.eq." + user.id),
        supabase.from("group_members").select("group_id").eq("user_id", user.id),
        supabase.from("groups").select("id").eq("created_by", user.id),
      ]);
      if (loansRes.error) throw loansRes.error;
      if (membershipsRes.error) throw membershipsRes.error;
      if (ownedGroupsRes.error) throw ownedGroupsRes.error;
      return {
        loans: loansRes.data.length,
        returnedLoans: loansRes.data.filter((loan) => Boolean(loan.returned_at)).length,
        groups: new Set([...membershipsRes.data.map((item) => item.group_id), ...ownedGroupsRes.data.map((item) => item.id)]).size,
      };
    },
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedPath, setSelectedPath] = useState<(typeof PATHS)[number] | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newAuthors, setNewAuthors] = useState("");

  const entryByBook = useMemo(() => new Map(entries.filter((e) => e.book_id).map((e) => [e.book_id!, e])), [entries]);
  const completedHistory = useMemo(() => entries.filter((entry) => entry.status === "completed").sort((a, b) => new Date(b.updated_at ?? b.created_at).getTime() - new Date(a.updated_at ?? a.created_at).getTime()).slice(0, 5), [entries]);
  const visible = useMemo(() => {
    const shelf = books.map((book) => {
      const entry = entryByBook.get(book.id);
      return { book, entry, title: book.title, authors: book.authors, category: book.category, status: entry?.status ?? "not_started" as Status, collection: entry?.personal_collection ?? "", tags: entry?.tags ?? [], wishlist: false };
    });
    const wishlist = entries.filter((e) => !e.book_id).map((entry) => ({
      book: null, entry, title: entry.title, authors: entry.authors, category: entry.category,
      status: entry.status, collection: entry.personal_collection ?? "", tags: entry.tags ?? [], wishlist: true,
    }));
    return [...shelf, ...wishlist].filter((item) => {
      const q = search.trim().toLocaleLowerCase("pt-BR");
      const matchesSearch = !q || item.title.toLocaleLowerCase("pt-BR").includes(q) || item.authors.toLocaleLowerCase("pt-BR").includes(q) || item.tags.join(" ").toLocaleLowerCase("pt-BR").includes(q) || item.collection.toLocaleLowerCase("pt-BR").includes(q);
      const matchesStatus = statusFilter === "all" || item.status === statusFilter;
      const matchesCategory = categoryFilter === "all" || item.category === categoryFilter;
      return matchesSearch && matchesStatus && matchesCategory;
    });
  }, [books, entries, entryByBook, search, statusFilter, categoryFilter]);

  const openItem = (item: ReadingItem) => {
    const itemKey = item.book ? `book_${item.book.id}` : `entry_${item.entry?.id ?? ""}`;
    if (itemKey.endsWith("_")) return;
    void navigate({ to: "/formacao/$itemKey" as never, params: { itemKey } as never });
  };

  const saveEntry = useMutation({
    mutationFn: async ({ book, status, collection, tags }: { book: Book; status: Status; collection: string; tags: string[] }) => {
      const payload = { user_id: user.id, book_id: book.id, title: book.title, authors: book.authors, cover_url: book.cover_url, category: book.category, status, personal_collection: collection.trim() || null, tags };
      const { error } = await (supabase as any).from("reader_library").upsert(payload, { onConflict: "user_id,book_id" });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reader-library", user.id] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  const addWishlist = useMutation({
    mutationFn: async () => {
      if (!newTitle.trim()) throw new Error("Informe o título da obra.");
      const { error } = await (supabase as any).from("reader_library").insert({
        user_id: user.id, book_id: null, title: newTitle.trim(), authors: newAuthors.trim(),
        status: "wishlist", tags: [], personal_collection: null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["reader-library", user.id] });
      setNewTitle(""); setNewAuthors(""); setAddOpen(false);
      toast.success("Obra adicionada à lista de leitura.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível adicionar."),
  });

  const updateWishlist = useMutation({
    mutationFn: async ({ id, status, collection, tags }: { id: string; status: Status; collection: string; tags: string[] }) => {
      const { error } = await (supabase as any).from("reader_library").update({
        status, personal_collection: collection.trim() || null, tags,
      }).eq("id", id).eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reader-library", user.id] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  const removeWishlist = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any).from("reader_library").delete().eq("id", id).eq("user_id", user.id).is("book_id", null);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["reader-library", user.id] }),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível remover."),
  });

  const counts = {
    reading: books.filter((b) => entryByBook.get(b.id)?.status === "reading").length + entries.filter((e) => !e.book_id && e.status === "reading").length,
    completed: books.filter((b) => entryByBook.get(b.id)?.status === "completed").length + entries.filter((e) => !e.book_id && e.status === "completed").length,
    wishlist: books.filter((b) => entryByBook.get(b.id)?.status === "wishlist").length + entries.filter((e) => !e.book_id && e.status === "wishlist").length,
  };

  return (
    <div className="space-y-9">
      <section className="rounded-2xl border bg-card p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Seu histórico</p>
            <h1 className="mt-1 font-display text-3xl">Histórico de leitura</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Registre o que já leu, o que está lendo e as obras que pretende conhecer. Este histórico é independente dos empréstimos.</p>
          </div>
          <Button className="w-full sm:w-auto" onClick={() => setAddOpen(true)}><Plus className="size-4" /> Adicionar obra</Button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {([
            { key: "reading", label: "Em leitura", value: counts.reading, color: "text-primary" },
            { key: "completed", label: "Concluídos", value: counts.completed, color: "text-[#A63D32]" },
            { key: "wishlist", label: "Quero ler", value: counts.wishlist, color: "text-[#A17A32]" },
          ] as const).map((item) => (
            <button key={item.key} type="button" onClick={() => { setStatusFilter(item.key); setLibraryOpen(true); }}
              className="rounded-xl border bg-background/70 p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent/40">
              <p className={`text-2xl font-semibold tabular-nums ${item.color}`}>{item.value}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{item.label}</p>
            </button>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {([
            { label: "Livros cadastrados", value: books.length },
            { label: "Empréstimos realizados", value: activityStats?.loans ?? "—" },
            { label: "Devoluções concluídas", value: activityStats?.returnedLoans ?? "—" },
            { label: "Grupos participantes", value: activityStats?.groups ?? "—" },
          ]).map((item) => <div key={item.label} className="rounded-xl border bg-background/70 p-3"><p className="text-xl font-semibold tabular-nums">{item.value}</p><p className="mt-0.5 text-xs text-muted-foreground">{item.label}</p></div>)}
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-display text-xl">Organize por assunto</h2>
          <p className="text-sm text-muted-foreground">Escolha uma área para abrir seu acervo temático.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PATHS.map((path) => {
            const total = visible.filter((item) => item.category === path.category).length;
            return <button key={path.title} type="button" onClick={() => setSelectedPath(path)}
              className="flex items-center gap-3 rounded-xl border bg-card p-3.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/30">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><BookOpen className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{path.title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{total} {total === 1 ? "obra" : "obras"}</span></span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>;
          })}
        </div>
      </section>

      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-2"><History className="size-5 text-primary" /><h2 className="font-display text-lg">Leituras concluídas recentemente</h2></div>
        {completedHistory.length ? <ul className="mt-3 divide-y">{completedHistory.map((entry) => <li key={entry.id} className="flex min-w-0 flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"><span className="min-w-0 break-words text-sm font-medium">{entry.title}</span><span className="shrink-0 text-xs text-muted-foreground">Concluído em {new Date(entry.updated_at ?? entry.created_at).toLocaleDateString("pt-BR")}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">As obras marcadas como concluídas aparecerão aqui, da mais recente para a mais antiga.</p>}
      </section>

      <section className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-display text-lg">Meu acervo de leitura</h2><p className="text-sm text-muted-foreground">Consulte e atualize o estado de todas as suas leituras.</p></div>
        <Button variant="outline" onClick={() => { setStatusFilter("all"); setCategoryFilter("all"); setLibraryOpen(true); }}>Abrir histórico <ChevronRight className="size-4" /></Button>
      </section>

      <Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] overflow-y-auto p-4 sm:w-full sm:max-w-5xl sm:p-6">
          <DialogHeader><DialogTitle className="font-display text-2xl">Meu histórico de leitura</DialogTitle><DialogDescription>Pesquise, filtre e atualize as obras do seu acervo.</DialogDescription></DialogHeader>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_180px_190px]">
            <div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar título, autor, etiqueta ou coleção..." className="pl-9" /></div>
            <select aria-label="Filtrar por estado" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todos os estados</option>{Object.entries(STATUS_LABEL).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
            <select aria-label="Filtrar por área" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todas as áreas</option>{PATHS.map((p) => <option key={p.category} value={p.category}>{p.title}</option>)}</select>
          </div>
          {isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Abrindo seu caderno de leitura…</p> : visible.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card/70 px-5 py-10 text-center"><Bookmark className="mx-auto size-7 text-muted-foreground/60" /><h3 className="mt-3 font-display text-xl">Nenhuma obra nesta seleção</h3><p className="mt-1 text-sm text-muted-foreground">Adicione uma obra à lista ou altere os filtros.</p></div>
          ) : <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">{visible.map((item) => <ReadingCard key={item.entry?.id ?? item.book?.id} item={item} onSave={(values) => item.book ? saveEntry.mutate({ book: item.book, ...values }) : item.entry && updateWishlist.mutate({ id: item.entry.id, ...values })} onRemove={() => item.entry && removeWishlist.mutate(item.entry.id)} userId={user.id} onOpen={() => openItem(item)} />)}</div>}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(selectedPath)} onOpenChange={(open) => { if (!open) setSelectedPath(null); }}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] overflow-y-auto p-4 sm:w-full sm:max-w-4xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{selectedPath?.title}</DialogTitle>
            <DialogDescription>{selectedPath?.description}</DialogDescription>
          </DialogHeader>
          {selectedPath && <div className="space-y-4">
            <p className="rounded-lg border bg-secondary/35 p-3 text-sm leading-relaxed"><strong>Critério de leitura:</strong> {selectedPath.note}</p>
            {(() => {
              const areaItems = visible.filter((item) => item.category === selectedPath.category);
              return areaItems.length ? <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                {areaItems.map((item) => <ReadingCard key={item.entry?.id ?? item.book?.id} item={item} onSave={(values) => item.book ? saveEntry.mutate({ book: item.book, ...values }) : item.entry && updateWishlist.mutate({ id: item.entry.id, ...values })} onRemove={() => item.entry && removeWishlist.mutate(item.entry.id)} userId={user.id} onOpen={() => openItem(item)} />)}
              </div> : <div className="rounded-xl border border-dashed p-8 text-center"><BookOpen className="mx-auto size-7 text-muted-foreground/60" /><p className="mt-2 font-medium">Ainda não há obras nesta área.</p><p className="mt-1 text-sm text-muted-foreground">Adicione um livro à sua estante ou à lista de leitura e classifique-o nesta área.</p></div>;
            })()}
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setSelectedPath(null)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-[calc(100vw-1rem)] max-h-[92dvh] overflow-y-auto p-4 sm:w-full sm:p-6">
          <DialogHeader><DialogTitle>Adicionar obra à lista</DialogTitle><DialogDescription>Inclua livros que deseja ler, mesmo que ainda não façam parte da sua estante física.</DialogDescription></DialogHeader>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); addWishlist.mutate(); }}>
            <div className="space-y-1.5"><Label htmlFor="wishlist-title">Título</Label><Input id="wishlist-title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} maxLength={300} required /></div>
            <div className="space-y-1.5"><Label htmlFor="wishlist-author">Autor (opcional)</Label><Input id="wishlist-author" value={newAuthors} onChange={(e) => setNewAuthors(e.target.value)} maxLength={300} /></div>
            <DialogFooter><Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>Cancelar</Button><Button type="submit" disabled={addWishlist.isPending}>Adicionar</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

type ReadingItem = { book: Book | null; entry: Entry | undefined; title: string; authors: string; category: string | null; status: Status; collection: string; tags: string[]; wishlist: boolean };

function ReadingCard({ item, onSave, onRemove, userId, onOpen }: { item: ReadingItem; onSave: (v: { status: Status; collection: string; tags: string[] }) => void; onRemove: () => void; userId: string; onOpen: () => void }) {
  const [status, setStatus] = useState<Status>(item.status);
  const [collection, setCollection] = useState(item.collection);
  const [tags, setTags] = useState(item.tags.join(", "));
  const [wisdomOpen, setWisdomOpen] = useState(false);
  const [idea, setIdea] = useState("");
  const [teachings, setTeachings] = useState("");
  const [questions, setQuestions] = useState("");
  const [response, setResponse] = useState("");
  const queryClient = useQueryClient();
  const { data: savedWisdom } = useQuery({
    queryKey: ["wisdom-entry", userId, item.book?.id],
    enabled: wisdomOpen && Boolean(item.book),
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("wisdom_entries").select("*").eq("user_id", userId).eq("book_id", item.book!.id).maybeSingle();
      if (error) throw error;
      return data as { central_idea: string; teachings: string; questions: string; personal_response: string } | null;
    },
  });
  useEffect(() => {
    if (savedWisdom) { setIdea(savedWisdom.central_idea); setTeachings(savedWisdom.teachings); setQuestions(savedWisdom.questions); setResponse(savedWisdom.personal_response); }
    else if (wisdomOpen) { setIdea(""); setTeachings(""); setQuestions(""); setResponse(""); }
  }, [savedWisdom, wisdomOpen]);

  const saveWisdom = useMutation({
    mutationFn: async () => {
      if (!item.book) throw new Error("O Livro de Sabedoria está disponível para obras da sua estante.");
      const { error } = await (supabase as any).from("wisdom_entries").upsert({
        user_id: userId, book_id: item.book.id, central_idea: idea.trim(),
        teachings: teachings.trim(), questions: questions.trim(), personal_response: response.trim(),
      }, { onConflict: "user_id,book_id" });
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["wisdom-entry", userId, item.book?.id] }); setWisdomOpen(false); toast.success("Reflexões guardadas."); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível guardar."),
  });

  return (
    <article className="flex min-w-0 gap-3 rounded-xl border border-border/80 bg-card p-3 shadow-sm">
      <div className="w-16 shrink-0 sm:w-[76px]">
        {item.book?.cover_url ? <button type="button" onClick={onOpen} aria-label={`Abrir detalhes de ${item.title}`} className="block w-full rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><BookCover title={item.title} coverUrl={item.book.cover_url} /></button> : <div className="flex aspect-[2/3] items-center justify-center rounded-md border bg-secondary/60"><BookOpen className="size-7 text-muted-foreground/50" /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <button type="button" onClick={onOpen} className="line-clamp-2 text-left font-semibold leading-snug transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{item.title}</button>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{item.authors || "Autor não informado"}</p>
        <select aria-label={`Estado de leitura de ${item.title}`} value={status} onChange={(e) => { const v = e.target.value as Status; setStatus(v); onSave({ status: v, collection, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) }); }} className="mt-2 h-8 w-full rounded-md border border-input bg-background px-2 text-xs">
          {Object.entries(STATUS_LABEL).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="mt-2 space-y-1.5">
          <Input aria-label="Coleção pessoal" placeholder="Coleção (ex.: Formação cristã)" value={collection} onChange={(e) => setCollection(e.target.value)} onBlur={() => onSave({ status, collection, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) })} className="h-8 text-xs" />
          <Input aria-label="Etiquetas" placeholder="Etiquetas, separadas por vírgula" value={tags} onChange={(e) => setTags(e.target.value)} onBlur={() => item.book && onSave({ status, collection, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) })} className="h-8 text-xs" />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={onOpen}>Abrir obra <ChevronRight className="ml-1 size-3" /></Button>
          {item.book && <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => setWisdomOpen(true)}><Feather className="size-3" /> Livro de Sabedoria</Button>}
          {item.wishlist && <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-muted-foreground" onClick={onRemove}>Remover</Button>}
          <span className="ml-auto max-w-full break-words text-[10px] text-muted-foreground sm:text-right">{item.category ?? "Sem área"}</span>
        </div>
      </div>
      <Dialog open={wisdomOpen} onOpenChange={setWisdomOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle className="font-display text-2xl">Livro de Sabedoria</DialogTitle><DialogDescription>Um registro pessoal e inteiramente opcional. Não é necessário preenchê-lo para concluir uma leitura.</DialogDescription></DialogHeader>
          <div className="space-y-3">
            <div className="rounded-md border bg-secondary/40 p-3"><p className="text-xs font-semibold">{item.title}</p><p className="text-[11px] text-muted-foreground">{item.authors}</p></div>
            <div className="space-y-1.5"><Label>Ideia central da obra</Label><Textarea value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Qual é a principal ideia que o autor procura transmitir?" /></div>
            <div className="space-y-1.5"><Label>Três ensinamentos que desejo conservar</Label><Textarea value={teachings} onChange={(e) => setTeachings(e.target.value)} placeholder="Registre os pontos que merecem permanecer na memória." /></div>
            <div className="space-y-1.5"><Label>Dúvidas e questões que permaneceram</Label><Textarea value={questions} onChange={(e) => setQuestions(e.target.value)} placeholder="O que merece investigação posterior?" /></div>
            <div className="space-y-1.5"><Label>Minha resposta à leitura</Label><Textarea value={response} onChange={(e) => setResponse(e.target.value)} placeholder="O que compreendi, em que concordo ou discordo, e por quê?" /></div>
          </div>
          <DialogFooter><Button variant="ghost" onClick={() => setWisdomOpen(false)}>Fechar</Button><Button onClick={() => saveWisdom.mutate()} disabled={saveWisdom.isPending}>Guardar reflexão</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}
