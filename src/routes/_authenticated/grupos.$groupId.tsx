import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Copy, Share2, Camera, Crown, ShieldCheck, BookOpen, Users, Info, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
  const [activeTab, setActiveTab] = useState("biblioteca");
  const avatarInput = useRef<HTMLInputElement>(null);

  const { group, members, books } = data;
  const isCreator = group.created_by === user.id;
  const currentMember = members.find((member) => member.userId === user.id);
  const canManage = isCreator || currentMember?.role === "moderator";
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
      const { error } = await supabase.from("group_members").delete().eq("group_id", groupId).eq("user_id", user.id);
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
    try {
      if (navigator.share) await navigator.share({ title: "Convite para " + group.name, text: 'Entre no grupo "' + group.name + '" da Estante Compartilhada.', url: inviteUrl.toString() });
      else {
        await navigator.clipboard.writeText(inviteUrl.toString());
        toast.success("Link de convite copiado.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast.error("Não consegui compartilhar o convite.");
    }
  }

  async function uploadGroupAvatar(file?: File) {
    if (!file) return;
    if (!canManage) return toast.error("Somente a administração pode alterar a imagem do grupo.");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return toast.error("Use uma imagem JPG, PNG ou WebP.");
    if (file.size > 2 * 1024 * 1024) return toast.error("A imagem deve ter no máximo 2 MB.");
    const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = groupId + "/cover." + extension;
    const { error: uploadError } = await supabase.storage.from("group-avatars").upload(path, file, { upsert: true, contentType: file.type });
    if (uploadError) return toast.error(friendlyError(uploadError));
    const { data: publicData } = supabase.storage.from("group-avatars").getPublicUrl(path);
    const { error } = await supabase.rpc("set_group_avatar", { p_group_id: groupId, p_avatar_url: publicData.publicUrl + "?v=" + Date.now() });
    if (error) return toast.error(friendlyError(error));
    await queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    await queryClient.invalidateQueries({ queryKey: ["groups"] });
    toast.success("Imagem do grupo atualizada.");
  }

  async function changeRole(memberId: string, role: string) {
    const { error } = await supabase.rpc("set_group_member_role", { p_group_id: groupId, p_user_id: memberId, p_role: role });
    if (error) return toast.error(friendlyError(error));
    await queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    toast.success(role === "moderator" ? "Pessoa promovida a moderador." : "Cargo atualizado.");
  }

  async function removeMember(memberId: string) {
    if (!window.confirm("Remover " + nameOf(memberId) + " deste grupo?")) return;
    const { error } = await supabase.rpc("remove_group_member", { p_group_id: groupId, p_user_id: memberId });
    if (error) return toast.error(friendlyError(error));
    await queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    await queryClient.invalidateQueries({ queryKey: ["groups"] });
    toast.success("Participante removido.");
  }

  const tabs = [
    { id: "biblioteca", label: "Biblioteca", icon: BookOpen },
    { id: "membros", label: "Membros", icon: Users },
    { id: "sobre", label: "Sobre", icon: Info },
  ];

  return (
    <div>
      <Link to="/grupos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Grupos
      </Link>

      <section className="relative mt-4 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_14px_34px_-24px_rgba(38,30,20,0.55)]">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-primary/15 via-secondary/60 to-amber-700/10" />
        <div className="relative flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:p-7">
          <div className="relative shrink-0">
            <Avatar className="size-24 rounded-2xl border-4 border-card shadow-md sm:size-28">
              <AvatarImage src={group.avatar_url ?? undefined} alt={"Imagem de " + group.name} />
              <AvatarFallback className="rounded-2xl bg-primary/10 text-primary"><Users className="size-10" /></AvatarFallback>
            </Avatar>
            {canManage && (
              <>
                <input ref={avatarInput} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(event) => { void uploadGroupAvatar(event.target.files?.[0]); event.currentTarget.value = ""; }} />
                <Button type="button" size="icon" variant="secondary" className="absolute -right-2 -bottom-2 size-9 rounded-full border-2 border-card shadow" aria-label="Alterar foto do grupo" onClick={() => avatarInput.current?.click()}>
                  <Camera className="size-4" />
                </Button>
              </>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words font-display text-3xl font-semibold tracking-tight sm:text-4xl">{group.name}</h1>
              {isCreator && <Badge variant="secondary" className="gap-1"><Crown className="size-3" /> Criador</Badge>}
              {!isCreator && currentMember?.role === "moderator" && <Badge variant="secondary" className="gap-1"><ShieldCheck className="size-3" /> Moderador</Badge>}
            </div>
            <p className="mt-2 line-clamp-2 max-w-2xl text-sm text-muted-foreground">{group.description || "Uma comunidade de leitores que compartilha livros, ideias e boas leituras."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>{members.length} {members.length === 1 ? "participante" : "participantes"}</span>
              <span>{books.length} {books.length === 1 ? "livro na estante" : "livros nas estantes"}</span>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="self-start sm:self-end" disabled={leave.isPending} onClick={() => leave.mutate()}>Sair do grupo</Button>
        </div>
      </section>

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-border" role="tablist" aria-label="Seções do grupo">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={"inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors " + (activeTab === tab.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}>
            <tab.icon className="size-4" /> {tab.label}
            {tab.id === "membros" && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px]">{members.length}</span>}
          </button>
        ))}
      </div>

      {activeTab === "biblioteca" && (
        <section className="pt-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="text-2xl font-semibold">Biblioteca compartilhada</h2><p className="mt-1 text-sm text-muted-foreground">Descubra, avalie e peça emprestados os livros dos participantes.</p></div>
            <span className="text-xs text-muted-foreground">{othersBooks.length} livros de outros participantes</span>
          </div>
          {othersBooks.length > 0 && (
            <div className="mb-5 flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center">
              <Input value={bookSearch} onChange={(e) => setBookSearch(e.target.value)} placeholder="Buscar por título, autor ou pessoa..." aria-label="Buscar livros do grupo" className="sm:max-w-md" />
              {categoriesInGroup.length > 0 && <select aria-label="Filtrar por categoria" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="all">Todas as categorias</option>{categoriesInGroup.map((item) => <option key={item} value={item}>{item}</option>)}</select>}
              <div className="flex items-center gap-2"><Switch id="available-only" checked={availableOnly} onCheckedChange={setAvailableOnly} /><Label htmlFor="available-only" className="text-sm font-normal">Só disponíveis para empréstimo</Label></div>
            </div>
          )}
          {othersBooks.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Ainda não há livros de outras pessoas aqui. Convide os participantes para compartilhar suas estantes.</p> : filteredBooks.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">Nenhum livro corresponde à busca. Tente outro termo ou desative o filtro de disponibilidade.</p> : (
            <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
              {filteredBooks.map((book) => (
                <li key={book.id} className="flex flex-col">
                  <BookCover title={book.title} coverUrl={book.cover_url} />
                  <h3 className="mt-3 line-clamp-2 font-sans text-sm leading-snug font-semibold">{book.title}</h3>
                  <p className="line-clamp-1 text-xs text-muted-foreground">{book.authors || "Autor não informado"}</p>
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Avatar className="size-5 border border-border"><AvatarImage src={members.find((m) => m.userId === book.owner_id)?.avatarUrl ?? undefined} alt="" /><AvatarFallback><UserRound className="size-3" /></AvatarFallback></Avatar><span className="truncate">{nameOf(book.owner_id)}</span></div>
                  <div className="mt-2">{!book.lendable ? <Badge variant="outline">Não empresta</Badge> : book.is_lent ? <Badge className="bg-ember text-ember-foreground">Emprestado</Badge> : pendingBookIds.has(book.id) ? <Badge variant="secondary">Pedido enviado</Badge> : <Button size="sm" className="w-full" onClick={() => setRequesting(book)}>Pedir emprestado</Button>}</div>
                  <ReviewPanel book={book} groupId={groupId} userId={user.id} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {activeTab === "membros" && (
        <section className="pt-6">
          <div className="mb-5"><h2 className="text-2xl font-semibold">Quem faz parte</h2><p className="mt-1 text-sm text-muted-foreground">Leitores reunidos em torno de uma mesma biblioteca.</p></div>
          <ul className="divide-y rounded-xl border bg-card">
            {members.map((member) => {
              const creator = member.userId === group.created_by;
              const moderator = member.role === "moderator";
              return (
                <li key={member.userId} className="flex flex-wrap items-center gap-3 p-4">
                  <Avatar className="size-11 border border-border"><AvatarImage src={member.avatarUrl ?? undefined} alt={member.name} /><AvatarFallback className="bg-secondary text-secondary-foreground"><UserRound className="size-5" /></AvatarFallback></Avatar>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{member.name}{member.userId === user.id ? " (você)" : ""}</p><p className="text-xs text-muted-foreground">Desde {new Date(member.joinedAt).toLocaleDateString("pt-BR")}</p></div>
                  <Badge variant={creator ? "default" : "secondary"} className="gap-1">{creator ? <Crown className="size-3" /> : moderator ? <ShieldCheck className="size-3" /> : null}{creator ? "Criador" : moderator ? "Moderador" : "Membro"}</Badge>
                  {isCreator && !creator && <div className="flex items-center gap-1">{moderator ? <Button size="sm" variant="outline" onClick={() => void changeRole(member.userId, "member")}>Retirar moderação</Button> : <Button size="sm" variant="outline" onClick={() => void changeRole(member.userId, "moderator")}>Promover</Button>}</div>}
                  {canManage && !creator && member.userId !== user.id && !moderator && <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => void removeMember(member.userId)}>Remover</Button>}
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">O criador pode nomear moderadores. Moderadores ajudam a manter a comunidade organizada e podem remover membros comuns.</p>
        </section>
      )}

      {activeTab === "sobre" && (
        <section className="grid gap-5 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.7fr)]">
          <div className="rounded-xl border bg-card p-5">
            <h2 className="font-display text-2xl font-semibold">Sobre este grupo</h2>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{group.description || "Este grupo ainda não tem uma descrição."}</p>
            <div className="mt-5 flex flex-wrap gap-4 border-t pt-4 text-sm"><span><strong>{members.length}</strong> participantes</span><span><strong>{books.length}</strong> livros</span><span><strong>{othersBooks.filter((book) => book.lendable && !book.is_lent).length}</strong> disponíveis</span></div>
          </div>
          <div className="rounded-xl border bg-card p-5">
            <h3 className="font-display text-xl font-semibold">Convide leitores</h3>
            <p className="mt-1 text-xs text-muted-foreground">Compartilhe o código ou envie o link para novas pessoas.</p>
            <div className="mt-4 flex items-center justify-between rounded-lg bg-muted/70 p-3"><span className="font-mono text-xl font-semibold tracking-[0.18em]">{group.invite_code}</span><Button variant="ghost" size="icon" aria-label="Copiar código" onClick={() => void copyCode()}><Copy className="size-4" /></Button></div>
            <Button className="mt-3 w-full" onClick={() => void shareInvite()}><Share2 className="mr-2 size-4" /> Compartilhar convite</Button>
          </div>
          <div className="rounded-xl border bg-card p-5 lg:col-span-2">
            <div className="flex items-center gap-2"><ShieldCheck className="size-5 text-primary" /><h3 className="font-display text-xl font-semibold">Administração</h3></div>
            <p className="mt-2 text-sm text-muted-foreground">Criador: {nameOf(group.created_by)}. {isCreator ? "Você administra o grupo e pode promover ou retirar moderadores." : canManage ? "Você é moderador e pode ajudar na organização e na moderação dos participantes." : "Apenas o criador e os moderadores podem gerenciar participantes e a imagem do grupo."}</p>
            {!canManage && <p className="mt-2 text-xs text-muted-foreground">Se precisar alterar informações ou resolver algum problema, fale com a administração.</p>}
          </div>
        </section>
      )}

      {requesting && <LoanRequestDialog book={requesting} ownerName={nameOf(requesting.owner_id)} userId={user.id} onClose={() => setRequesting(null)} />}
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
