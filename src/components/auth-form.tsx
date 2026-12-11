import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { friendlyAuthError } from "@/lib/errors";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup" | "forgot";

function GoogleLogo() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      aria-hidden="true"
      style={{ width: 18, height: 18 }}
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

const TITLES: Record<Mode, string> = {
  signin: "Entrar na Estante",
  signup: "Criar a sua conta",
  forgot: "Recuperar a senha",
};

export function AuthForm({ className, returnTo = "/estante" }: { className?: string; returnTo?: string }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)));
  }, []);

  const safeReturnTo = returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/estante";
  const goToApp = () => { window.location.replace(safeReturnTo); };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) return void toast.error(friendlyAuthError(error.message));
        await goToApp();
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth?returnTo=${encodeURIComponent(safeReturnTo)}`,
            data: { display_name: name.trim() },
          },
        });
        if (error) return void toast.error(friendlyAuthError(error.message));
        if (data.session) await goToApp();
        else setNotice("Enviamos um link de confirmação para o seu e-mail. Abra-o para entrar.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) return void toast.error(friendlyAuthError(error.message));
        setNotice("Se este e-mail tiver conta, você vai receber um link para criar uma nova senha.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: `${window.location.origin}/auth?returnTo=${encodeURIComponent(safeReturnTo)}`,
      });
      if (result.error) {
        toast.error("Não foi possível entrar com o Google. Tente de novo.");
        return;
      }
      if (result.redirected) return;
      await goToApp();
    } finally {
      setBusy(false);
    }
  }

  if (signedIn) {
    return (
      <div className={cn("rounded-xl border bg-card p-6 shadow-sm", className)}>
        <h2 className="text-2xl font-semibold">Você já entrou</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A sua estante está esperando por você.
        </p>
        <Button className="mt-5 w-full" size="lg" onClick={() => void goToApp()}>
          Abrir a minha estante
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("rounded-xl border bg-card p-6 shadow-sm", className)}>
      <h2 className="text-2xl font-semibold">{TITLES[mode]}</h2>

      {mode !== "forgot" && (
        <>
          {/* Google's branding rules fix these colors; they are not app tokens. */}
          <button
            type="button"
            onClick={() => void handleGoogle()}
            disabled={busy}
            className="mt-5 flex h-10 w-full cursor-pointer items-center justify-center rounded-md border border-[#747775] bg-[#FFFFFF] pr-3 pl-3 font-google text-sm leading-5 font-medium text-[#1F1F1F] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <GoogleLogo />
            <span className="ml-2.5">Continuar com o Google</span>
          </button>
          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            ou com e-mail
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className={cn("space-y-4", mode === "forgot" && "mt-5")}>
        {mode === "signup" && (
          <div className="space-y-1.5">
            <Label htmlFor="auth-name">Seu nome</Label>
            <Input
              id="auth-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              maxLength={80}
              required
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="auth-email">E-mail</Label>
          <Input
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </div>
        {mode !== "forgot" && (
          <div className="space-y-1.5">
            <Label htmlFor="auth-password">Senha</Label>
            <Input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              minLength={8}
              required
            />
          </div>
        )}

        {notice && (
          <p role="status" className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
            {notice}
          </p>
        )}

        <Button type="submit" className="w-full" size="lg" disabled={busy}>
          {mode === "signin" ? "Entrar" : mode === "signup" ? "Criar conta" : "Enviar link"}
        </Button>
      </form>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        {mode === "signin" ? (
          <>
            <button type="button" className="cursor-pointer font-medium text-primary hover:underline" onClick={() => { setMode("signup"); setNotice(null); }}>
              Criar uma conta
            </button>
            <button type="button" className="cursor-pointer text-muted-foreground hover:underline" onClick={() => { setMode("forgot"); setNotice(null); }}>
              Esqueci a senha
            </button>
          </>
        ) : (
          <button type="button" className="cursor-pointer font-medium text-primary hover:underline" onClick={() => { setMode("signin"); setNotice(null); }}>
            Já tenho conta
          </button>
        )}
      </div>
    </div>
  );
}
