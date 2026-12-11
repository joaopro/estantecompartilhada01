import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Copy, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { UserRound } from "lucide-react";
import { LoanRequestDialog } from "@/components/loan-request-dialog";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { groupQuery, loansQuery, type Book } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/grupos/$groupId")({
  head: () => pageHead("Grupo — Estante", "As estantes de quem participa deste grupo."),
  loader: async ({ context, params }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(groupQuery(params.groupId)),
      context.queryClient.ensureQueryData(loansQuery()),
    ]);
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: GroupPage,
});

function GroupPage() {
  const { groupId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const { data } = useSuspenseQuery(groupQuery(groupId));
  const { data: loans } = useSuspenseQuery(loansQuery());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [requesting, setRequesting] = useState<Book | null>(null);
  const [bookSearch, setBookSearch] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");

  const { group, members, books } = data;
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.name ?? "Alguém do grupo";
  const pendingBookIds = new Set(
    loans.filter((l) => l.borrower_id === user.id && l.status === "pending").map((l) => l.book_id),
  );
  const othersBooks = books.filter((b) => b.owner_id !== user.id);
  const categoriesInGroup = [...new Set(othersBooks.map((book) => book.category).filter((category): category is string => Boolean(category?.trim())))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filteredBooks = othersBooks.filter((book) => {
    const term = bookSearch.trim().toLocaleLowerCase("pt-BR");
    const matchesSearch =
      !term ||
      book.title.toLocaleLowerCase("pt-BR").includes(term) ||
      book.authors.toLocaleLowerCase("pt-BR").includes(term) ||
      nameOf(book.owner_id).toLocaleLowerCase("pt-BR").includes(term);
    const matchesAvailability = !availableOnly || (book.lendable && !book.is_lent);
    const matchesCategory = categoryFilter === "all" || book.category === categoryFilter;
    return matchesSearch && matchesAvailability && matchesCategory;
  });

  const leave = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("group_members")
        .delete()
        .eq("group_id", groupId)
        .eq("user_id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["groups"] });
      queryClient.removeQueries({ queryKey: ["group", groupId] });
      await navigate({ to: "/grupos" });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(group.invite_code);
      toast.success("Código copiado.");
    } catch {
      toast.error("Não consegui copiar. Anote o código à mão.");
    }
  }

  async function shareInvite() {
    const inviteUrl = new URL("/grupos", window.location.origin);
    inviteUrl.searchParams.set("convite", group.invite_code);
    const shareData = {
      title: `Convite para ${group.name}`,
      text: `Entre no grupo "${group.name}" da Estante Compartilhada.`,
      url: inviteUrl.toString(),
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(inviteUrl.toString());
        toast.success("Link de convite copiado.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error("Não consegui compartilhar o convite.");
    }
  }

  return (
    <div>
      <Link
        to="/grupos"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Grupos
      </Link>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <h1 className="min-w-0 text-3xl font-semibold break-words sm:text-4xl">{group.name}</h1>
        <Button variant="ghost" size="sm" disabled={leave.isPending} onClick={() => leave.mutate()}>
          Sair do grupo
        </Button>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">Código de convite</p>
          <div className="mt-1 flex items-center gap-2">
            <span className="font-mono text-2xl font-semibold tracking-widest">
              {group.invite_code}
            </span>
            <Button variant="ghost" size="icon" aria-label="Copiar código de convite" onClick={() => void copyCode()}>
              <Copy />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void shareInvite()}>
              <Share2 /> Compartilhar link
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Passe este código para quem você quer no grupo.
          </p>
        </div>
        <div className="rounded-xl border bg-card p-5">
          <p className="text-sm text-muted-foreground">
            {members.length} {members.length === 1 ? "pessoa" : "pessoas"}
          </p>
          <ul className="mt-3 flex flex-wrap items-center gap-3">
            {members.map((m) => (
              <li key={m.userId} className="flex flex-col items-center gap-1.5" title={`${m.name}${m.userId === user.id ? " (você)" : ""}`}>
                <Avatar className={`size-12 border-2 shadow-sm ${m.userId === user.id ? "border-primary" : "border-card"}`}>
                  <AvatarImage src={m.avatarUrl ?? undefined} alt={m.name} />
                  <AvatarFallback className="bg-secondary text-secondary-foreground"><UserRound className="size-5" /></AvatarFallback>
                </Avatar>
                <span className="max-w-16 truncate text-[10px] text-muted-foreground">{m.userId === user.id ? "Você" : m.name.split(" ")[0]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <h2 className="mt-10 text-2xl font-semibold">Livros do grupo</h2>
      {othersBooks.length > 0 && (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
          <Input
            value={bookSearch}
            onChange={(e) => setBookSearch(e.target.value)}
            placeholder="Buscar por título, autor ou pessoa..."
            aria-label="Buscar livros do grupo"
            className="sm:max-w-md"
          />
          {categoriesInGroup.length > 0 && (
            <select aria-label="Filtrar por categoria" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
              <option value="all">Todas as categorias</option>
              {categoriesInGroup.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          )}
          <div className="flex items-center gap-2">
            <Switch id="available-only" checked={availableOnly} onCheckedChange={setAvailableOnly} />
            <Label htmlFor="available-only" className="text-sm font-normal">Só disponíveis para empréstimo</Label>
          </div>
        </div>
      )}
      {othersBooks.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Ainda não há livros de outras pessoas aqui. Convide alguém com o código acima.
        </p>
      ) : filteredBooks.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">Nenhum livro corresponde à busca. Tente outro termo ou desative o filtro de disponibilidade.</p>
      ) : (
        <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
          {filteredBooks.map((book) => (
            <li key={book.id} className="flex flex-col">
              <BookCover title={book.title} coverUrl={book.cover_url} />
              <h3 className="mt-3 line-clamp-2 font-sans text-sm leading-snug font-semibold">
                {book.title}
              </h3>
              <p className="line-clamp-1 text-xs text-muted-foreground">
                {book.authors || "Autor não informado"}
              </p>
              <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <Avatar className="size-5 border border-border">
                  <AvatarImage src={members.find((m) => m.userId === book.owner_id)?.avatarUrl ?? undefined} alt="" />
                  <AvatarFallback><UserRound className="size-3" /></AvatarFallback>
                </Avatar>
                <span className="truncate">{nameOf(book.owner_id)}</span>
              </div>
              <div className="mt-2">
                {!book.lendable ? (
                  <Badge variant="outline">Não empresta</Badge>
                ) : book.is_lent ? (
                  <Badge className="bg-ember text-ember-foreground">Emprestado</Badge>
                ) : pendingBookIds.has(book.id) ? (
                  <Badge variant="secondary">Pedido enviado</Badge>
                ) : (
                  <Button size="sm" className="w-full" onClick={() => setRequesting(book)}>
                    Pedir emprestado
                  </Button>
                )}
              </div>
              <ReviewPanel book={book} groupId={groupId} userId={user.id} />
            </li>
          ))}
        </ul>
      )}

      {requesting && (
        <LoanRequestDialog
          book={requesting}
          ownerName={nameOf(requesting.owner_id)}
          userId={user.id}
          onClose={() => setRequesting(null)}
        />
      )}
    </div>
  );
}


function ReviewPanel({ book, groupId, userId }: { book: Book; groupId: string; userId: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState("5");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const reviewsQuery = useQuery({
    queryKey: ["book-reviews", groupId, book.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("book_reviews")
        .select("id, reviewer_id, rating, title, body, created_at")
        .eq("group_id", groupId)
        .eq("book_id", book.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const ownReview = reviewsQuery.data?.find((review) => review.reviewer_id === userId);

  const saveReview = useMutation({
    mutationFn: async () => {
      const cleanTitle = title.trim();
      const cleanBody = body.trim();
      if (!cleanTitle || !cleanBody) throw new Error("Preencha o título e o comentário.");
      const values = {
        rating: Number(rating),
        title: cleanTitle,
        body: cleanBody,
      };
      const result = ownReview
        ? await supabase.from("book_reviews").update(values).eq("id", ownReview.id)
        : await supabase.from("book_reviews").insert({
            ...values,
            book_id: book.id,
            group_id: groupId,
            reviewer_id: userId,
          });
      if (result.error) throw result.error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["book-reviews", groupId, book.id] });
      setOpen(false);
      toast.success("Resenha salva.");
    },
    onError: (error) => toast.error(friendlyError(error)),
  });

  const deleteReview = useMutation({
    mutationFn: async () => {
      if (!ownReview) return;
      const { error } = await supabase.from("book_reviews").delete().eq("id", ownReview.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["book-reviews", groupId, book.id] });
      setTitle("");
      setBody("");
      setRating("5");
      toast.success("Resenha removida.");
    },
    onError: (error) => toast.error(friendlyError(error)),
  });

  function startEditing() {
    setTitle(ownReview?.title ?? "");
    setBody(ownReview?.body ?? "");
    setRating(String(ownReview?.rating ?? 5));
    setOpen(true);
  }

  return (
    <div className="mt-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium">Resenhas ({reviewsQuery.data?.length ?? 0})</p>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" variant="outline" onClick={startEditing}>
              {ownReview ? "Editar resenha" : "Avaliar"}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{ownReview ? "Editar sua resenha" : "Avaliar livro"}</DialogTitle>
              <DialogDescription>{book.title}</DialogDescription>
            </DialogHeader>
            <form onSubmit={(event) => { event.preventDefault(); saveReview.mutate(); }} className="space-y-3">
              <div className="space-y-1.5">
                <Label>Nota</Label>
                <div className="flex items-center gap-1" role="radiogroup" aria-label="Nota de uma a cinco estrelas">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button key={value} type="button" role="radio" aria-checked={Number(rating) === value} aria-label={`${value} ${value === 1 ? "estrela" : "estrelas"}`} onClick={() => setRating(String(value))} className={`rounded p-1 text-2xl leading-none transition-colors ${value <= Number(rating) ? "text-amber-500" : "text-muted-foreground/40"} hover:text-amber-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}>
                      ★
                    </button>
                  ))}
                  <span className="ml-2 text-sm text-muted-foreground">{rating}/5</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`review-title-${book.id}`}>Título</Label>
                <Input id={`review-title-${book.id}`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`review-body-${book.id}`}>Sua resenha</Label>
                <Textarea id={`review-body-${book.id}`} value={body} onChange={(event) => setBody(event.target.value)} maxLength={3000} rows={5} required />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={saveReview.isPending}>Salvar resenha</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {reviewsQuery.isLoading ? (
        <p className="mt-2 text-xs text-muted-foreground">Carregando resenhas…</p>
      ) : reviewsQuery.error ? (
        <p className="mt-2 text-xs text-destructive">Não foi possível carregar as resenhas.</p>
      ) : reviewsQuery.data?.length ? (
        <>
          <div className="mt-2 flex items-center gap-2 text-sm">
            <span className="font-medium text-amber-500">
              {"★".repeat(Math.round(reviewsQuery.data.reduce((sum, review) => sum + review.rating, 0) / reviewsQuery.data.length))}
              {"☆".repeat(5 - Math.round(reviewsQuery.data.reduce((sum, review) => sum + review.rating, 0) / reviewsQuery.data.length))}
            </span>
            <span className="text-xs text-muted-foreground">
              {(reviewsQuery.data.reduce((sum, review) => sum + review.rating, 0) / reviewsQuery.data.length).toFixed(1)} de 5 · {reviewsQuery.data.length} {reviewsQuery.data.length === 1 ? "avaliação" : "avaliações"}
            </span>
          </div>
          <ul className="mt-2 space-y-3">
          {reviewsQuery.data.map((review) => (
            <li key={review.id} className="border-t pt-2">
              <p className="text-xs font-medium">{ "★".repeat(review.rating) }{"☆".repeat(5 - review.rating)} · {review.title}</p>
              <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{review.body}</p>
              {review.reviewer_id === userId && (
                <Button variant="ghost" size="sm" className="mt-1 h-7 px-2 text-xs" onClick={() => deleteReview.mutate()} disabled={deleteReview.isPending}>
                  Excluir minha resenha
                </Button>
              )}
            </li>
          ))}
          </ul>
        </>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">Ainda não há resenhas. Seja o primeiro a avaliar.</p>
      )}
    </div>
  );
}
