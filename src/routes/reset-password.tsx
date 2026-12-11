import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { friendlyAuthError } from "@/lib/errors";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/reset-password")({
  head: () => pageHead("Nova senha — Estante", "Crie uma nova senha para a sua conta na Estante."),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const recoveryLink =
      window.location.hash.includes("type=recovery") ||
      new URLSearchParams(window.location.search).has("code");
    void supabase.auth.getSession().then(({ data, error }) => {
      setReady(Boolean(recoveryLink && data.session && !error));
    });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error(friendlyAuthError(error.message));
      return;
    }
    toast.success("Senha alterada.");
    await navigate({ to: "/estante", replace: true });
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" aria-label="Estante, página inicial">
        <Logo />
      </Link>
      <div className="mt-8 w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-semibold">Criar nova senha</h1>
        {ready === false ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Este link não vale mais. Peça um novo em{" "}
            <Link to="/auth" className="font-medium text-primary hover:underline">
              Entrar → Esqueci a senha
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={busy || ready === null}>
              Salvar nova senha
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
