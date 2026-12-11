import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { BookOpen, ClipboardList, LogOut, UserRound, Users } from "lucide-react";

import { Logo } from "@/components/logo";
import { NotificationBell } from "@/components/notification-bell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
  component: AppShell,
});

const NAV = [
  { to: "/estante", label: "Minha estante", icon: BookOpen },
  { to: "/grupos", label: "Grupos", icon: Users },
  { to: "/emprestimos", label: "Empréstimos", icon: ClipboardList },
  { to: "/perfil", label: "Perfil", icon: UserRound },
] as const;

function AppShell() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-border/80 bg-card/90 shadow-[0_5px_24px_-20px_rgba(38,30,20,0.55)] backdrop-blur-xl">
        <div className="mx-auto flex min-h-[76px] max-w-7xl items-center gap-7 px-4 sm:px-6 lg:px-8">
          <Link to="/estante" aria-label="Estante, minha estante" className="shrink-0">
            <div className="flex flex-col">
              <Logo />
              <span className="ml-10 -mt-1 text-[9px] font-semibold tracking-[0.24em] text-muted-foreground uppercase">
                biblioteca compartilhada
              </span>
            </div>
          </Link>

          <nav aria-label="Principal" className="hidden flex-1 items-center justify-center gap-1 md:flex">
            {NAV.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold text-muted-foreground transition-all duration-200 hover:bg-accent/70 hover:text-foreground"
                activeProps={{ className: "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground" }}
              >
                <item.icon className="size-4 opacity-75" aria-hidden="true" />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <NotificationBell userId={user.id} />
            <Button
              variant="ghost"
              size="sm"
              className="gap-2 rounded-full text-muted-foreground hover:text-foreground"
              onClick={() => void handleSignOut()}
            >
              <LogOut className="size-4" /> <span className="hidden sm:inline">Sair</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto min-h-[calc(100vh-76px)] max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <Outlet />
        <footer className="mt-16 border-t border-border/70 py-6 text-center">
          <p className="font-display text-sm italic text-muted-foreground">
            “Um livro é um jardim que se carrega no bolso.”
          </p>
          <p className="mt-2 text-[10px] font-semibold tracking-[0.2em] text-muted-foreground/70 uppercase">
            Estante · biblioteca compartilhada
          </p>
        </footer>
      </main>

      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_-22px_rgba(38,30,20,0.65)] backdrop-blur-xl md:hidden"
      >
        {NAV.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex flex-col items-center gap-1.5 py-3 text-[10px] font-semibold text-muted-foreground transition-colors"
            activeProps={{ className: "text-primary" }}
          >
            <item.icon className="size-[19px]" aria-hidden="true" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
