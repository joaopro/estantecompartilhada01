import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { BookOpen, ClipboardList, LogOut, UserRound, Users, ShieldCheck, BarChart3, Settings } from "lucide-react";

import { Logo, LogoMark } from "@/components/logo";
import { NotificationBell } from "@/components/notification-bell";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { profileQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { returnTo: `${location.pathname}${location.searchStr}` } });
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
  component: AppShell,
});

const NAV = [
  { to: "/estante", label: "Minha estante", icon: BookOpen },
  { to: "/grupos", label: "Grupos", icon: Users },
  { to: "/emprestimos", label: "Empréstimos", icon: ClipboardList },
  { to: "/estatisticas", label: "Estatísticas", icon: BarChart3 },
] as const;

function AppShell() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: profile } = useQuery(profileQuery(user.id));
  useEffect(() => {
    void supabase.rpc("generate_loan_due_reminders").then(({ error }) => {
      if (!error) void queryClient.invalidateQueries({ queryKey: ["notifications", user.id] });
    });
  }, [queryClient, user.id]);
  const { data: isPlatformAdmin } = useQuery({
    queryKey: ["platform-admin-role", user.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return Boolean(data);
    },
  });

  const navigation = isPlatformAdmin
    ? [...NAV, { to: "/admin" as const, label: "Admin", icon: ShieldCheck }]
    : NAV;

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }


  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-3 sm:px-5 lg:px-7">
          <Link to="/estante" aria-label="Estante, minha estante" className="shrink-0">
            <span className="hidden sm:inline-flex"><Logo className="[&>svg]:size-7 [&>span]:text-lg" /></span>
            <span className="sm:hidden"><LogoMark className="size-7" /></span>
          </Link>

          <nav aria-label="Principal" className="hidden flex-1 items-center justify-center gap-1 md:flex">
            {navigation.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-muted-foreground transition-all duration-200 hover:bg-accent/70 hover:text-foreground"
                activeProps={{ className: "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground" }}
              >
                <item.icon className="size-3.5 opacity-75" aria-hidden="true" />
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <NotificationBell userId={user.id} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-9 rounded-full p-0" aria-label="Abrir perfil">
                  <Avatar className="size-8 border border-border">
                    <AvatarImage src={profile?.avatar_url ?? undefined} alt="" />
                    <AvatarFallback className="bg-primary/10 text-primary"><UserRound className="size-4" /></AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem asChild>
                  <Link to="/perfil"><Settings className="size-4" /> Ajustes do perfil</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/estatisticas"><BarChart3 className="size-4" /> Estatísticas</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void handleSignOut()}>
                  <LogOut className="size-4" /> Sair da conta
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="app-main mx-auto min-h-[calc(100vh-56px)] max-w-7xl px-3 py-5 sm:px-6 sm:py-7 lg:px-8">
        <Outlet />
        <footer className="mt-12 border-t border-border/70 py-5 text-center">
          <p className="font-display text-sm italic text-muted-foreground">
            “Um livro é um jardim que se carrega no bolso.”
          </p>
          <p className="mt-1.5 text-[10px] font-semibold tracking-[0.2em] text-muted-foreground/70 uppercase">
            Estante · biblioteca compartilhada
          </p>
        </footer>
      </main>

      <nav
        aria-label="Principal"
        className={`fixed inset-x-0 bottom-0 z-30 grid ${isPlatformAdmin ? "grid-cols-5" : "grid-cols-4"} border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_-22px_rgba(38,30,20,0.65)] backdrop-blur-xl md:hidden`}
      >
        {navigation.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold text-muted-foreground transition-colors"
            activeProps={{ className: "text-primary" }}
          >
            <item.icon className="size-[18px]" aria-hidden="true" />
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
