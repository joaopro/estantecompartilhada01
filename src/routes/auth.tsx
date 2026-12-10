import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import { AuthForm } from "@/components/auth-form";
import { Logo } from "@/components/logo";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/auth")({
  head: () =>
    pageHead("Entrar — Estante", "Entre ou crie a sua conta para montar e compartilhar a sua estante."),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();

  // Google sign-in and e-mail confirmation return here; move on once the session exists.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/estante", replace: true });
    });
  }, [navigate]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" aria-label="Estante, página inicial">
        <Logo />
      </Link>
      <AuthForm className="mt-8 w-full max-w-sm" />
    </main>
  );
}
