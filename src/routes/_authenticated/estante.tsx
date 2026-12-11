import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";

import { AddBookDialog } from "@/components/add-book-dialog";
import { BookCover } from "@/components/book-cover";
import { RouteError, RouteNotFound } from "@/components/route-states";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { myBooksQuery, type Book } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/estante")({
  head: () => pageHead("Minha estante — Estante", "Todos os livros que você tem, catalogados."),
  loader: ({ context }) => context.queryClient.ensureQueryData(myBooksQuery(context.user.id)),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ShelfPage,
});

function ShelfPage() {
  const { user } = Route.useRouteContext();
  const { data: books } = useSuspenseQuery(myBooksQuery(user.id));
  const lendableCount = books.filter((b) => b.lendable).length;
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [availability, setAvailability] = useState("all");
  const categories = useMemo(() => [...new Set(books.map((book) => book.category).filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b, "pt-BR")), [books]);
  const filteredBooks = useMemo(() => books.filter((book) => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    const matchesSearch = !term || `${book.title} ${book.authors} ${book.isbn}`.toLocaleLowerCase("pt-BR").includes(term);
    const matchesCategory = category === "all" || book.category === category;
    const matchesAvailability = availability === "all" || (availability === "lendable" && book.lendable) || (availability === "not_lendable" && !book.lendable) || (availability === "lent" && book.is_lent);
    return matchesSearch && matchesCategory && matchesAvailability;
  }), [books, search, category, availability]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold sm:text-4xl">Minha estante</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {books.length === 0
              ? "Nenhum livro ainda."
              : `${books.length} ${books.length === 1 ? "livro" : "livros"} · ${lendableCount} para emprestar`}
          </p>
        </div>
        <AddBookDialog userId={user.id} />
      </div>

      {books.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed bg-card p-10 text-center">
          <h2 className="text-xl font-semibold">Comece pelo livro mais perto de você</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
            Toque em “Adicionar livro” e leia o código de barras da contracapa. O resto a Estante
            preenche.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_190px_190px]">
            <div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por título, autor ou ISBN…" className="pl-9" aria-label="Buscar livros na estante" /></div>
            <select aria-label="Filtrar por categoria" value={category} onChange={(event) => setCategory(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todas as categorias</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select>
            <select aria-label="Filtrar por disponibilidade" value={availability} onChange={(event) => setAvailability(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Qualquer disponibilidade</option><option value="lendable">Posso emprestar</option><option value="not_lendable">Não empresto</option><option value="lent">Já emprestados</option></select>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">{filteredBooks.length} de {books.length} livros</p>
          {filteredBooks.length ? <ul className="mt-5 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">{filteredBooks.map((book) => <ShelfBook key={book.id} book={book} />)}</ul> : <p className="mt-8 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nenhum livro corresponde a esses filtros. Tente outra busca.</p>}
        </>
      )}
    </div>
  );
}

function ShelfBook({ book }: { book: Book }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(book.title);
  const [authors, setAuthors] = useState(book.authors);
  const [publisher, setPublisher] = useState(book.publisher);
  const [year, setYear] = useState(book.published_year);
  const [isbn, setIsbn] = useState(book.isbn);
  const [category, setCategory] = useState(book.category ?? "");

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["books"] });
    await queryClient.invalidateQueries({ queryKey: ["group"] });
  };

  const setLendable = useMutation({
    mutationFn: async (lendable: boolean) => {
      const { error } = await supabase.from("books").update({ lendable }).eq("id", book.id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(friendlyError(e)),
  });

  const update = useMutation({
    mutationFn: async () => {
      const cleanTitle = title.trim();
      if (!cleanTitle) throw new Error("Informe o título do livro.");
      const { error } = await supabase.from("books").update({
        title: cleanTitle,
        authors: authors.trim(),
        publisher: publisher.trim(),
        published_year: year.trim(),
        isbn: isbn.trim(),
        category: category || null,
      }).eq("id", book.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      setEditing(false);
      toast.success("Informações do livro atualizadas.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("books").delete().eq("id", book.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["loans"] });
      toast.success("Livro removido da estante.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function handleEdit(e: FormEvent) {
    e.preventDefault();
    update.mutate();
  }

  const switchId = `lend-${book.id}`;

  return (
    <li className="flex flex-col">
      <div className="relative">
        <BookCover title={book.title} coverUrl={book.cover_url} />
        {book.is_lent && (
          <Badge className="absolute top-2 left-2 bg-ember text-ember-foreground">Emprestado</Badge>
        )}
      </div>
      <h2 className="mt-3 line-clamp-2 font-sans text-sm leading-snug font-semibold">
        {book.title}
      </h2>
      <p className="line-clamp-1 text-xs text-muted-foreground">{book.authors || "Autor não informado"}</p>
      {book.category && <Badge variant="secondary" className="mt-1 w-fit">{book.category}</Badge>}
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Switch
            id={switchId}
            checked={book.lendable}
            disabled={setLendable.isPending}
            onCheckedChange={(v) => setLendable.mutate(v)}
          />
          <Label htmlFor={switchId} className="truncate text-xs font-normal text-muted-foreground">
            {book.lendable ? "Empresto" : "Não empresto"}
          </Label>
        </div>
        <div className="flex shrink-0 items-center">
          <Dialog open={editing} onOpenChange={(open) => {
            setEditing(open);
            if (open) {
              setTitle(book.title);
              setAuthors(book.authors);
              setPublisher(book.publisher);
              setYear(book.published_year);
              setIsbn(book.isbn);
              setCategory(book.category ?? "");
            }
          }}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8" aria-label={`Editar ${book.title}`}>
                <Pencil />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Editar livro</DialogTitle>
                <DialogDescription>Atualize os dados bibliográficos da sua edição.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleEdit} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`title-${book.id}`}>Título</Label>
                  <Input id={`title-${book.id}`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`authors-${book.id}`}>Autores</Label>
                  <Input id={`authors-${book.id}`} value={authors} onChange={(e) => setAuthors(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`publisher-${book.id}`}>Editora</Label>
                  <Input id={`publisher-${book.id}`} value={publisher} onChange={(e) => setPublisher(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`category-${book.id}`}>Categoria</Label>
                  <select id={`category-${book.id}`} value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                    <option value="">Sem categoria</option>
                    {["Fantasia", "Ficção científica", "Romance", "História", "Filosofia", "Religião", "Biografia", "Literatura clássica", "Suspense", "Poesia", "Autoajuda", "Infantil", "Didático", "Outros"].map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor={`year-${book.id}`}>Ano</Label>
                    <Input id={`year-${book.id}`} value={year} onChange={(e) => setYear(e.target.value)} maxLength={4} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={`isbn-${book.id}`}>ISBN</Label>
                    <Input id={`isbn-${book.id}`} value={isbn} onChange={(e) => setIsbn(e.target.value)} maxLength={20} />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancelar</Button>
                  <Button type="submit" disabled={update.isPending}>Salvar alterações</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8" aria-label={`Remover ${book.title}`}>
                <Trash2 />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remover “{book.title}”?</AlertDialogTitle>
                <AlertDialogDescription>
                  O livro sai da sua estante e o histórico de empréstimos dele é apagado.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Manter</AlertDialogCancel>
                <AlertDialogAction onClick={() => remove.mutate()}>Remover</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </li>
  );
}
