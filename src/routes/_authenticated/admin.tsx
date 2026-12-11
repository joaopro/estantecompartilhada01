import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ClipboardList, LibraryBig, MessageSquareText, Users, Bell } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute('/_authenticated/admin')({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: '/auth' });
  },
  component: AdminDashboard,
});

const metrics = [
  { key: 'users', label: 'Leitores cadastrados', icon: Users },
  { key: 'books', label: 'Livros catalogados', icon: BookOpen },
  { key: 'groups', label: 'Grupos criados', icon: LibraryBig },
  { key: 'loans', label: 'Empréstimos', icon: ClipboardList },
  { key: 'reviews', label: 'Resenhas publicadas', icon: MessageSquareText },
  { key: 'notifications', label: 'Notificações', icon: Bell },
] as const;

function AdminDashboard() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['platform-admin-stats'],
    queryFn: async () => {
      const { data: role, error: roleError } = await supabase
        .from('platform_admins').select('user_id').maybeSingle();
      if (roleError) throw roleError;
      if (!role) throw new Error('Esta conta não possui permissão de superadministrador.');
      const { data: stats, error: statsError } = await supabase.rpc('platform_admin_stats');
      if (statsError) throw statsError;
      return stats as Record<string, number>;
    },
    retry: false,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm"><Link to="/estante"><ArrowLeft className="mr-2 size-4" /> Voltar à estante</Link></Button>
        <Badge variant="secondary" className="border border-primary/20 bg-primary/10 text-primary">Acesso administrativo</Badge>
      </div>
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Estante compartilhada · administração</p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">Painel do superadministrador</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Visão geral da comunidade e da atividade da plataforma.</p>
      </section>
      {isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Carregando indicadores…</p> : null}
      {error ? <Card><CardContent className="p-6 text-sm text-destructive">{error.message}</CardContent></Card> : null}
      {data ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {metrics.map(({ key, label, icon: Icon }) => (
          <Card key={key} className="border-border/80 bg-card shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
              <Icon className="size-4 text-primary" />
            </CardHeader>
            <CardContent><p className="font-display text-3xl font-semibold tabular-nums">{(data[key] ?? 0).toLocaleString('pt-BR')}</p></CardContent>
          </Card>
        ))}
      </div> : null}
      <p className="text-xs text-muted-foreground">Os indicadores são totais agregados. Este painel não exibe dados pessoais nem permite alterar contas.</p>
    </div>
  );
}