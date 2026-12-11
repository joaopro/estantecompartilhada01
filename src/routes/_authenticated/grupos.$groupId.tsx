import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Copy, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { LoanRequestDialog } from "@/components/loan-request-dialog";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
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
          <ul className="mt-2 flex flex-wrap gap-2">
            {members.map((m) => (
              <li key={m.userId} className="rounded-full bg-secondary px-3 py-1 text-sm">
                {m.name}
                {m.userId === user.id && <span className="text-muted-foreground"> (você)</span>}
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
          <select aria-label="Filtrar por categoria" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
            <option value="all">Todas as categorias</option>
            {["Fantasia", "Ficção científica", "Romance", "História", "Filosofia", "Religião", "Biografia", "Literatura clássica", "Suspense", "Outros"].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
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
              <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                de {nameOf(book.owner_id)}
              </p>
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
