import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Camera, UserRound, LockKeyhole, MailCheck, Phone, Pencil } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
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


const PHONE_COUNTRIES = [
  { code: "BR", name: "Brasil", dial: "55", flag: "🇧🇷" },
  { code: "US", name: "Estados Unidos", dial: "1", flag: "🇺🇸" },
  { code: "CA", name: "Canadá", dial: "1", flag: "🇨🇦" },
  { code: "PT", name: "Portugal", dial: "351", flag: "🇵🇹" },
  { code: "GB", name: "Reino Unido", dial: "44", flag: "🇬🇧" },
  { code: "ES", name: "Espanha", dial: "34", flag: "🇪🇸" },
  { code: "FR", name: "França", dial: "33", flag: "🇫🇷" },
  { code: "DE", name: "Alemanha", dial: "49", flag: "🇩🇪" },
  { code: "IT", name: "Itália", dial: "39", flag: "🇮🇹" },
  { code: "AR", name: "Argentina", dial: "54", flag: "🇦🇷" },
  { code: "CL", name: "Chile", dial: "56", flag: "🇨🇱" },
  { code: "UY", name: "Uruguai", dial: "598", flag: "🇺🇾" },
  { code: "PY", name: "Paraguai", dial: "595", flag: "🇵🇾" },
  { code: "MX", name: "México", dial: "52", flag: "🇲🇽" },
  { code: "JP", name: "Japão", dial: "81", flag: "🇯🇵" },
] as const;

function parseStoredPhone(value: string | null | undefined) {
  const digits = (value ?? "").replace(/\D/g, "");
  const country = [...PHONE_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length)
    .find((item) => digits.startsWith(item.dial) && digits.length > item.dial.length);
  if (!country) return { countryCode: "BR", national: digits.startsWith("55") ? digits.slice(2) : digits };
  return { countryCode: country.code, national: digits.slice(country.dial.length) };
}

