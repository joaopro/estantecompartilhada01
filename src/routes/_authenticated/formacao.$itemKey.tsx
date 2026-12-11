/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase does not yet include generated types for reader_library and wisdom_entries. */
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, Bookmark, Feather, Save } from "lucide-react";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/formacao/$itemKey")({
  head: () => pageHead("Obra — Histórico de leitura | Estante", "Detalhes e acompanhamento pessoal de uma obra."),
  component: ReadingDetailPage,
});

type ReadingStatus = "not_started" | "wishlist" | "reading" | "completed" | "paused";
type ReadingEntry = {
  id: string;
  book_id: string | null;
  title: string;
  authors: string;
  cover_url: string | null;
  category: string | null;
  status: ReadingStatus;
  personal_collection: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
};
type BookRecord = {
  id: string; title: string; authors: string; cover_url: string | null; category: string | null;
  isbn: string; publisher: string; published_year: string; reading_duration: string | null;
  lendable: boolean; is_lent: boolean;
};

const STATUS_OPTIONS: { value: ReadingStatus; label: string }[] = [
  { value: "not_started", label: "Ainda não comecei" },
  { value: "wishlist", label: "Quero ler" },
  { value: "reading", label: "Em leitura" },
  { value: "completed", label: "Concluído" },
  { value: "paused", label: "Em pausa" },
];

