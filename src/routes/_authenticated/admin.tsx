import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ClipboardList, LibraryBig, MessageSquareText, Users, Bell, Search, Trash2, ShieldCheck, RefreshCw, Pencil, Download, BarChart3, ScrollText, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute('/_authenticated/admin')({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: '/auth' });
  },
  component: AdminDashboard,
});

type AdminData = {
  users: Array<{id:string;email:string|null;created_at:string;display_name:string;whatsapp:string|null;avatar_url:string|null;books_count:number;groups_count:number;is_admin:boolean}>;
  groups: Array<{id:string;name:string;description:string;creator_name:string;members_count:number;books_count:number;members:Array<{user_id:string;display_name:string;email:string|null;role:string}>}>;
  books: Array<{id:string;title:string;authors:string;category:string|null;owner_name:string;owner_email:string|null;lendable:boolean;is_lent:boolean}>;
  loans: Array<{id:string;status:string;book_title:string;owner_name:string;borrower_name:string}>;
  reviews: Array<{id:string;title:string;body:string;rating:number;group_name:string;reviewer_name:string}>;
  notifications:number;
  totals:{users:number;groups:number;books:number;loans:number;reviews:number};
};

function AdminDashboard() {
  const qc = useQueryClient();
  const [search,setSearch] = useState("");
  const [page,setPage] = useState(1);
  const pageSize = 20;
  const { data: authData } = useQuery({ queryKey: ["current-auth-user"], queryFn: async () => { const { data, error } = await supabase.auth.getUser(); if (error) throw error; return data.user; } });
  const {data,isLoading,error,refetch} = useQuery({
    queryKey:["platform-admin-overview-page", authData?.id, page, search],
    enabled: Boolean(authData?.id),
    queryFn:async()=>{
      const {data:role,error:re}=await supabase.from("platform_admins").select("user_id").eq("user_id", authData?.id ?? "").maybeSingle();
      if(re) throw re;
      if(!role) throw new Error("Esta conta não possui permissão de superadministrador.");
      const {data,error}=await supabase.rpc("platform_admin_overview_page", { p_page: page, p_page_size: pageSize, p_search: search.trim() });
      if(error) throw error;
      return data as unknown as AdminData;
    },retry:false
  });
  const globalStatsQuery = useQuery({
    queryKey: ["platform-admin-global-stats"],
    queryFn: async () => { const { data, error } = await supabase.rpc("platform_admin_global_stats"); if (error) throw error; return data as unknown as Record<string, number>; },
    retry: false,
  });
  const [analyticsPeriod, setAnalyticsPeriod] = useState<30 | 90 | 365 | 3650>(365);
  const analyticsQuery = useQuery({
    queryKey: ["platform-admin-analytics", analyticsPeriod],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("platform_admin_analytics", { p_days: analyticsPeriod });
      if (error) throw error;
      return data as unknown as { timeline: Array<{month:string;users:number;books:number;loans:number;reviews:number}>; loan_status:Array<{status:string;total:number}>; book_categories:Array<{category:string;total:number}>; group_activity:Array<{group:string;members:number;books:number}> };
    },
    retry: false,
  });
  const auditQuery = useQuery({
    queryKey: ["platform-admin-audit"],
    queryFn: async () => { const { data, error } = await supabase.rpc("platform_admin_recent_audit", { p_limit: 100 }); if (error) throw error; return (data ?? []) as unknown as Array<{id:number;actor_name:string;action:string;table_name:string;record_id:string|null;created_at:string}>; },
    retry: false,
  });
  const discussionsQuery = useQuery({
    queryKey: ["platform-admin-discussions"],
    queryFn: async () => { const { data, error } = await supabase.rpc("platform_admin_recent_discussions", { p_limit: 100 }); if (error) throw error; return (data ?? []) as unknown as Array<{id:string;content:string;created_at:string;group_name:string;book_title:string;author_name:string}>; },
    retry: false,
  });
  async function exportSectionCsv(section: "groups" | "books" | "loans" | "reviews", label: string) {
    try {
      const rows: Record<string, unknown>[] = [];
      for (let p = 1; p <= 100; p += 1) {
        const { data: pageData, error: pageError } = await supabase.rpc("platform_admin_overview_page", { p_page: p, p_page_size: 50, p_search: search.trim() });
        if (pageError) throw pageError;
        const batch = ((pageData as unknown as AdminData)[section] ?? []) as unknown as Record<string, unknown>[];
        rows.push(...batch);
        if (batch.length < 50) break;
      }
      if (!rows.length) return toast.info("Não há registros para exportar.");
      const fields = [...new Set(rows.flatMap(row => Object.keys(row)))];
      const quote = (value: unknown) => '"' + String(typeof value === "object" && value !== null ? JSON.stringify(value) : value ?? "").replaceAll('"','""') + '"';
      const csv = [fields.join(";"), ...rows.map(row => fields.map(field => quote(row[field])).join(";"))].join("\\r\\n");
      const url = URL.createObjectURL(new Blob(["\\uFEFF",csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url; link.download = label + "-estante-compartilhada.csv"; link.click(); URL.revokeObjectURL(url);
      toast.success(rows.length + " registros exportados.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível exportar os dados."); }
  }
  async function exportUsersCsv() {
    try {
      const rows: AdminData["users"] = [];
      for (let p = 1; p <= 100; p += 1) {
        const { data: pageData, error: pageError } = await supabase.rpc("platform_admin_overview_page", { p_page: p, p_page_size: 50, p_search: search.trim() });
        if (pageError) throw pageError;
        const batch = (pageData as unknown as AdminData).users ?? [];
        rows.push(...batch);
        if (batch.length < 50) break;
      }
      const fields = ["id","display_name","email","whatsapp","created_at","books_count","groups_count","is_admin"] as const;
      const quote = (value: unknown) => '"' + String(value ?? "").replaceAll('"','""') + '"';
      const csv = [fields.join(";"), ...rows.map(row => fields.map(field => quote(row[field])).join(";"))].join("\\r\\n");
      const url = URL.createObjectURL(new Blob(["\\uFEFF",csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a"); link.href = url; link.download = "membros-estante-compartilhada.csv"; link.click(); URL.revokeObjectURL(url);
      toast.success(rows.length + " perfis exportados.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível exportar os perfis."); }
  }
  const mutation=useMutation({
    mutationFn:async(v:{action:string;id:string;payload?:Record<string,string>})=>{
      const {error}=await supabase.rpc("platform_admin_action",{p_action:v.action,p_id:v.id,p_payload:v.payload??{}});
      if(error) throw error;
    },
    onSuccess:async()=>{toast.success("Alteração realizada.");await qc.invalidateQueries({queryKey:["platform-admin-overview-page"]});await qc.invalidateQueries({queryKey:["platform-admin-audit"]});},
    onError:e=>toast.error(e.message)
  });
  const run=(action:string,id:string,payload?:Record<string,string>,confirmation?:string)=>{
    if(confirmation && !window.confirm(confirmation)) return;
    mutation.mutate({action,id,payload});
  };
  const q=search.toLocaleLowerCase("pt-BR");
  const matches=(s:string)=>s.toLocaleLowerCase("pt-BR").includes(q);
  const stats=data?[
    ["Leitores",data.totals.users,Users],["Livros",data.totals.books,BookOpen],
    ["Grupos",data.totals.groups,LibraryBig],["Empréstimos",data.totals.loans,ClipboardList],
    ["Resenhas",data.totals.reviews,MessageSquareText],["Notificações",data.notifications,Bell]
  ] as const:[];
  return <div className="mx-auto max-w-6xl space-y-7">
    <div className="flex items-center justify-between"><Button asChild variant="ghost" size="sm"><Link to="/estante"><ArrowLeft className="mr-2 size-4"/>Voltar à estante</Link></Button><Badge><ShieldCheck className="mr-1 size-3"/>Superadministrador</Badge></div>
    <section className="rounded-2xl border bg-card p-6 shadow-sm sm:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Estante compartilhada · administração</p><h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Central de administração</h1><p className="mt-2 text-sm text-muted-foreground">Gestão global de membros, grupos, catálogo e atividade.</p></div><Button variant="outline" size="sm" onClick={()=>void refetch()}><RefreshCw className="mr-2 size-4"/>Atualizar</Button></div></section>
    {isLoading&&<p className="py-10 text-center text-sm text-muted-foreground">Carregando dados administrativos…</p>}
    {error&&<Card><CardContent className="p-6 text-sm text-destructive">{error.message}</CardContent></Card>}
    {data&&<>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{stats.map(([label,value,Icon])=><Card key={label}><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm text-muted-foreground">{label}</CardTitle><Icon className="size-4 text-primary"/></CardHeader><CardContent><p className="font-display text-3xl font-semibold">{value.toLocaleString("pt-BR")}</p></CardContent></Card>)}</div>
      <div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground"/><Input className="pl-9" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}} placeholder="Pesquisar membros, grupos, livros…"/></div>
      <Tabs defaultValue="members" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="members">Membros</TabsTrigger><TabsTrigger value="groups">Grupos</TabsTrigger><TabsTrigger value="books">Livros</TabsTrigger><TabsTrigger value="loans">Empréstimos</TabsTrigger><TabsTrigger value="reviews">Resenhas</TabsTrigger><TabsTrigger value="statistics">Estatísticas</TabsTrigger><TabsTrigger value="discussions">Moderação</TabsTrigger><TabsTrigger value="audit">Auditoria</TabsTrigger></TabsList><div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={()=>void exportUsersCsv()}>Membros CSV</Button><Button size="sm" variant="outline" onClick={()=>void exportSectionCsv("groups","grupos")}>Grupos CSV</Button><Button size="sm" variant="outline" onClick={()=>void exportSectionCsv("books","livros")}>Livros CSV</Button><Button size="sm" variant="outline" onClick={()=>void exportSectionCsv("loans","emprestimos")}>Empréstimos CSV</Button><Button size="sm" variant="outline" onClick={()=>void exportSectionCsv("reviews","resenhas")}>Resenhas CSV</Button></div></div>
        <TabsContent value="members" className="space-y-3">{data.users.filter(u=>matches([u.display_name,u.email??"",u.id].join(" "))).map(u=><Card key={u.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{u.display_name||"Sem nome"} {u.is_admin&&<Badge>Admin</Badge>}</p><p className="text-sm text-muted-foreground">{u.email}</p><p className="text-xs text-muted-foreground">WhatsApp: {u.whatsapp || "Não informado"}</p><p className="text-xs text-muted-foreground">{u.books_count} livros · {u.groups_count} grupos · {new Date(u.created_at).toLocaleDateString("pt-BR")}</p></div><Button size="sm" variant="outline" onClick={async()=>{const n=window.prompt("Nome de exibição:",u.display_name);if(n===null)return;const phone=window.prompt("WhatsApp com código do país (ex.: +5511999999999):",u.whatsapp??"");if(phone===null)return;const avatar=window.prompt("URL da foto de perfil (deixe vazio para remover):",u.avatar_url??"");if(avatar===null)return;const {error}=await supabase.rpc("platform_admin_update_profile",{p_user_id:u.id,p_display_name:n.trim(),p_whatsapp:phone.trim()||null,p_avatar_url:avatar.trim()||null});if(error){toast.error(error.message);return;}toast.success("Perfil atualizado.");await qc.invalidateQueries({queryKey:["platform-admin-overview-page"]});}}><Pencil className="mr-1 size-3"/>Editar perfil</Button></CardContent></Card>)}<p className="text-xs text-muted-foreground">Bloqueio, redefinição de autenticação e exclusão de contas exigem operação segura no serviço de autenticação; não são simulados pelo painel.</p></TabsContent>
        <TabsContent value="groups" className="space-y-3">{data.groups.filter(g=>matches([g.name,g.description,g.creator_name].join(" "))).map(g=><Card key={g.id}><CardContent className="space-y-3 p-4"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{g.name}</p><p className="text-sm text-muted-foreground">{g.description} · criado por {g.creator_name}</p><p className="text-xs text-muted-foreground">{g.members_count} membros · {g.books_count} livros</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>{const n=window.prompt("Nome do grupo:",g.name);if(n?.trim()){const d=window.prompt("Descrição:",g.description);run("update_group",g.id,{name:n.trim(),description:d??g.description});}}}><Pencil className="mr-1 size-3"/>Editar</Button><Button size="sm" variant="destructive" onClick={()=>run("delete_group",g.id,undefined,"Excluir o grupo "+g.name+"?") }><Trash2 className="size-3"/></Button></div></div><div className="divide-y rounded-lg border">{g.members.map(m=><div key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"><div><p className="text-sm font-medium">{m.display_name}</p><p className="text-xs text-muted-foreground">{m.email} · {m.role}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>run("set_group_role",g.id,{user_id:m.user_id,role:m.role==="moderator"?"member":"moderator"})}>{m.role==="moderator"?"Tornar membro":"Tornar moderador"}</Button><Button size="sm" variant="ghost" onClick={()=>run("remove_group_member",g.id,{user_id:m.user_id},"Remover este membro do grupo?")}><Trash2 className="size-3"/></Button></div></div>)}</div></CardContent></Card>)}</TabsContent>
        <TabsContent value="books" className="space-y-3">{data.books.filter(b=>matches([b.title,b.authors,b.owner_name,b.owner_email??""].join(" "))).map(b=><Card key={b.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{b.title}</p><p className="text-sm text-muted-foreground">{b.authors} · {b.owner_name} ({b.owner_email})</p><p className="text-xs text-muted-foreground">{b.category??"Sem categoria"} · {b.lendable?"Disponível":"Não disponível"}{b.is_lent?" · emprestado":""}</p></div><Button size="sm" variant="destructive" onClick={()=>run("delete_book",b.id,undefined,"Excluir este livro?") }><Trash2 className="mr-1 size-3"/>Excluir</Button></CardContent></Card>)}</TabsContent>
        <TabsContent value="loans" className="space-y-3">{data.loans.filter(l=>matches([l.book_title,l.owner_name,l.borrower_name,l.status].join(" "))).map(l=><Card key={l.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{l.book_title}</p><p className="text-sm text-muted-foreground">{l.owner_name} → {l.borrower_name}</p><Badge variant="outline">{l.status}</Badge></div><div className="flex flex-wrap gap-1">{(["pending","approved","rejected","returned","cancelled"] as const).map(s=><Button key={s} size="sm" variant="outline" disabled={l.status===s} onClick={()=>run("set_loan_status",l.id,{status:s})}>{({pending:"Pendente",approved:"Aprovado",rejected:"Recusado",returned:"Devolvido",cancelled:"Cancelado"})[s]}</Button>)}<Button size="sm" variant="destructive" onClick={()=>run("delete_loan",l.id,undefined,"Excluir este empréstimo?")}><Trash2 className="size-3"/></Button></div></CardContent></Card>)}</TabsContent>
        <TabsContent value="statistics" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2"><BarChart3 className="size-5 text-primary"/><h2 className="font-display text-xl font-semibold">Painel analítico da plataforma</h2></div><div className="flex flex-wrap gap-1">{([{v:30,l:"30 dias"},{v:90,l:"90 dias"},{v:365,l:"12 meses"},{v:3650,l:"Todo o histórico"}] as const).map(x=><Button key={x.v} size="sm" variant={analyticsPeriod===x.v?"default":"outline"} onClick={()=>setAnalyticsPeriod(x.v)}>{x.l}</Button>)}</div></div>
          {globalStatsQuery.isLoading ? <p className="text-sm text-muted-foreground">Carregando indicadores…</p> : globalStatsQuery.error ? <p className="text-sm text-destructive">{globalStatsQuery.error.message}</p> : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Object.entries(globalStatsQuery.data ?? {}).map(([key,value])=><Card key={key}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{({users:"Usuários",new_users_30d:"Novos usuários (30 dias)",books:"Livros cadastrados",books_30d:"Novos livros (30 dias)",groups:"Grupos",loans:"Empréstimos",active_loans:"Empréstimos ativos",pending_loans:"Pedidos pendentes",reviews:"Resenhas",discussions:"Comentários",audit_events:"Eventos auditados",avg_rating:"Média das avaliações"} as Record<string,string>)[key] ?? key}</p><p className="mt-1 font-display text-2xl font-semibold">{Number(value).toLocaleString("pt-BR")}</p></CardContent></Card>)}</div>}
          {analyticsQuery.isLoading ? <p className="py-6 text-center text-sm text-muted-foreground">Calculando séries históricas…</p> : analyticsQuery.error ? <p className="rounded-lg border border-destructive/30 p-4 text-sm text-destructive">{analyticsQuery.error.message}. Execute a migração 20261218000300_admin_interactive_analytics.sql.</p> : analyticsQuery.data && <>
            <Card><CardHeader><CardTitle className="font-display text-lg">Crescimento e atividade mensal</CardTitle><p className="text-sm text-muted-foreground">Novos cadastros, livros adicionados, empréstimos solicitados e resenhas criadas.</p></CardHeader><CardContent className="space-y-4">
              <div className="flex flex-wrap gap-4 text-xs text-muted-foreground"><span>■ Usuários</span><span>■ Livros</span><span>■ Empréstimos</span><span>■ Resenhas</span></div>
              {analyticsQuery.data.timeline.length===0 ? <p className="py-8 text-center text-sm text-muted-foreground">Sem registros no período.</p> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{analyticsQuery.data.timeline.map(row=>{const max=Math.max(1,row.users,row.books,row.loans,row.reviews);return <div key={row.month} className="rounded-lg border p-3"><p className="mb-3 text-center text-xs font-medium">{new Date(row.month+"-02T12:00:00").toLocaleDateString("pt-BR",{month:"short",year:"2-digit"})}</p><div className="flex h-32 items-end justify-center gap-1 border-b">{([[row.users,"bg-primary"],[row.books,"bg-blue-500"],[row.loans,"bg-amber-500"],[row.reviews,"bg-emerald-600"]] as const).map(([v,color],i)=><div key={i} title={String(v)} className={"w-3 rounded-t-sm "+color} style={{height:Math.max(v?3:0,v/max*100)+"%"}}/>)}</div><p className="mt-2 text-center text-[10px] text-muted-foreground">Total: {row.users+row.books+row.loans+row.reviews}</p></div>})}</div>}
            </CardContent></Card>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card><CardHeader><CardTitle className="font-display text-lg">Situação dos empréstimos</CardTitle></CardHeader><CardContent className="space-y-3">{analyticsQuery.data.loan_status.map(item=>{const total=analyticsQuery.data.loan_status.reduce((s,x)=>s+x.total,0)||1;return <div key={item.status}><div className="mb-1 flex justify-between text-sm"><span>{{pending:"Pendentes",approved:"Ativos",returned:"Devolvidos",rejected:"Recusados",cancelled:"Cancelados"}[item.status]??item.status}</span><strong>{item.total}</strong></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{width:(item.total/total*100)+"%"}}/></div></div>})}</CardContent></Card>
              <Card><CardHeader><CardTitle className="font-display text-lg">Categorias do catálogo</CardTitle></CardHeader><CardContent className="space-y-3">{analyticsQuery.data.book_categories.map(item=>{const max=Math.max(1,...analyticsQuery.data.book_categories.map(x=>x.total));return <div key={item.category}><div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate">{item.category}</span><strong>{item.total}</strong></div><div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-blue-600" style={{width:(item.total/max*100)+"%"}}/></div></div>})}</CardContent></Card>
            </div>
            <Card><CardHeader><CardTitle className="font-display text-lg">Grupos mais ativos</CardTitle><p className="text-sm text-muted-foreground">Participantes e livros disponíveis nas estantes dos membros.</p></CardHeader><CardContent className="space-y-3">{analyticsQuery.data.group_activity.map(g=><div key={g.group} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-0"><span className="font-medium">{g.group}</span><span className="text-sm text-muted-foreground">{g.members} membros · {g.books} livros</span></div>)}{analyticsQuery.data.group_activity.length===0&&<p className="text-sm text-muted-foreground">Nenhum grupo cadastrado.</p>}</CardContent></Card>
          </>}
        </TabsContent>
        <TabsContent value="discussions" className="space-y-3">
          <div className="flex items-center gap-2"><MessageCircle className="size-5 text-primary"/><h2 className="font-display text-xl font-semibold">Moderação de discussões</h2></div>
          {discussionsQuery.isLoading ? <p className="text-sm text-muted-foreground">Carregando comentários…</p> : discussionsQuery.error ? <p className="text-sm text-destructive">{discussionsQuery.error.message}</p> : (discussionsQuery.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma discussão registrada.</p> : discussionsQuery.data?.map(d=><Card key={d.id}><CardContent className="flex flex-wrap items-start justify-between gap-3 p-4"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{d.book_title} · {d.group_name}</p><p className="mt-1 whitespace-pre-wrap text-sm">{d.content}</p><p className="mt-2 text-xs text-muted-foreground">{d.author_name} · {new Date(d.created_at).toLocaleString("pt-BR")}</p></div><Button size="sm" variant="destructive" onClick={async()=>{if(!window.confirm("Remover este comentário e suas respostas?"))return;const {error}=await supabase.rpc("platform_admin_moderate_discussion",{p_discussion_id:d.id});if(error){toast.error(error.message);return;}toast.success("Comentário removido.");await qc.invalidateQueries({queryKey:["platform-admin-discussions"]});await qc.invalidateQueries({queryKey:["platform-admin-global-stats"]});}}>Remover</Button></CardContent></Card>)}
        </TabsContent>
        <TabsContent value="audit" className="space-y-3">
          <div className="flex items-center gap-2"><ScrollText className="size-5 text-primary"/><h2 className="font-display text-xl font-semibold">Registro de alterações administrativas</h2></div>
          {auditQuery.isLoading ? <p className="text-sm text-muted-foreground">Carregando auditoria…</p> : auditQuery.error ? <p className="text-sm text-destructive">{auditQuery.error.message}</p> : (auditQuery.data ?? []).map(a=><div key={a.id} className="flex flex-wrap justify-between gap-2 rounded-lg border bg-card p-3"><div><p className="text-sm font-medium">{a.actor_name} · {a.action} em {a.table_name}</p><p className="text-xs text-muted-foreground">Registro: {a.record_id ?? "—"}</p></div><time className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("pt-BR")}</time></div>)}
        </TabsContent>
        <TabsContent value="reviews" className="space-y-3">{data.reviews.filter(r=>matches([r.title,r.body,r.group_name,r.reviewer_name].join(" "))).map(r=><Card key={r.id}><CardContent className="flex flex-wrap justify-between gap-3 p-4"><div><p className="font-semibold">{r.title} · {"★".repeat(Math.max(0,Math.min(5,r.rating)))}</p><p className="text-sm text-muted-foreground">{r.reviewer_name} · {r.group_name}</p><p className="mt-2 whitespace-pre-wrap text-sm">{r.body}</p></div><Button size="sm" variant="destructive" onClick={()=>run("delete_review",r.id,undefined,"Excluir esta resenha?")}><Trash2 className="mr-1 size-3"/>Excluir</Button></CardContent></Card>)}</TabsContent>
      </Tabs>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Página {page} · até {pageSize} registros por seção. A pesquisa é aplicada no servidor.</p><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page===1 || isLoading} onClick={()=>setPage(p=>Math.max(1,p-1))}>Anterior</Button><Button size="sm" variant="outline" disabled={isLoading || [data.totals.users,data.totals.groups,data.totals.books,data.totals.loans,data.totals.reviews].every(total=>page*pageSize>=total)} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div></div>
    </>}
    <p className="text-xs text-muted-foreground">Ações administrativas são verificadas no banco. Exclusões exigem confirmação. Acesso a dados pessoais deve ser usado apenas para suporte e moderação legítimos.</p>
  </div>;
}