function formatNationalPhone(value: string, countryCode: string) {
  const digits = value.replace(/\D/g, "").slice(0, countryCode === "BR" ? 11 : 15);
  if (countryCode === "BR") {
    if (digits.length <= 2) return digits;
    const area = digits.slice(0, 2);
    const rest = digits.slice(2);
    return rest.length <= 8
      ? `(${area}) ${rest.slice(0, 4)}${rest.length > 4 ? "-" + rest.slice(4) : ""}`
      : `(${area}) ${rest.slice(0, 5)}${rest.length > 5 ? "-" + rest.slice(5) : ""}`;
  }
  if (countryCode === "US" || countryCode === "CA") {
    return digits.length <= 3 ? digits : digits.length <= 6
      ? `(${digits.slice(0, 3)}) ${digits.slice(3)}`
      : `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
  }
  if (countryCode === "PT") return digits.replace(/^(\d{3})(\d{0,3})(\d{0,3}).*/, (_, a, b, d) => [a, b, d].filter(Boolean).join(" "));
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
}

async function cropSquareImage(file: File, zoom: number, offsetX: number, offsetY: number) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Não foi possível abrir esta imagem."));
    });
    const size = 640;
    const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight) * zoom;
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const x = (size - width) / 2 + (offsetX / 100) * (width - size) / 2;
    const y = (size - height) / 2 + (offsetY / 100) * (height - size) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a imagem.");
    context.drawImage(image, x, y, width, height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Falha ao preparar a imagem.")), "image/jpeg", 0.9)
    );
    return new File([blob], "avatar.jpg", { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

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
  const initialPhone = parseStoredPhone(profile?.whatsapp);
  const [phoneCountry, setPhoneCountry] = useState(initialPhone.countryCode);
  const [phoneNational, setPhoneNational] = useState(initialPhone.national);
  const whatsapp = formatNationalPhone(phoneNational, phoneCountry);
  const phoneAreaCode = phoneCountry === "BR" ? phoneNational.slice(0, 2) : "";
  const phoneLocalNumber = phoneCountry === "BR" ? phoneNational.slice(2) : phoneNational;
  const selectedCountry = PHONE_COUNTRIES.find((country) => country.code === phoneCountry) ?? PHONE_COUNTRIES[0];
  const [pendingAvatar, setPendingAvatar] = useState<File | null>(null);
  const [avatarEditLoading, setAvatarEditLoading] = useState(false);
  const pendingAvatarUrl = useMemo(() => pendingAvatar ? URL.createObjectURL(pendingAvatar) : null, [pendingAvatar]);
  useEffect(() => () => { if (pendingAvatarUrl) URL.revokeObjectURL(pendingAvatarUrl); }, [pendingAvatarUrl]);
  const [cropZoom, setCropZoom] = useState([1]);
  const [cropX, setCropX] = useState([0]);
  const [cropY, setCropY] = useState([0]);
  const dragStart = useRef<{ x: number; y: number; cropX: number; cropY: number } | null>(null);
  const [email, setEmail] = useState(user.email ?? "");
  const [passwordEmailSent, setPasswordEmailSent] = useState(false);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("profiles")
        .update({ display_name: name.trim(), whatsapp: phoneNational.trim() ? `+${selectedCountry.dial}${phoneNational.replace(/\D/g, "")}` : null }).eq("id", user.id);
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
    mutationFn: async ({ file, originalFile }: { file: File; originalFile?: File }) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error("Use uma imagem JPG, PNG ou WebP.");
      }
      if (file.size > 2 * 1024 * 1024) throw new Error("A imagem deve ter no máximo 2 MB.");
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      if (originalFile) {
        const sourcePath = `${user.id}/avatar-source.${extension}`;
        const { error: sourceError } = await supabase.storage.from("avatars").upload(sourcePath, originalFile, { upsert: true, contentType: originalFile.type, cacheControl: "3600" });
        if (sourceError) throw sourceError;
      }
      const path = `${user.id}/avatar.jpg`;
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
      const paths = (files ?? []).filter((file) => file.name.startsWith("avatar.") || file.name.startsWith("avatar-source."))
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

  async function openCurrentAvatarEditor() {
    if (!profile?.avatar_url) return;
    setAvatarEditLoading(true);
    try {
      const { data: storedFiles, error: listError } = await supabase.storage.from("avatars").list(user.id);
      if (listError) throw listError;
      const source = (storedFiles ?? []).find((item) => item.name.startsWith("avatar-source."));
      let file: File;
      if (source) {
        const { data, error } = await supabase.storage.from("avatars").download(`${user.id}/${source.name}`);
        if (error) throw error;
        file = new File([data], source.name, { type: data.type || "image/jpeg" });
      } else {
        const response = await fetch(profile.avatar_url);
        if (!response.ok) throw new Error("Não foi possível carregar a foto atual.");
        const blob = await response.blob();
        file = new File([blob], "avatar-atual.jpg", { type: blob.type || "image/jpeg" });
      }
      setPendingAvatar(file);
      setCropZoom([1]); setCropX([0]); setCropY([0]);
    } catch (error) {
      toast.error(friendlyError(error));
    } finally {
      setAvatarEditLoading(false);
    }
  }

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
              if (file) { setPendingAvatar(file); setCropZoom([1]); setCropX([0]); setCropY([0]); }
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
              {profile?.avatar_url && <Button type="button" size="sm" variant="outline" disabled={avatarEditLoading || uploadAvatar.isPending} onClick={() => void openCurrentAvatarEditor()}><Pencil className="size-4" /> {avatarEditLoading ? "Abrindo…" : "Ajustar foto"}</Button>}
              {profile?.avatar_url && <Button type="button" size="sm" variant="ghost" disabled={removeAvatar.isPending} onClick={() => removeAvatar.mutate()}>Remover</Button>}
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">JPG, PNG ou WebP · até 2 MB · ajuste o enquadramento antes de salvar</p>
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
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_76px_minmax(0,1.2fr)]">
              <div className="min-w-0 space-y-1">
                <Label htmlFor="profile-phone-country" className="text-xs">País</Label>
                <select id="profile-phone-country" value={phoneCountry} onChange={(e) => { setPhoneCountry(e.target.value); setPhoneNational(""); }} className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring sm:px-3">
                  {PHONE_COUNTRIES.map((country) => <option key={country.code} value={country.code}>{country.flag} {country.name}</option>)}
                </select>
              </div>
              <div className="min-w-0 space-y-1">
                <Label className="text-xs">Código</Label>
                <div className="flex h-10 items-center justify-center rounded-md border border-input bg-muted/50 px-3 text-sm font-semibold text-muted-foreground" aria-label={`Código internacional +${selectedCountry.dial}`}>+{selectedCountry.dial}</div>
              </div>
              {phoneCountry === "BR" ? <>
                <div className="min-w-0 space-y-1">
                  <Label htmlFor="profile-phone-ddd" className="text-xs">DDD</Label>
                  <Input id="profile-phone-ddd" className="h-10 w-full" value={phoneAreaCode} onChange={(e) => setPhoneNational((e.target.value.replace(/\D/g, "").slice(0, 2)) + phoneLocalNumber)} placeholder="43" maxLength={2} inputMode="numeric" />
                </div>
                <div className="min-w-0 space-y-1">
                  <Label htmlFor="profile-whatsapp" className="text-xs">Número</Label>
                  <div className="relative"><Phone className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input id="profile-whatsapp" className="h-10 pl-9" value={formatNationalPhone(phoneLocalNumber, "BR").replace(/^\(\d{0,2}\)\s*/, "")} onChange={(e) => setPhoneNational(phoneAreaCode + e.target.value.replace(/\D/g, "").slice(0, 9))} placeholder="99999-9999" maxLength={10} inputMode="tel" /></div>
                </div>
              </> : <div className="col-span-2 min-w-0 space-y-1 sm:col-span-1">
                <Label htmlFor="profile-whatsapp" className="text-xs">Número com DDD</Label>
                <div className="relative"><Phone className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input id="profile-whatsapp" className="h-10 pl-9" value={whatsapp} onChange={(e) => setPhoneNational(e.target.value.replace(/\D/g, ""))} placeholder="Número de telefone" maxLength={24} inputMode="tel" /></div>
              </div>}
            </div>
            <p className="text-xs text-muted-foreground">Selecione o país, confira o código internacional e informe o DDD junto com o número. O formato é ajustado automaticamente.</p>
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

      <Dialog open={Boolean(pendingAvatar)} onOpenChange={(open) => { if (!open) setPendingAvatar(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Ajustar fotografia</DialogTitle>
            <DialogDescription>Arraste a foto para enquadrar e use o controle para aproximar. É só isso.</DialogDescription>
          </DialogHeader>
          {pendingAvatar && <div
            className="relative mx-auto size-64 touch-none select-none overflow-hidden rounded-full border-4 border-card bg-muted shadow-inner cursor-grab active:cursor-grabbing"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              dragStart.current = { x: event.clientX, y: event.clientY, cropX: cropX[0], cropY: cropY[0] };
            }}
            onPointerMove={(event) => {
              if (!dragStart.current) return;
              const start = dragStart.current;
              const sensitivity = 100 / (320 * Math.max(cropZoom[0] - 1, 0.25));
              setCropX([Math.max(-100, Math.min(100, start.cropX + (event.clientX - start.x) * sensitivity))]);
              setCropY([Math.max(-100, Math.min(100, start.cropY + (event.clientY - start.y) * sensitivity))]);
            }}
            onPointerUp={() => { dragStart.current = null; }}
            onPointerCancel={() => { dragStart.current = null; }}
            onLostPointerCapture={() => { dragStart.current = null; }}
          >
            <img
              src={pendingAvatarUrl ?? undefined}
              alt="Prévia do enquadramento"
              draggable={false}
              className="size-full pointer-events-none object-cover"
              style={{ transform: `translate(${cropX[0] * (cropZoom[0] - 1) / 2}%, ${cropY[0] * (cropZoom[0] - 1) / 2}%) scale(${cropZoom[0]})` }}
            />
            <span className="pointer-events-none absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white">Arraste para ajustar</span>
          </div>}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm"><Label>Zoom</Label><span className="text-muted-foreground">{cropZoom[0].toFixed(1)}×</span></div>
            <Slider min={1} max={3} step={0.05} value={cropZoom} onValueChange={setCropZoom} />
            <div className="flex justify-end">
              <Button type="button" variant="ghost" size="sm" onClick={() => { setCropZoom([1]); setCropX([0]); setCropY([0]); }}>Centralizar</Button>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingAvatar(null)}>Cancelar</Button>
            <Button type="button" disabled={uploadAvatar.isPending} onClick={async () => {
              if (!pendingAvatar) return;
              try {
                const cropped = await cropSquareImage(pendingAvatar, cropZoom[0], cropX[0], cropY[0]);
                const isOriginalUpload = pendingAvatar.name !== "avatar-atual.jpg" && !pendingAvatar.name.startsWith("avatar-source.");
                await uploadAvatar.mutateAsync({ file: cropped, originalFile: isOriginalUpload ? pendingAvatar : undefined });
                setPendingAvatar(null);
              } catch (error) {
                toast.error(error instanceof Error ? error.message : "Não foi possível ajustar a imagem.");
              }
            }}>{uploadAvatar.isPending ? "Salvando…" : "Salvar fotografia"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