function ReadingDetailPage() {
  const { itemKey } = Route.useParams();
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ReadingStatus>("not_started");
  const [collection, setCollection] = useState("");
  const [tags, setTags] = useState("");
  const [centralIdea, setCentralIdea] = useState("");
  const [teachings, setTeachings] = useState("");
  const [questions, setQuestions] = useState("");
  const [personalResponse, setPersonalResponse] = useState("");

  const detailQuery = useQuery({
    queryKey: ["reading-detail", user.id, itemKey],
    queryFn: async () => {
      if (itemKey.startsWith("book_")) {
        const bookId = itemKey.slice(5);
        const [bookRes, entryRes] = await Promise.all([
          supabase.from("books").select("*").eq("id", bookId).eq("owner_id", user.id).maybeSingle(),
          (supabase as any).from("reader_library").select("*").eq("user_id", user.id).eq("book_id", bookId).maybeSingle(),
        ]);
        if (bookRes.error) throw bookRes.error;
        if (entryRes.error) throw entryRes.error;
        if (!bookRes.data) return null;
        return { book: bookRes.data as BookRecord, entry: entryRes.data as ReadingEntry | null };
      }
      if (itemKey.startsWith("entry_")) {
        const entryId = itemKey.slice(6);
        const { data: entry, error } = await (supabase as any).from("reader_library").select("*").eq("id", entryId).eq("user_id", user.id).maybeSingle();
        if (error) throw error;
        if (!entry) return null;
        let book: BookRecord | null = null;
        if (entry.book_id) {
          const { data, error: bookError } = await supabase.from("books").select("*").eq("id", entry.book_id).eq("owner_id", user.id).maybeSingle();
          if (bookError) throw bookError;
          book = data as BookRecord | null;
        }
        return { book, entry: entry as ReadingEntry };
      }
      return null;
    },
  });

  const entry = detailQuery.data?.entry ?? null;
  const book = detailQuery.data?.book ?? null;
  const title = book?.title ?? entry?.title ?? "";
  const authors = book?.authors ?? entry?.authors ?? "";

  useEffect(() => {
    setStatus(entry?.status ?? "not_started");
    setCollection(entry?.personal_collection ?? "");
    setTags((entry?.tags ?? []).join(", "));
  }, [entry?.id, entry?.status, entry?.personal_collection, entry?.tags]);

  const saveReading = useMutation({
    mutationFn: async () => {
      if (!title) throw new Error("Esta obra não está disponível.");
      const cleanTags = tags.split(",").map((tag) => tag.trim()).filter(Boolean);
      const payload = {
        user_id: user.id,
        book_id: book?.id ?? entry?.book_id ?? null,
        title,
        authors,
        cover_url: book?.cover_url ?? entry?.cover_url ?? null,
        category: book?.category ?? entry?.category ?? null,
        status,
        personal_collection: collection.trim() || null,
        tags: cleanTags,
      };
      if (entry) {
        const { error } = await (supabase as any).from("reader_library").update({
          status: payload.status, personal_collection: payload.personal_collection, tags: payload.tags,
        }).eq("id", entry.id).eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await (supabase as any).from("reader_library").upsert(payload, { onConflict: "user_id,book_id" });
        if (error) throw error;
      }
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["reader-detail", user.id, itemKey] }),
        queryClient.invalidateQueries({ queryKey: ["reader-library", user.id] }),
      ]);
      toast.success("Histórico atualizado.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  const wisdomQuery = useQuery({
    queryKey: ["wisdom-entry", user.id, book?.id],
    enabled: Boolean(book?.id),
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("wisdom_entries").select("*").eq("user_id", user.id).eq("book_id", book!.id).maybeSingle();
      if (error) throw error;
      return data as { central_idea: string; teachings: string; questions: string; personal_response: string } | null;
    },
  });

  useEffect(() => {
    setCentralIdea(wisdomQuery.data?.central_idea ?? "");
    setTeachings(wisdomQuery.data?.teachings ?? "");
    setQuestions(wisdomQuery.data?.questions ?? "");
    setPersonalResponse(wisdomQuery.data?.personal_response ?? "");
  }, [wisdomQuery.data]);

  const saveWisdom = useMutation({
    mutationFn: async () => {
      if (!book) throw new Error("As reflexões estão disponíveis para livros da sua estante.");
      const { error } = await (supabase as any).from("wisdom_entries").upsert({
        user_id: user.id, book_id: book.id, central_idea: centralIdea.trim(),
        teachings: teachings.trim(), questions: questions.trim(), personal_response: personalResponse.trim(),
      }, { onConflict: "user_id,book_id" });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["wisdom-entry", user.id, book?.id] });
      toast.success("Reflexões guardadas.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível guardar as reflexões."),
  });

  if (detailQuery.isLoading) return <div className="rounded-xl border bg-card p-10 text-center text-sm text-muted-foreground">Abrindo a obra…</div>;
  if (detailQuery.isError || !detailQuery.data) return (
    <div className="mx-auto max-w-xl rounded-2xl border border-dashed bg-card p-8 text-center">
      <BookOpen className="mx-auto size-8 text-muted-foreground" />
      <h1 className="mt-3 font-display text-2xl">Obra não encontrada</h1>
      <p className="mt-2 text-sm text-muted-foreground">Ela pode ter sido removida da sua estante ou da lista de leitura.</p>
      <Button asChild className="mt-5"><Link to="/formacao"><ArrowLeft className="mr-2 size-4" /> Voltar ao histórico</Link></Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Button asChild variant="ghost" className="-ml-2"><Link to="/formacao"><ArrowLeft className="mr-2 size-4" /> Histórico de leitura</Link></Button>
      <section className="grid gap-6 rounded-2xl border bg-card p-4 sm:grid-cols-[190px_minmax(0,1fr)] sm:p-7">
        <div className="mx-auto w-36 sm:mx-0 sm:w-full">
          <BookCover title={title} coverUrl={book?.cover_url ?? entry?.cover_url ?? null} className="rounded-md" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Detalhes da obra</p>
          <h1 className="mt-2 break-words font-display text-3xl font-semibold sm:text-4xl">{title}</h1>
          <p className="mt-2 text-base text-muted-foreground">{authors || "Autor não informado"}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(book?.category ?? entry?.category) && <Badge variant="secondary">{book?.category ?? entry?.category}</Badge>}
            {book?.published_year && <Badge variant="outline">{book.published_year}</Badge>}
            {book?.is_lent && <Badge variant="secondary">Emprestado</Badge>}
          </div>
          <dl className="mt-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            {book?.publisher && <div><dt className="text-xs text-muted-foreground">Editora</dt><dd className="mt-0.5 font-medium">{book.publisher}</dd></div>}
            {book?.isbn && <div><dt className="text-xs text-muted-foreground">ISBN</dt><dd className="mt-0.5 font-medium">{book.isbn}</dd></div>}
            {book?.reading_duration && <div><dt className="text-xs text-muted-foreground">Tempo de leitura</dt><dd className="mt-0.5 font-medium">{book.reading_duration}</dd></div>}
            {book && <div><dt className="text-xs text-muted-foreground">Disponibilidade</dt><dd className="mt-0.5 font-medium">{book.lendable ? "Disponível para empréstimo" : "Não emprestável"}</dd></div>}
          </dl>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-4 sm:p-6">
        <div className="flex items-center gap-2"><Bookmark className="size-5 text-primary" /><h2 className="font-display text-xl">Meu acompanhamento</h2></div>
        <p className="mt-1 text-sm text-muted-foreground">Seu histórico é pessoal e não altera empréstimos ou a disponibilidade do livro.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="reading-status">Estado da leitura</Label><select id="reading-status" value={status} onChange={(event) => setStatus(event.target.value as ReadingStatus)} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
          <div className="space-y-1.5"><Label htmlFor="reading-collection">Coleção pessoal</Label><Input id="reading-collection" value={collection} onChange={(event) => setCollection(event.target.value)} placeholder="Ex.: História medieval" /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="reading-tags">Etiquetas</Label><Input id="reading-tags" value={tags} onChange={(event) => setTags(event.target.value)} placeholder="Separe por vírgulas: ética, história, filosofia" /></div>
        </div>
        <div className="mt-4 flex justify-end"><Button onClick={() => saveReading.mutate()} disabled={saveReading.isPending}><Save className="mr-2 size-4" /> Salvar acompanhamento</Button></div>
      </section>

      {book && <section className="rounded-2xl border bg-card p-4 sm:p-6">
        <div className="flex items-center gap-2"><Feather className="size-5 text-primary" /><h2 className="font-display text-xl">Livro de Sabedoria</h2></div>
        <p className="mt-1 text-sm text-muted-foreground">Um espaço opcional para conservar o que a leitura lhe ensinou.</p>
        <div className="mt-4 space-y-3">
          <div className="space-y-1.5"><Label>Ideia central da obra</Label><Textarea value={centralIdea} onChange={(event) => setCentralIdea(event.target.value)} placeholder="Qual é a principal ideia que o autor procura transmitir?" /></div>
          <div className="space-y-1.5"><Label>Ensinamentos que desejo conservar</Label><Textarea value={teachings} onChange={(event) => setTeachings(event.target.value)} placeholder="Registre os pontos que merecem permanecer na memória." /></div>
          <div className="space-y-1.5"><Label>Dúvidas e questões que permaneceram</Label><Textarea value={questions} onChange={(event) => setQuestions(event.target.value)} placeholder="O que merece investigação posterior?" /></div>
          <div className="space-y-1.5"><Label>Minha resposta à leitura</Label><Textarea value={personalResponse} onChange={(event) => setPersonalResponse(event.target.value)} placeholder="O que compreendi e em que concordo ou discordo?" /></div>
        </div>
        <div className="mt-4 flex justify-end"><Button variant="outline" onClick={() => saveWisdom.mutate()} disabled={saveWisdom.isPending}>Guardar reflexões</Button></div>
      </section>}
    </div>
  );
}
