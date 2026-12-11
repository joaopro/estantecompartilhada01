import { useEffect, useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { BookOpen, Bookmark, Check, ChevronRight, Feather, LibraryBig, Plus, Search, Sparkles } from "lucide-react";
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
  head: () => pageHead("Biblioteca de formação — Estante", "Organize suas leituras e construa um percurso intelectual."),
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
  const { data: books } = useSuspenseQuery(myBooksQuery(user.id));
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ["reader-library", user.id],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("reader_library").select("*").eq("user_id", user.id).order("updated_at", { ascending: false });
      if (error) throw error;
      return data as Entry[];
    },
  });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedPath, setSelectedPath] = useState<(typeof PATHS)[number] | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newAuthors, setNewAuthors] = useState("");

  const entryByBook = useMemo(() => new Map(entries.filter((e) => e.book_id).map((e) => [e.book_id!, e])), [entries]);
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
      <section className="formation-hero relative overflow-hidden rounded-2xl border border-[#9b8150]/35 px-6 py-8 sm:px-9 sm:py-10">
        <div className="relative z-10 max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#d5bd83]">Biblioteca de formação</p>
          <h1 className="mt-3 max-w-2xl font-display text-3xl leading-tight text-[#f6edda] sm:text-4xl">Não basta reunir livros. É preciso cultivar o entendimento.</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#e3d8c3]/85">Um lugar para ordenar suas leituras, percorrer as grandes áreas do conhecimento e conservar aquilo que merece ser lembrado.</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <span className="formation-stat"><BookOpen className="size-3.5" /> {books.length} na estante</span>
            <span className="formation-stat"><Feather className="size-3.5" /> {counts.reading} em leitura</span>
            <span className="formation-stat"><Check className="size-3.5" /> {counts.completed} concluídos</span>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-8 -bottom-20 hidden opacity-15 sm:block"><LibraryBig className="size-80 text-[#e4c98b]" strokeWidth={0.6} /></div>
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-3">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">Percursos de leitura</p><h2 className="mt-1 text-2xl">Biblioteca de formação</h2></div>
          <span className="hidden text-xs text-muted-foreground sm:block">Escolha uma área para encontrar obras do seu acervo.</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PATHS.map((path, index) => (
            <button key={path.title} type="button" onClick={() => setSelectedPath(path)}
              className={`group rounded-xl border bg-card p-4 text-left transition-all hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-book ${categoryFilter === path.category ? "border-primary ring-1 ring-primary/25" : "border-border/80"}`}>
              <div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-[0.18em] text-ember">{String(index + 1).padStart(2, "0")} · {path.eyebrow}</span><ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" /></div>
              <h3 className="mt-3 text-lg font-semibold">{path.title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">{path.description}</p>
              <p className="mt-3 border-t border-border/70 pt-2.5 text-[11px] leading-4 text-muted-foreground/90"><span className="font-semibold text-foreground/80">Critério de leitura:</span> {path.note}</p>
            </button>
          ))}
        </div>
      </section>

      <section id="meu-percurso" className="scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">Organização pessoal</p><h2 className="mt-1 text-2xl">Meu percurso de leitura</h2><p className="mt-1 text-sm text-muted-foreground">Ter um livro não significa tê-lo lido. Acompanhe cada obra pelo seu estado real.</p></div>
          <Button onClick={() => setAddOpen(true)}><Plus className="size-4" /> Adicionar à lista</Button>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {(["reading", "completed", "wishlist"] as const).map((s) => <button key={s} type="button" onClick={() => setStatusFilter(statusFilter === s ? "all" : s)} className={`rounded-lg border p-3 text-left transition-colors ${statusFilter === s ? "border-primary bg-primary/8" : "bg-card"}`}><p className="font-display text-2xl">{counts[s]}</p><p className="text-[11px] text-muted-foreground">{STATUS_LABEL[s]}</p></button>)}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_190px]">
          <div className="relative"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar título, autor, etiqueta ou coleção..." className="pl-9" /></div>
          <select aria-label="Filtrar por estado" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todos os estados</option>{Object.entries(STATUS_LABEL).map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select aria-label="Filtrar por área" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todas as áreas</option>{PATHS.map((p) => <option key={p.category} value={p.category}>{p.title}</option>)}</select>
        </div>

        {isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Abrindo seu caderno de leitura…</p> : visible.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed bg-card/70 px-5 py-10 text-center"><Bookmark className="mx-auto size-7 text-muted-foreground/60" /><h3 className="mt-3 font-display text-xl">Nenhuma obra nesta seleção</h3><p className="mt-1 text-sm text-muted-foreground">Adicione uma obra à lista ou altere os filtros.</p></div>
        ) : (
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((item) => <ReadingCard key={item.entry?.id ?? item.book?.id} item={item} onSave={(values) => item.book ? saveEntry.mutate({ book: item.book, ...values }) : item.entry && updateWishlist.mutate({ id: item.entry.id, ...values })} onRemove={() => item.entry && removeWishlist.mutate(item.entry.id)} userId={user.id} />)}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border/80 bg-card/70 p-5 sm:p-6">
        <div className="flex items-start gap-3"><div className="rounded-lg bg-primary/10 p-2 text-primary"><Sparkles className="size-5" /></div><div><h2 className="font-display text-xl">Uma regra para o estudo</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">Separe sempre a fonte da interpretação: um documento do Magistério não é a mesma coisa que um comentário teológico; uma obra de um santo não é automaticamente um documento oficial; e uma opinião particular deve ser reconhecida como tal. Essa distinção torna a leitura mais honesta e intelectualmente rigorosa.</p></div></div>
      </section>

      <Dialog open={Boolean(selectedPath)} onOpenChange={(open) => { if (!open) setSelectedPath(null); }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{selectedPath?.title}</DialogTitle>
            <DialogDescription>{selectedPath?.description}</DialogDescription>
          </DialogHeader>
          {selectedPath && <div className="space-y-4">
            <p className="rounded-lg border bg-secondary/35 p-3 text-sm leading-relaxed"><strong>Critério de leitura:</strong> {selectedPath.note}</p>
            {(() => {
              const areaItems = visible.filter((item) => item.category === selectedPath.category);
              return areaItems.length ? <div className="grid gap-3 sm:grid-cols-2">
                {areaItems.map((item) => <ReadingCard key={item.entry?.id ?? item.book?.id} item={item} onSave={(values) => item.book ? saveEntry.mutate({ book: item.book, ...values }) : item.entry && updateWishlist.mutate({ id: item.entry.id, ...values })} onRemove={() => item.entry && removeWishlist.mutate(item.entry.id)} userId={user.id} />)}
              </div> : <div className="rounded-xl border border-dashed p-8 text-center"><BookOpen className="mx-auto size-7 text-muted-foreground/60" /><p className="mt-2 font-medium">Ainda não há obras nesta área.</p><p className="mt-1 text-sm text-muted-foreground">Adicione um livro à sua estante ou à lista de leitura e classifique-o nesta área.</p></div>;
            })()}
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setSelectedPath(null)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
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

function ReadingCard({ item, onSave, onRemove, userId }: { item: ReadingItem; onSave: (v: { status: Status; collection: string; tags: string[] }) => void; onRemove: () => void; userId: string }) {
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
    <article className="flex gap-3 rounded-xl border border-border/80 bg-card p-3 shadow-sm">
      <div className="w-[76px] shrink-0">
        {item.book?.cover_url ? <BookCover title={item.title} coverUrl={item.book.cover_url} /> : <div className="flex aspect-[2/3] items-center justify-center rounded-md border bg-secondary/60"><BookOpen className="size-7 text-muted-foreground/50" /></div>}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 font-semibold leading-snug">{item.title}</h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{item.authors || "Autor não informado"}</p>
        <select aria-label={`Estado de leitura de ${item.title}`} value={status} onChange={(e) => { const v = e.target.value as Status; setStatus(v); onSave({ status: v, collection, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) }); }} className="mt-2 h-8 w-full rounded-md border border-input bg-background px-2 text-xs">
          {Object.entries(STATUS_LABEL).map(([v,l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <div className="mt-2 space-y-1.5">
          <Input aria-label="Coleção pessoal" placeholder="Coleção (ex.: Formação cristã)" value={collection} onChange={(e) => setCollection(e.target.value)} onBlur={() => onSave({ status, collection, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) })} className="h-8 text-xs" />
          <Input aria-label="Etiquetas" placeholder="Etiquetas, separadas por vírgula" value={tags} onChange={(e) => setTags(e.target.value)} onBlur={() => item.book && onSave({ status, collection, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) })} className="h-8 text-xs" />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {item.book && <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => setWisdomOpen(true)}><Feather className="size-3" /> Livro de Sabedoria</Button>}
          {item.wishlist && <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-[11px] text-muted-foreground" onClick={onRemove}>Remover</Button>}
          <span className="ml-auto text-[10px] text-muted-foreground">{item.category ?? "Sem área"}</span>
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
