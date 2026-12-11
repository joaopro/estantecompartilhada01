import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, ClipboardList, LibraryBig, MessageSquareText, Users, Bell, Search, Trash2, ShieldCheck, RefreshCw, Pencil } from "lucide-react";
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
  const mutation=useMutation({
    mutationFn:async(v:{action:string;id:string;payload?:Record<string,string>})=>{
      const {error}=await supabase.rpc("platform_admin_action",{p_action:v.action,p_id:v.id,p_payload:v.payload??{}});
      if(error) throw error;
    },
    onSuccess:async()=>{toast.success("Alteração realizada.");await qc.invalidateQueries({queryKey:["platform-admin-overview-page"]});},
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
        <TabsList className="h-auto flex-wrap justify-start"><TabsTrigger value="members">Membros</TabsTrigger><TabsTrigger value="groups">Grupos</TabsTrigger><TabsTrigger value="books">Livros</TabsTrigger><TabsTrigger value="loans">Empréstimos</TabsTrigger><TabsTrigger value="reviews">Resenhas</TabsTrigger></TabsList>
        <TabsContent value="members" className="space-y-3">{data.users.filter(u=>matches([u.display_name,u.email??"",u.id].join(" "))).map(u=><Card key={u.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{u.display_name||"Sem nome"} {u.is_admin&&<Badge>Admin</Badge>}</p><p className="text-sm text-muted-foreground">{u.email}</p><p className="text-xs text-muted-foreground">WhatsApp: {u.whatsapp || "Não informado"}</p><p className="text-xs text-muted-foreground">{u.books_count} livros · {u.groups_count} grupos · {new Date(u.created_at).toLocaleDateString("pt-BR")}</p></div><Button size="sm" variant="outline" onClick={async()=>{const n=window.prompt("Nome de exibição:",u.display_name);if(n===null)return;const phone=window.prompt("WhatsApp com código do país (ex.: +5511999999999):",u.whatsapp??"");if(phone===null)return;const avatar=window.prompt("URL da foto de perfil (deixe vazio para remover):",u.avatar_url??"");if(avatar===null)return;const {error}=await supabase.rpc("platform_admin_update_profile",{p_user_id:u.id,p_display_name:n.trim(),p_whatsapp:phone.trim()||null,p_avatar_url:avatar.trim()||null});if(error){toast.error(error.message);return;}toast.success("Perfil atualizado.");await qc.invalidateQueries({queryKey:["platform-admin-overview-page"]});}}><Pencil className="mr-1 size-3"/>Editar perfil</Button></CardContent></Card>)}<p className="text-xs text-muted-foreground">Bloqueio, redefinição de autenticação e exclusão de contas exigem operação segura no serviço de autenticação; não são simulados pelo painel.</p></TabsContent>
        <TabsContent value="groups" className="space-y-3">{data.groups.filter(g=>matches([g.name,g.description,g.creator_name].join(" "))).map(g=><Card key={g.id}><CardContent className="space-y-3 p-4"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-semibold">{g.name}</p><p className="text-sm text-muted-foreground">{g.description} · criado por {g.creator_name}</p><p className="text-xs text-muted-foreground">{g.members_count} membros · {g.books_count} livros</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>{const n=window.prompt("Nome do grupo:",g.name);if(n?.trim()){const d=window.prompt("Descrição:",g.description);run("update_group",g.id,{name:n.trim(),description:d??g.description});}}}><Pencil className="mr-1 size-3"/>Editar</Button><Button size="sm" variant="destructive" onClick={()=>run("delete_group",g.id,undefined,"Excluir o grupo "+g.name+"?") }><Trash2 className="size-3"/></Button></div></div><div className="divide-y rounded-lg border">{g.members.map(m=><div key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"><div><p className="text-sm font-medium">{m.display_name}</p><p className="text-xs text-muted-foreground">{m.email} · {m.role}</p></div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={()=>run("set_group_role",g.id,{user_id:m.user_id,role:m.role==="moderator"?"member":"moderator"})}>{m.role==="moderator"?"Tornar membro":"Tornar moderador"}</Button><Button size="sm" variant="ghost" onClick={()=>run("remove_group_member",g.id,{user_id:m.user_id},"Remover este membro do grupo?")}><Trash2 className="size-3"/></Button></div></div>)}</div></CardContent></Card>)}</TabsContent>
        <TabsContent value="books" className="space-y-3">{data.books.filter(b=>matches([b.title,b.authors,b.owner_name,b.owner_email??""].join(" "))).map(b=><Card key={b.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{b.title}</p><p className="text-sm text-muted-foreground">{b.authors} · {b.owner_name} ({b.owner_email})</p><p className="text-xs text-muted-foreground">{b.category??"Sem categoria"} · {b.lendable?"Disponível":"Não disponível"}{b.is_lent?" · emprestado":""}</p></div><Button size="sm" variant="destructive" onClick={()=>run("delete_book",b.id,undefined,"Excluir este livro?") }><Trash2 className="mr-1 size-3"/>Excluir</Button></CardContent></Card>)}</TabsContent>
        <TabsContent value="loans" className="space-y-3">{data.loans.filter(l=>matches([l.book_title,l.owner_name,l.borrower_name,l.status].join(" "))).map(l=><Card key={l.id}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-semibold">{l.book_title}</p><p className="text-sm text-muted-foreground">{l.owner_name} → {l.borrower_name}</p><Badge variant="outline">{l.status}</Badge></div><div className="flex flex-wrap gap-1">{(["pending","approved","rejected","returned","cancelled"] as const).map(s=><Button key={s} size="sm" variant="outline" disabled={l.status===s} onClick={()=>run("set_loan_status",l.id,{status:s})}>{({pending:"Pendente",approved:"Aprovado",rejected:"Recusado",returned:"Devolvido",cancelled:"Cancelado"})[s]}</Button>)}<Button size="sm" variant="destructive" onClick={()=>run("delete_loan",l.id,undefined,"Excluir este empréstimo?")}><Trash2 className="size-3"/></Button></div></CardContent></Card>)}</TabsContent>
        <TabsContent value="reviews" className="space-y-3">{data.reviews.filter(r=>matches([r.title,r.body,r.group_name,r.reviewer_name].join(" "))).map(r=><Card key={r.id}><CardContent className="flex flex-wrap justify-between gap-3 p-4"><div><p className="font-semibold">{r.title} · {"★".repeat(Math.max(0,Math.min(5,r.rating)))}</p><p className="text-sm text-muted-foreground">{r.reviewer_name} · {r.group_name}</p><p className="mt-2 whitespace-pre-wrap text-sm">{r.body}</p></div><Button size="sm" variant="destructive" onClick={()=>run("delete_review",r.id,undefined,"Excluir esta resenha?")}><Trash2 className="mr-1 size-3"/>Excluir</Button></CardContent></Card>)}</TabsContent>
      </Tabs>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3"><p className="text-xs text-muted-foreground">Página {page} · até {pageSize} registros por seção. A pesquisa é aplicada no servidor.</p><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page===1 || isLoading} onClick={()=>setPage(p=>Math.max(1,p-1))}>Anterior</Button><Button size="sm" variant="outline" disabled={isLoading || [data.totals.users,data.totals.groups,data.totals.books,data.totals.loans,data.totals.reviews].every(total=>page*pageSize>=total)} onClick={()=>setPage(p=>p+1)}>Próxima</Button></div></div>
    </>}
    <p className="text-xs text-muted-foreground">Ações administrativas são verificadas no banco. Exclusões exigem confirmação. Acesso a dados pessoais deve ser usado apenas para suporte e moderação legítimos.</p>
  </div>;
}
