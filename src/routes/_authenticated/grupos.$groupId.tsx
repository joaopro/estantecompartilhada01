/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase client types are not yet generated for group discussions and reading lists. */
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Copy, Share2, Camera, Crown, ShieldCheck, BookOpen, Users, Info, UserRound, GraduationCap, Plus, FileText, Link2, Download, Trash2, ExternalLink, MessageCircle, ListOrdered, Pencil } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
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
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { groupQuery, loansQuery, type Book } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

async function cropGroupImage(file: File, zoom: number, offsetX: number, offsetY: number) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = objectUrl;
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error("Não foi possível abrir esta imagem.")); });
    const size = 640; const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight) * zoom;
    const width = image.naturalWidth * scale; const height = image.naturalHeight * scale;
    const x = (size - width) / 2 + (offsetX / 100) * (width - size) / 2;
    const y = (size - height) / 2 + (offsetY / 100) * (height - size) / 2;
    const canvas = document.createElement("canvas"); canvas.width = size; canvas.height = size;
    const context = canvas.getContext("2d"); if (!context) throw new Error("Não foi possível preparar a imagem.");
    context.drawImage(image, x, y, width, height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Falha ao preparar a imagem.")), "image/jpeg", 0.9));
    return new File([blob], "group-avatar.jpg", { type: "image/jpeg" });
  } finally { URL.revokeObjectURL(objectUrl); }
}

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
  const [materialDialogOpen, setMaterialDialogOpen] = useState(false);
  const [materialTitle, setMaterialTitle] = useState("");
  const [materialDescription, setMaterialDescription] = useState("");
  const [materialType, setMaterialType] = useState<"text" | "link" | "file">("link");
  const [materialContent, setMaterialContent] = useState("");
  const [materialUrl, setMaterialUrl] = useState("");
  const [materialFile, setMaterialFile] = useState<File | null>(null);
  const [discussionBookId, setDiscussionBookId] = useState("");
  const [discussionText, setDiscussionText] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [listDialogOpen, setListDialogOpen] = useState(false);
  const [listTitle, setListTitle] = useState("");
  const [listDescription, setListDescription] = useState("");
  const [listBookIds, setListBookIds] = useState<string[]>([]);
  const avatarInput = useRef<HTMLInputElement>(null);
  const [pendingGroupAvatar, setPendingGroupAvatar] = useState<File | null>(null);
  const [groupCropZoom, setGroupCropZoom] = useState([1]);
  const [groupCropX, setGroupCropX] = useState([0]);
  const [groupCropY, setGroupCropY] = useState([0]);
  const groupCropDrag = useRef<{ x: number; y: number; cropX: number; cropY: number } | null>(null);
  const pendingGroupAvatarUrl = useMemo(() => pendingGroupAvatar ? URL.createObjectURL(pendingGroupAvatar) : null, [pendingGroupAvatar]);
  useEffect(() => () => { if (pendingGroupAvatarUrl) URL.revokeObjectURL(pendingGroupAvatarUrl); }, [pendingGroupAvatarUrl]);
  const [descriptionDraft, setDescriptionDraft] = useState("");
  const [editingDescription, setEditingDescription] = useState(false);
  const materialFileInput = useRef<HTMLInputElement>(null);
  const discussionsQuery = useQuery({
    queryKey: ["group-book-discussions", groupId, discussionBookId],
    enabled: Boolean(discussionBookId),
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("group_book_discussions").select("*").eq("group_id", groupId).eq("book_id", discussionBookId).order("created_at", { ascending: true });
      if (error) throw error;
      return data as { id: string; user_id: string; content: string; created_at: string; parent_id: string | null }[];
    },
  });
  const readingListsQuery = useQuery({
    queryKey: ["group-reading-lists", groupId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).from("group_reading_lists").select("*, items:group_reading_list_items(*, progress:group_reading_progress(*))").eq("group_id", groupId).order("created_at", { ascending: false });
      if (error) throw error;
      return data as { id: string; title: string; description: string; created_at: string; items: { id: string; book_id: string | null; title_snapshot: string; sort_order: number; progress: { user_id: string; status: string }[] }[] }[];
    },
  });
  const postDiscussion = useMutation({
    mutationFn: async () => {
      if (!discussionBookId || !discussionText.trim()) throw new Error("Escolha um livro e escreva seu comentário.");
      const { error } = await (supabase as any).from("group_book_discussions").insert({ group_id: groupId, book_id: discussionBookId, user_id: user.id, content: discussionText.trim() });
      if (error) throw error;
    },
    onSuccess: async () => { setDiscussionText(""); await queryClient.invalidateQueries({ queryKey: ["group-book-discussions", groupId, discussionBookId] }); },
    onError: (error) => toast.error(friendlyError(error)),
  });
  const replyDiscussion = useMutation({
    mutationFn: async () => {
      if (!replyTo || !replyText.trim()) throw new Error("Escreva uma resposta.");
      const { error } = await (supabase as any).from("group_book_discussions").insert({ group_id: groupId, book_id: discussionBookId, user_id: user.id, parent_id: replyTo, content: replyText.trim() });
      if (error) throw error;
    },
    onSuccess: async () => { setReplyTo(null); setReplyText(""); await queryClient.invalidateQueries({ queryKey: ["group-book-discussions", groupId, discussionBookId] }); },
    onError: (error) => toast.error(friendlyError(error)),
  });
  const updateReadingProgress = useMutation({
    mutationFn: async ({ itemId, status }: { itemId: string; status: string }) => {
      const { error } = await (supabase as any).from("group_reading_progress").upsert({ list_item_id: itemId, user_id: user.id, status, updated_at: new Date().toISOString() }, { onConflict: "list_item_id,user_id" });
      if (error) throw error;
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["group-reading-lists", groupId] }); },
    onError: (error) => toast.error(friendlyError(error)),
  });
  const createReadingList = useMutation({
    mutationFn: async () => {
      const title = listTitle.trim();
      if (!title) throw new Error("Informe o nome da lista.");
      if (!listBookIds.length) throw new Error("Selecione ao menos um livro do catálogo do grupo.");
      const { data: list, error } = await (supabase as any).from("group_reading_lists").insert({
        group_id: groupId, created_by: user.id, title, description: listDescription.trim(), book_titles: [],
      }).select("id").single();
      if (error) throw error;
      const selected = listBookIds.map((id, index) => {
        const book = books.find((item) => item.id === id);
        return { list_id: list.id, book_id: id, title_snapshot: book?.title ?? "Livro", sort_order: index + 1 };
      });
      const { error: itemsError } = await (supabase as any).from("group_reading_list_items").insert(selected);
      if (itemsError) {
        await (supabase as any).from("group_reading_lists").delete().eq("id", list.id);
        throw itemsError;
      }
    },
    onSuccess: async () => {
      setListDialogOpen(false); setListTitle(""); setListDescription(""); setListBookIds([]);
      await queryClient.invalidateQueries({ queryKey: ["group-reading-lists", groupId] });
      toast.success("Lista compartilhada.");
    },
    onError: (error) => toast.error(friendlyError(error)),
  });
  const deleteReadingList = useMutation({
    mutationFn: async (id: string) => { const { error } = await (supabase as any).from("group_reading_lists").delete().eq("id", id); if (error) throw error; },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["group-reading-lists", groupId] }); toast.success("Lista removida."); },
    onError: (error) => toast.error(friendlyError(error)),
  });
  const materialsQuery = useQuery({
    queryKey: ["group-formation-materials", groupId],
    queryFn: async () => {
      const { data, error } = await supabase.from("group_formation_materials").select("*").eq("group_id", groupId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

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

  async function publishMaterial(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage) return toast.error("Somente o criador e os moderadores podem publicar materiais.");
    const title = materialTitle.trim();
    if (!title) return toast.error("Informe o título do material.");
    let filePath: string | null = null;
    let fileName: string | null = null;
    if (materialType === "file") {
      if (!materialFile) return toast.error("Selecione um arquivo.");
      if (materialFile.size > 15 * 1024 * 1024) return toast.error("O arquivo deve ter no máximo 15 MB.");
      const extension = materialFile.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "file";
      filePath = groupId + "/" + crypto.randomUUID() + "." + extension;
      fileName = materialFile.name;
      const { error: uploadError } = await supabase.storage.from("group-formation").upload(filePath, materialFile, { contentType: materialFile.type || "application/octet-stream" });
      if (uploadError) return toast.error(friendlyError(uploadError));
    }
    const url = materialUrl.trim();
    if (materialType === "link") {
      try { if (!["http:", "https:"].includes(new URL(url).protocol)) throw new Error(); }
      catch { return toast.error("Informe um link válido começando com https:// ou http://."); }
    }
    const { error } = await supabase.from("group_formation_materials").insert({
      group_id: groupId, created_by: user.id, title,
      description: materialDescription.trim(),
      material_type: materialType,
      content: materialType === "text" ? materialContent.trim() : null,
      external_url: materialType === "link" ? url : null,
      file_path: filePath, file_name: fileName,
    });
    if (error) {
      if (filePath) await supabase.storage.from("group-formation").remove([filePath]);
      return toast.error(friendlyError(error));
    }
    await queryClient.invalidateQueries({ queryKey: ["group-formation-materials", groupId] });
    setMaterialDialogOpen(false);
    setMaterialTitle(""); setMaterialDescription(""); setMaterialContent(""); setMaterialUrl(""); setMaterialFile(null);
    toast.success("Material publicado para o grupo.");
  }

  async function openMaterialFile(path: string) {
    const { data, error } = await supabase.storage.from("group-formation").createSignedUrl(path, 60);
    if (error) return toast.error(friendlyError(error));
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  async function deleteMaterial(material: NonNullable<typeof materialsQuery.data>[number]) {
    if (!canManage || !window.confirm("Excluir este material da formação do grupo?")) return;
    if (material.file_path) {
      const { error: storageError } = await supabase.storage.from("group-formation").remove([material.file_path]);
      if (storageError) return toast.error(friendlyError(storageError));
    }
    const { error } = await supabase.from("group_formation_materials").delete().eq("id", material.id);
    if (error) return toast.error(friendlyError(error));
    await queryClient.invalidateQueries({ queryKey: ["group-formation-materials", groupId] });
    toast.success("Material removido.");
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(group.invite_code);
      toast.success("Código copiado.");
    } catch {
      toast.error("Não consegui copiar. Anote o código à mão.");
    }
  }

  async function shareInvite() {
    const inviteUrl = new URL("/grupos/", window.location.origin);
    inviteUrl.searchParams.set("convite", group.invite_code);
    try {
      await navigator.clipboard.writeText(inviteUrl.toString());
      toast.success("Link de convite copiado.");
      if (navigator.share) {
        try {
          await navigator.share({ title: "Convite para " + group.name, text: 'Entre no grupo "' + group.name + '" da Estante Compartilhada.', url: inviteUrl.toString() });
        } catch (shareError) {
          if (!(shareError instanceof Error && shareError.name === "AbortError")) toast.info("O link já foi copiado; você pode colá-lo onde quiser.");
        }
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
    if (file.size > 5 * 1024 * 1024) return toast.error("A imagem original deve ter no máximo 5 MB.");
    setPendingGroupAvatar(file); setGroupCropZoom([1]); setGroupCropX([0]); setGroupCropY([0]);
  }

  async function saveGroupAvatar() {
    if (!pendingGroupAvatar || !canManage) return;
    try {
      const cropped = await cropGroupImage(pendingGroupAvatar, groupCropZoom[0], groupCropX[0], groupCropY[0]);
      const path = groupId + "/cover.jpg";
      const { error: uploadError } = await supabase.storage.from("group-avatars").upload(path, cropped, { upsert: true, contentType: "image/jpeg", cacheControl: "3600" });
      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from("group-avatars").getPublicUrl(path);
      const { error } = await supabase.rpc("set_group_avatar", { p_group_id: groupId, p_avatar_url: publicData.publicUrl + "?v=" + Date.now() });
      if (error) throw error;
      setPendingGroupAvatar(null); await queryClient.invalidateQueries({ queryKey: ["group", groupId] }); await queryClient.invalidateQueries({ queryKey: ["groups"] });
      toast.success("Imagem do grupo atualizada.");
    } catch (error) { toast.error(friendlyError(error)); }
  }

  const updateGroupDescription = useMutation({
    mutationFn: async () => {
      const description = descriptionDraft.trim();
      if (description.length > 500) throw new Error("A descrição deve ter no máximo 500 caracteres.");
      const { error } = await supabase.rpc("set_group_description", { p_group_id: groupId, p_description: description || null });
      if (error) throw error;
    },
    onSuccess: async () => { setEditingDescription(false); await queryClient.invalidateQueries({ queryKey: ["group", groupId] }); await queryClient.invalidateQueries({ queryKey: ["groups"] }); toast.success("Descrição do grupo atualizada."); },
    onError: (error) => toast.error(friendlyError(error)),
  });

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
    { id: "formacao", label: "Formação", icon: GraduationCap },
    { id: "discussoes", label: "Discussões", icon: MessageCircle },
    { id: "listas", label: "Listas de leitura", icon: ListOrdered },
    { id: "membros", label: "Membros", icon: Users },
    { id: "sobre", label: "Sobre", icon: Info },
  ];

  return (
    <div>
      <Link to="/grupos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Grupos
      </Link>

      <section className="relative mt-4 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_14px_34px_-24px_rgba(38,30,20,0.55)]">
        <div className="absolute inset-x-0 top-0 h-16 sm:h-20 bg-gradient-to-r from-primary/15 via-secondary/60 to-amber-700/10" />
        <div className="relative grid grid-cols-1 items-start gap-4 p-5 sm:grid-cols-[112px_minmax(0,1fr)_auto] sm:gap-5 sm:p-7">
          <div className="relative shrink-0 self-start">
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
          <div className="min-w-0 flex-1 pt-0.5 sm:pt-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="break-words font-display text-3xl font-semibold tracking-tight sm:text-4xl">{group.name}</h1>
              {isCreator && <Badge variant="secondary" className="gap-1"><Crown className="size-3" /> Criador</Badge>}
              {!isCreator && currentMember?.role === "moderator" && <Badge variant="secondary" className="gap-1"><ShieldCheck className="size-3" /> Moderador</Badge>}
            </div>
            <p className="mt-1.5 max-w-3xl text-left text-sm leading-5 text-muted-foreground">{group.description || "Uma comunidade de leitores que compartilha livros, ideias e boas leituras."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>{members.length} {members.length === 1 ? "participante" : "participantes"}</span>
              <span>{books.length} {books.length === 1 ? "livro na estante" : "livros nas estantes"}</span>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="justify-self-start sm:justify-self-end" disabled={leave.isPending} onClick={() => leave.mutate()}>Sair do grupo</Button>
        </div>
      </section>

      <div className="mt-6 border-b border-border">
        <nav aria-label="Seções do grupo" className="-mb-px flex gap-1 overflow-x-auto pb-px">
          {tabs.map((tab) => <button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} aria-current={activeTab === tab.id ? "page" : undefined} className={`shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition-colors ${activeTab === tab.id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"}`}>
            {tab.label}{tab.id === "membros" ? ` (${members.length})` : ""}
          </button>)}
        </nav>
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

      {activeTab === "formacao" && (
        <section className="pt-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="font-display text-2xl font-semibold">Formação do grupo</h2><p className="mt-1 text-sm text-muted-foreground">Textos, documentos e referências reunidos pela administração para todos os participantes.</p></div>
            {canManage && <Dialog open={materialDialogOpen} onOpenChange={setMaterialDialogOpen}>
              <Button onClick={() => setMaterialDialogOpen(true)}><Plus className="mr-2 size-4" /> Adicionar material</Button>
              <DialogContent className="max-h-[92dvh] w-[calc(100vw-1rem)] overflow-y-auto p-4 sm:w-full sm:max-w-xl sm:p-6">
                <DialogHeader><DialogTitle>Publicar material de formação</DialogTitle><DialogDescription>O conteúdo ficará disponível para todos os membros deste grupo.</DialogDescription></DialogHeader>
                <form onSubmit={(event) => void publishMaterial(event)} className="space-y-4">
                  <div className="space-y-1.5"><Label htmlFor="formation-title">Título</Label><Input id="formation-title" value={materialTitle} onChange={(event) => setMaterialTitle(event.target.value)} maxLength={160} placeholder="Ex.: Introdução à vida intelectual" required /></div>
                  <div className="space-y-1.5"><Label htmlFor="formation-description">Descrição (opcional)</Label><Textarea id="formation-description" value={materialDescription} onChange={(event) => setMaterialDescription(event.target.value)} maxLength={800} rows={2} placeholder="Explique brevemente a finalidade deste material." /></div>
                  <div className="space-y-1.5"><Label>Tipo de material</Label><div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <Button type="button" size="sm" className="w-full justify-start sm:justify-center" variant={materialType === "link" ? "default" : "outline"} onClick={() => setMaterialType("link")}><Link2 className="mr-1 size-4" /> Link</Button>
                    <Button type="button" size="sm" className="w-full justify-start sm:justify-center" variant={materialType === "file" ? "default" : "outline"} onClick={() => setMaterialType("file")}><FileText className="mr-1 size-4" /> Arquivo</Button>
                    <Button type="button" size="sm" className="w-full justify-start sm:justify-center" variant={materialType === "text" ? "default" : "outline"} onClick={() => setMaterialType("text")}><BookOpen className="mr-1 size-4" /> Texto</Button>
                  </div></div>
                  {materialType === "link" && <div className="space-y-1.5"><Label htmlFor="formation-url">Endereço do link</Label><Input id="formation-url" type="url" value={materialUrl} onChange={(event) => setMaterialUrl(event.target.value)} placeholder="https://..." required /></div>}
                  {materialType === "file" && <div className="space-y-2"><Label>Arquivo (até 15 MB)</Label><input ref={materialFileInput} type="file" accept=".pdf,.txt,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp" className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-sm" onChange={(event) => setMaterialFile(event.target.files?.[0] ?? null)} required />{materialFile && <p className="text-xs text-muted-foreground">{materialFile.name} · {(materialFile.size / 1024 / 1024).toFixed(1)} MB</p>}</div>}
                  {materialType === "text" && <div className="space-y-1.5"><Label htmlFor="formation-content">Conteúdo</Label><Textarea id="formation-content" value={materialContent} onChange={(event) => setMaterialContent(event.target.value)} rows={8} maxLength={20000} placeholder="Escreva aqui o conteúdo que deseja compartilhar..." required /></div>}
                  <DialogFooter><Button type="button" variant="outline" onClick={() => setMaterialDialogOpen(false)}>Cancelar</Button><Button type="submit">Publicar material</Button></DialogFooter>
                </form>
              </DialogContent>
            </Dialog>}
          </div>
          {materialsQuery.isLoading ? <p className="rounded-xl border p-8 text-center text-sm text-muted-foreground">Carregando materiais…</p> : materialsQuery.error ? <p className="rounded-xl border border-destructive/30 p-6 text-sm text-destructive">Não foi possível carregar os materiais. Atualize a página ou confira a configuração do banco de dados.</p> : materialsQuery.data?.length ? (
            <ul className="space-y-3">{materialsQuery.data.map((material) => <li key={material.id} className="min-w-0 rounded-xl border bg-card p-3 sm:p-4">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start"><div className="w-fit shrink-0 rounded-lg bg-primary/10 p-2 text-primary">{material.material_type === "link" ? <Link2 className="size-5" /> : material.material_type === "file" ? <FileText className="size-5" /> : <BookOpen className="size-5" />}</div>
                <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 break-words font-semibold [overflow-wrap:anywhere]">{material.title}</h3><Badge variant="outline">{material.material_type === "link" ? "Link" : material.material_type === "file" ? "Arquivo" : "Texto"}</Badge></div>
                  {material.description && <p className="mt-1 break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{material.description}</p>}
                  {material.material_type === "text" && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">{material.content}</p>}
                  {material.material_type === "link" && <a href={material.external_url ?? "#"} target="_blank" rel="noreferrer" className="mt-3 inline-flex max-w-full items-start gap-1 break-all text-sm font-medium text-primary hover:underline"><ExternalLink className="size-4" /> Abrir material</a>}
                  {material.material_type === "file" && <Button size="sm" variant="outline" className="mt-3 h-auto max-w-full whitespace-normal break-all text-left" onClick={() => void openMaterialFile(material.file_path)}><Download className="mr-2 size-4 shrink-0" /> {material.file_name || "Abrir arquivo"}</Button>}
                  <p className="mt-3 text-[11px] text-muted-foreground">Publicado em {new Date(material.created_at).toLocaleDateString("pt-BR")}</p>
                </div>
                {canManage && <Button size="icon" variant="ghost" className="shrink-0 self-end text-destructive hover:text-destructive sm:self-start" aria-label="Excluir material" onClick={() => void deleteMaterial(material)}><Trash2 className="size-4" /></Button>}
              </div>
            </li>)}</ul>
          ) : <div className="rounded-xl border border-dashed px-6 py-14 text-center"><GraduationCap className="mx-auto size-9 text-muted-foreground/60" /><h3 className="mt-3 font-display text-xl font-semibold">A formação começa aqui</h3><p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{canManage ? "Adicione o primeiro texto, link ou documento para compartilhar o percurso de formação do grupo." : "A administração ainda não publicou materiais. Quando houver novidades, elas aparecerão nesta seção."}</p></div>}
        </section>
      )}

      {activeTab === "discussoes" && (
        <section className="space-y-5 pt-6">
          <div><h2 className="font-display text-2xl font-semibold">Discussões por livro</h2><p className="mt-1 text-sm text-muted-foreground">Converse sobre uma obra específica com os demais participantes.</p></div>
          <div className="max-w-xl space-y-1.5"><Label>Escolha o livro</Label><select value={discussionBookId} onChange={(e) => setDiscussionBookId(e.target.value)} className="h-10 w-full rounded-md border bg-background px-3 text-sm"><option value="">Selecione um livro do grupo</option>{books.map((book) => <option key={book.id} value={book.id}>{book.title} — {book.authors || "Autor não informado"}</option>)}</select></div>
          {!books.length ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Ainda não há livros disponíveis para discussão neste grupo.</p> : !discussionBookId ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Selecione uma obra para ver e participar da conversa.</p> : (
            <div className="space-y-4">
              <div className="max-h-[60vh] space-y-4 overflow-y-auto rounded-xl border bg-card p-3 sm:p-4">
                {discussionsQuery.isLoading ? <p className="py-6 text-center text-sm text-muted-foreground">Carregando conversa…</p> : discussionsQuery.data?.filter((post) => !post.parent_id).length ? discussionsQuery.data.filter((post) => !post.parent_id).map((post) => <article key={post.id} className="rounded-lg bg-muted/50 p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">{nameOf(post.user_id)}</span><span className="text-[10px] text-muted-foreground">{new Date(post.created_at).toLocaleString("pt-BR")}</span></div><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">{post.content}</p><div className="mt-3 space-y-2 border-l-2 border-border pl-3">{discussionsQuery.data?.filter((reply) => reply.parent_id === post.id).map((reply) => <div key={reply.id} className="rounded-md bg-background p-2"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">{nameOf(reply.user_id)}</span><span className="text-[10px] text-muted-foreground">{new Date(reply.created_at).toLocaleString("pt-BR")}</span></div><p className="mt-1 whitespace-pre-wrap break-words text-sm">{reply.content}</p></div>)}</div><div className="mt-3"><Button type="button" size="sm" variant="ghost" onClick={() => { setReplyTo(replyTo === post.id ? null : post.id); setReplyText(""); }}>Responder</Button>{replyTo === post.id && <form className="mt-2 space-y-2" onSubmit={(event) => { event.preventDefault(); replyDiscussion.mutate(); }}><Textarea value={replyText} onChange={(event) => setReplyText(event.target.value)} rows={2} maxLength={3000} placeholder="Escreva uma resposta…" required/><div className="flex justify-end"><Button size="sm" type="submit" disabled={replyDiscussion.isPending || !replyText.trim()}>Enviar resposta</Button></div></form>}</div></article>) : <p className="py-8 text-center text-sm text-muted-foreground">Ninguém comentou esta obra ainda. Comece a conversa.</p>}
              </div>
              <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); postDiscussion.mutate(); }}><Textarea value={discussionText} onChange={(e) => setDiscussionText(e.target.value)} rows={3} maxLength={3000} placeholder="Compartilhe uma observação, pergunta ou interpretação sobre o livro…" required /><div className="flex justify-end"><Button type="submit" disabled={postDiscussion.isPending || !discussionText.trim()}>Publicar comentário</Button></div></form>
            </div>
          )}
        </section>
      )}

      {activeTab === "listas" && (
        <section className="space-y-5 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="font-display text-2xl font-semibold">Listas de leitura compartilhadas</h2><p className="mt-1 text-sm text-muted-foreground">Percursos e sequências de livros recomendados para o grupo.</p></div>
            {canManage && <Dialog open={listDialogOpen} onOpenChange={setListDialogOpen}><Button onClick={() => setListDialogOpen(true)}><Plus className="mr-2 size-4" /> Criar lista</Button><DialogContent className="max-h-[90dvh] w-[calc(100vw-1rem)] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>Nova lista de leitura</DialogTitle><DialogDescription>Organize os livros na ordem sugerida. Um título por linha.</DialogDescription></DialogHeader><form className="space-y-3" onSubmit={(e) => { e.preventDefault(); createReadingList.mutate(); }}><div className="space-y-1"><Label>Nome da lista</Label><Input value={listTitle} onChange={(e) => setListTitle(e.target.value)} maxLength={180} placeholder="Ex.: Introdução à filosofia" required /></div><div className="space-y-1"><Label>Apresentação (opcional)</Label><Textarea value={listDescription} onChange={(e) => setListDescription(e.target.value)} rows={2} maxLength={800} /></div><div className="space-y-1"><Label>Livros do catálogo do grupo (selecione na ordem desejada)</Label><select multiple value={listBookIds} onChange={(event) => { const selected = Array.from(event.target.selectedOptions, (option) => option.value); setListBookIds((current) => [...current.filter((id) => selected.includes(id)), ...selected.filter((id) => !current.includes(id))]); }} className="min-h-40 w-full rounded-md border bg-background p-2 text-sm">{books.map((book) => <option key={book.id} value={book.id}>{book.title} — {book.authors || "Autor não informado"}</option>)}</select><p className="text-xs text-muted-foreground">Use Ctrl (Windows) ou Command (Mac) para selecionar mais de um livro. A lista respeita a ordem em que os itens foram selecionados.</p></div><DialogFooter><Button type="button" variant="outline" onClick={() => setListDialogOpen(false)}>Cancelar</Button><Button type="submit" disabled={createReadingList.isPending}>Publicar lista</Button></DialogFooter></form></DialogContent></Dialog>}
          </div>
          {readingListsQuery.isLoading ? <p className="rounded-xl border p-8 text-center text-sm text-muted-foreground">Carregando listas…</p> : readingListsQuery.data?.length ? <div className="grid gap-3 lg:grid-cols-2">{readingListsQuery.data.map((list) => <article key={list.id} className="min-w-0 rounded-xl border bg-card p-4"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><h3 className="break-words font-semibold">{list.title}</h3>{list.description && <p className="mt-1 text-sm text-muted-foreground">{list.description}</p>}</div>{canManage && <Button size="icon" variant="ghost" className="size-8 shrink-0 text-destructive" aria-label="Excluir lista" onClick={() => deleteReadingList.mutate(list.id)}><Trash2 className="size-4" /></Button>}</div><ol className="mt-3 space-y-3 border-l pl-4">{[...(list.items ?? [])].sort((a,b)=>a.sort_order-b.sort_order).map((item, index) => { const progress = item.progress?.find((entry) => entry.user_id === user.id)?.status ?? "not_started"; return <li key={item.id} className="break-words pl-1 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span><span className="mr-2 text-xs font-semibold text-primary">{index + 1}.</span>{item.title_snapshot}</span><select aria-label={"Seu progresso em " + item.title_snapshot} value={progress} onChange={(event) => updateReadingProgress.mutate({itemId:item.id,status:event.target.value})} className="h-8 rounded-md border bg-background px-2 text-xs"><option value="not_started">Não iniciado</option><option value="reading">Lendo</option><option value="completed">Concluído</option></select></div>{item.book_id && <p className="ml-6 mt-1 text-[10px] text-muted-foreground">Vinculado ao catálogo do grupo</p>}</li>; })}</ol><p className="mt-3 text-[11px] text-muted-foreground">Criada em {new Date(list.created_at).toLocaleDateString("pt-BR")}</p></article>)}</div> : <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{canManage ? "Crie a primeira sequência de leitura para o grupo." : "Ainda não há listas de leitura publicadas."}</p>}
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">Sobre este grupo</h2>
              {canManage && !editingDescription && <Button type="button" size="sm" variant="outline" onClick={() => { setDescriptionDraft(group.description ?? ""); setEditingDescription(true); }}><Pencil className="size-4" /> Editar descrição</Button>}
            </div>
            {editingDescription ? <form className="mt-3 space-y-3" onSubmit={(event) => { event.preventDefault(); updateGroupDescription.mutate(); }}>
              <Textarea value={descriptionDraft} onChange={(event) => setDescriptionDraft(event.target.value)} maxLength={500} rows={5} placeholder="Apresente o propósito e os interesses do grupo..." />
              <div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">{descriptionDraft.length}/500 caracteres</span><div className="flex gap-2"><Button type="button" size="sm" variant="ghost" onClick={() => setEditingDescription(false)}>Cancelar</Button><Button type="submit" size="sm" disabled={updateGroupDescription.isPending}>{updateGroupDescription.isPending ? "Salvando…" : "Salvar descrição"}</Button></div></div>
            </form> : <p className="mt-3 whitespace-pre-wrap text-left text-sm leading-relaxed text-muted-foreground">{group.description || "Este grupo ainda não tem uma descrição."}</p>}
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

      <Dialog open={Boolean(pendingGroupAvatar)} onOpenChange={(open) => { if (!open) setPendingGroupAvatar(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle className="font-display text-2xl">Ajustar foto do grupo</DialogTitle><DialogDescription>Arraste a imagem para centralizar e use o controle para aproximar, como no ajuste da foto de perfil.</DialogDescription></DialogHeader>
          {pendingGroupAvatar && <div className="relative mx-auto size-64 touch-none select-none overflow-hidden rounded-2xl border-4 border-card bg-muted shadow-inner cursor-grab active:cursor-grabbing"
            onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); groupCropDrag.current = { x: event.clientX, y: event.clientY, cropX: groupCropX[0], cropY: groupCropY[0] }; }}
            onPointerMove={(event) => { if (!groupCropDrag.current) return; const start = groupCropDrag.current; const sensitivity = 100 / (320 * Math.max(groupCropZoom[0] - 1, 0.25)); setGroupCropX([Math.max(-100, Math.min(100, start.cropX + (event.clientX - start.x) * sensitivity))]); setGroupCropY([Math.max(-100, Math.min(100, start.cropY + (event.clientY - start.y) * sensitivity))]); }}
            onPointerUp={() => { groupCropDrag.current = null; }} onPointerCancel={() => { groupCropDrag.current = null; }} onLostPointerCapture={() => { groupCropDrag.current = null; }}>
            <img src={pendingGroupAvatarUrl ?? undefined} alt="Prévia da foto do grupo" draggable={false} className="pointer-events-none size-full object-cover" style={{ transform: "translate(" + (groupCropX[0] * (groupCropZoom[0] - 1) / 2) + "%, " + (groupCropY[0] * (groupCropZoom[0] - 1) / 2) + "%) scale(" + groupCropZoom[0] + ")" }} />
            <span className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white">Arraste para ajustar</span>
          </div>}
          <div className="space-y-2"><div className="flex items-center justify-between text-sm"><Label>Zoom</Label><span className="text-muted-foreground">{groupCropZoom[0].toFixed(1)}×</span></div><Slider min={1} max={3} step={0.05} value={groupCropZoom} onValueChange={setGroupCropZoom}/><div className="flex justify-end"><Button type="button" size="sm" variant="ghost" onClick={() => { setGroupCropZoom([1]); setGroupCropX([0]); setGroupCropY([0]); }}>Centralizar</Button></div></div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setPendingGroupAvatar(null)}>Cancelar</Button><Button type="button" onClick={() => void saveGroupAvatar()}>Salvar fotografia</Button></DialogFooter>
        </DialogContent>
      </Dialog>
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
