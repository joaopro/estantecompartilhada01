import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Camera, UserRound, LockKeyhole, MailCheck, Phone } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { RouteError, RouteNotFound } from "@/components/route-states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { myBooksQuery, profileQuery } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => pageHead("Perfil — Estante", "O nome que os seus grupos veem na Estante."),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const { data: books } = useSuspenseQuery(myBooksQuery(user.id));
  const queryClient = useQueryClient();
  const [name, setName] = useState(profile?.display_name ?? "");
  const [whatsapp, setWhatsapp] = useState(profile?.whatsapp ?? "");
  const [email, setEmail] = useState(user.email ?? "");
  const [passwordEmailSent, setPasswordEmailSent] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("profiles")
        .update({ display_name: name.trim(), whatsapp: whatsapp.trim() || null }).eq("id", user.id);
      if (error) throw error;
      if (email.trim().toLowerCase() !== (user.email ?? "").toLowerCase()) {
        const { error: emailError } = await supabase.auth.updateUser({ email: email.trim() });
        if (emailError) throw emailError;
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success(email.trim().toLowerCase() !== (user.email ?? "").toLowerCase() ? "Perfil salvo. Confirme a alteração do e-mail pela mensagem enviada." : "Perfil salvo.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const sendPasswordReset = useMutation({
    mutationFn: async () => {
      if (!user.email) throw new Error("Esta conta não possui um e-mail associado.");
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: window.location.origin + "/reset-password",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setPasswordEmailSent(true);
      toast.success("Enviamos o link de verificação para o seu e-mail.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const uploadAvatar = useMutation({
    mutationFn: async (file: File) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error("Use uma imagem JPG, PNG ou WebP.");
      }
      if (file.size > 2 * 1024 * 1024) throw new Error("A imagem deve ter no máximo 2 MB.");
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${user.id}/avatar.${extension}`;
      const { error: uploadError } = await supabase.storage.from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from("avatars").getPublicUrl(path);
      const avatarUrl = `${data.publicUrl}?v=${Date.now()}`;
      const { error: profileError } = await supabase.from("profiles")
        .update({ avatar_url: avatarUrl }).eq("id", user.id);
      if (profileError) throw profileError;
      return avatarUrl;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      toast.success("Foto de perfil atualizada.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const removeAvatar = useMutation({
    mutationFn: async () => {
      const { data: files, error: listError } = await supabase.storage.from("avatars").list(user.id);
      if (listError) throw listError;
      const paths = (files ?? []).filter((file) => file.name.startsWith("avatar."))
        .map((file) => `${user.id}/${file.name}`);
      if (paths.length) {
        const { error } = await supabase.storage.from("avatars").remove(paths);
        if (error) throw error;
      }
      const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      toast.success("Foto removida.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const readerTitle =
    books.length >= 100 ? "Bibliotecário da comunidade" :
    books.length >= 50 ? "Guardião de grandes estantes" :
    books.length >= 20 ? "Leitor dedicado" :
    books.length >= 5 ? "Explorador literário" :
    "Leitor em formação";

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5">
        <Link to="/estante" className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/80 px-3.5 py-2 text-sm font-medium text-muted-foreground shadow-sm transition-colors hover:bg-accent hover:text-foreground">
          <ArrowLeft className="size-4" /> Voltar à estante
        </Link>
      </div>
      <div className="mb-7">
        <p className="text-[10px] font-semibold tracking-[0.22em] text-ember uppercase">Sua identidade na comunidade</p>
        <h1 className="mt-2 font-display text-4xl font-medium tracking-tight sm:text-5xl">Meu perfil</h1>
        <p className="mt-2 text-sm text-muted-foreground">Cuide da forma como os outros leitores encontram você.</p>
      </div>

      <section className="rounded-2xl border border-border/80 bg-card p-6 shadow-[0_14px_34px_-22px_rgba(50,35,20,0.45)] sm:p-8">
        <div className="flex flex-col items-center gap-4 border-b border-border/70 pb-7 sm:flex-row sm:items-center">
          <div className="relative">
            <Avatar className="size-24 border-4 border-background shadow-lg ring-1 ring-border">
              <AvatarImage src={profile?.avatar_url ?? undefined} alt="Foto de perfil" />
              <AvatarFallback className="bg-primary/10 text-primary"><UserRound className="size-9" /></AvatarFallback>
            </Avatar>
            <label htmlFor="avatar-upload" className="absolute -bottom-1 -right-1 flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-md transition-transform hover:scale-105" title="Alterar foto">
              <Camera className="size-4" />
            </label>
            <input id="avatar-upload" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploadAvatar.isPending} onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) uploadAvatar.mutate(file);
              event.currentTarget.value = "";
            }} />
          </div>
          <div className="text-center sm:text-left">
            <h2 className="font-display text-2xl font-semibold">{profile?.display_name || "Leitor da Estante"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">Junto de seus livros, sua presença na comunidade.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button type="button" size="sm" variant="outline" disabled={uploadAvatar.isPending} onClick={() => document.getElementById("avatar-upload")?.click()}>
                <Camera className="size-4" /> {uploadAvatar.isPending ? "Enviando…" : "Alterar foto"}
              </Button>
              {profile?.avatar_url && <Button type="button" size="sm" variant="ghost" disabled={removeAvatar.isPending} onClick={() => removeAvatar.mutate()}>Remover</Button>}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">JPG, PNG ou WebP · até 2 MB</p>
          </div>
        </div>

        <div className="grid gap-4 py-7 sm:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-background/65 p-4">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">Título de leitor</p>
            <h3 className="mt-2 font-display text-lg font-semibold">{readerTitle}</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">Seu percurso, livro a livro.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-border/70 bg-background/65 p-4">
              <p className="font-display text-3xl font-semibold tabular-nums">{books.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Livros cadastrados</p>
            </div>
            <div className="rounded-xl border border-border/70 bg-background/65 p-4">
              <p className="font-display text-3xl font-semibold tabular-nums">{books.filter((book) => book.lendable).length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Para emprestar</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 border-t border-border/70 pt-6">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">Nome que os grupos veem</Label>
            <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-whatsapp">WhatsApp</Label>
            <div className="relative"><Phone className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input id="profile-whatsapp" className="pl-9" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+55 43 99999-9999" maxLength={20} inputMode="tel" /></div>
            <p className="text-xs text-muted-foreground">Inclua o DDD e o código do país. O número ficará associado ao seu perfil.</p>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="profile-email">E-mail da conta</Label>
            <Input id="profile-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <p className="text-xs text-muted-foreground">Ao trocar o e-mail, o serviço poderá pedir confirmação na caixa de entrada.</p>
          </div>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar alterações"}</Button>
        </form>

        <section className="mt-7 border-t border-border/70 pt-6">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><LockKeyhole className="size-5" /></div>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl font-semibold">Segurança da conta</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Para alterar sua senha, enviaremos um link de verificação ao e-mail da sua conta. Só será possível cadastrar a nova senha depois de confirmar o acesso por esse e-mail.</p>
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-background/70 px-3 py-2 text-sm text-muted-foreground"><MailCheck className="size-4 shrink-0" /><span className="truncate">{user.email}</span></div>
              {passwordEmailSent && <p role="status" className="mt-3 rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-foreground">Link enviado. Confira sua caixa de entrada e também a pasta de spam. O link abrirá a tela para cadastrar uma nova senha.</p>}
              <Button type="button" variant="outline" className="mt-4" disabled={sendPasswordReset.isPending || !user.email} onClick={() => sendPasswordReset.mutate()}>
                <MailCheck className="size-4" />
                {sendPasswordReset.isPending ? "Enviando e-mail…" : passwordEmailSent ? "Enviar outro link" : "Alterar senha por e-mail"}
              </Button>
            </div>
          </div>
        </section>
      </section>
    </div>
  );
}
