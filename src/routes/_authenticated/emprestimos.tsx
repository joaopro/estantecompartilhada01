/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase client types are not yet generated for loan status history. */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { allowedActions, statusLabel, type LoanRole, type LoanStatus } from "@/lib/loan-rules";
import { loansQuery, type LoanView } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/emprestimos")({
  head: () => pageHead("Empréstimos — Estante", "O registro dos livros que você emprestou e pegou emprestado."),
  loader: ({ context }) => context.queryClient.ensureQueryData(loansQuery()),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: LoansPage,
});

function LoansPage() {
  const { user } = Route.useRouteContext();
  const { data: loans } = useSuspenseQuery(loansQuery());
  const received = loans.filter((l) => l.owner_id === user.id);
  const made = loans.filter((l) => l.borrower_id === user.id);
  const waiting = received.filter((l) => l.status === "pending").length;
  return <div>
    <h1 className="text-3xl font-semibold sm:text-4xl">Empréstimos</h1>
    <p className="mt-1 text-sm text-muted-foreground">Acompanhe os livros, os prazos e os pedidos de prorrogação.</p>
    <Tabs defaultValue="received" className="mt-6">
      <TabsList><TabsTrigger value="received">Dos meus livros{waiting > 0 ? ` (${waiting})` : ""}</TabsTrigger><TabsTrigger value="made">Que eu pedi</TabsTrigger></TabsList>
      <TabsContent value="received"><LoanList loans={received} role="owner" empty="Ninguém pediu um livro seu ainda."/></TabsContent>
      <TabsContent value="made"><LoanList loans={made} role="borrower" empty="Você ainda não pediu nenhum livro. Procure um nos seus grupos."/></TabsContent>
    </Tabs>
  </div>;
}

function LoanList({loans,role,empty}:{loans:LoanView[];role:LoanRole;empty:string}) {
  const [filter, setFilter] = useState("active");
  const filtered = useMemo(() => loans.filter((loan) => {
    if (filter === "active") return loan.status === "pending" || loan.status === "approved";
    if (filter === "overdue") return loan.status === "approved" && Boolean(loan.due_date) && new Date(`${loan.due_date}T23:59:59`) < new Date();
    if (filter === "all") return true;
    return loan.status === filter;
  }).sort((a, b) => new Date(b.requested_at).getTime() - new Date(a.requested_at).getTime()), [loans, filter]);
  if (!loans.length) return <p className="mt-6 text-sm text-muted-foreground">{empty}</p>;
  return <div className="mt-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">{filtered.length} registro(s)</p><select aria-label="Filtrar empréstimos" value={filter} onChange={(event) => setFilter(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm"><option value="active">Em andamento</option><option value="overdue">Atrasados</option><option value="pending">Aguardando resposta</option><option value="approved">Emprestados</option><option value="returned">Devolvidos</option><option value="rejected">Recusados</option><option value="cancelled">Cancelados</option><option value="all">Todos</option></select></div>
    {filtered.length ? <ul className="mt-3 space-y-3">{filtered.map(loan=><LoanCard key={loan.id} loan={loan} role={role}/>)}</ul> : <p className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nenhum empréstimo nesta situação.</p>}
  </div>;
}

type Extension = {id:string;loan_id:string;borrower_id:string;owner_id:string;requested_days:number;message:string;status:string;created_at:string};

function LoanCard({loan,role}:{loan:LoanView;role:LoanRole}) {
  const queryClient=useQueryClient();
  const [showRequest,setShowRequest]=useState(false);
  const [showHistory,setShowHistory]=useState(false);
  const [days,setDays]=useState("7");
  const [message,setMessage]=useState("");
  const {data:history=[]}=useQuery({
    queryKey:["loan-status-history",loan.id],
    enabled:showHistory,
    queryFn:async()=>{
      const {data,error}=await (supabase as any).from("loan_status_history").select("id,old_status,new_status,note,created_at").eq("loan_id",loan.id).order("created_at",{ascending:true});
      if(error) throw error;
      return data as {id:string;old_status:string|null;new_status:string;note:string|null;created_at:string}[];
    }
  });
  const {data:extensions=[]}=useQuery({
    queryKey:["loan-extensions",loan.id],
    queryFn:async()=>{
      const {data,error}=await supabase.from("loan_extension_requests").select("*").eq("loan_id",loan.id).order("created_at",{ascending:false});
      if(error) throw error;
      return data as Extension[];
    }
  });
  const pending=extensions.find(x=>x.status==="pending");
  const request=useMutation({
    mutationFn:async()=>{
      const {error}=await supabase.rpc("request_loan_extension",{p_loan_id:loan.id,p_days:Number(days),p_message:message});
      if(error) throw error;
    },
    onSuccess:async()=>{toast.success("Pedido de prorrogação enviado ao responsável pelo livro.");setShowRequest(false);setMessage("");await refresh();},
    onError:e=>toast.error(friendlyError(e))
  });
  const decide=useMutation({
    mutationFn:async(approve:boolean)=>{
      if(!pending) return;
      const {error}=await supabase.rpc("decide_loan_extension",{p_request_id:pending.id,p_approve:approve});
      if(error) throw error;
    },
    onSuccess:async()=>{toast.success("Resposta enviada ao leitor.");await refresh();},
    onError:e=>toast.error(friendlyError(e))
  });
  const setStatus=useMutation({
    mutationFn:async(status:LoanStatus)=>{
      const {error}=await supabase.from("loans").update({status}).eq("id",loan.id);
      if(error) throw error;
    },
    onSuccess:async()=>{await queryClient.invalidateQueries({queryKey:["loans"]});await queryClient.invalidateQueries({queryKey:["books"]});await queryClient.invalidateQueries({queryKey:["group"]});},
    onError:e=>toast.error(friendlyError(e))
  });
  async function refresh(){
    await queryClient.invalidateQueries({queryKey:["loan-extensions",loan.id]});
    await queryClient.invalidateQueries({queryKey:["loans"]});
    await queryClient.invalidateQueries({queryKey:["notifications"]});
  }
  const title=loan.book?.title??"Livro removido";
  const actions=allowedActions(loan.status,role);
  const active=loan.status==="pending"||loan.status==="approved";
  const overdue=loan.status==="approved" && Boolean(loan.due_date) && loan.due_date! < new Date().toISOString().slice(0,10);
  const latest=extensions[0];
  return <li className="grid grid-cols-[4rem_minmax(0,1fr)] gap-4 rounded-xl border bg-card p-4">
    <BookCover title={title} coverUrl={loan.book?.cover_url??null}/>
    <div className="min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="min-w-0 font-sans text-base font-semibold leading-snug">{title}</h2><Badge variant={overdue?"destructive":active?"default":"outline"} className={!overdue&&loan.status==="approved"?"bg-ember text-ember-foreground":undefined}>{overdue?"Em atraso":statusLabel(loan.status)}</Badge></div>
      <p className="mt-0.5 text-sm text-muted-foreground">{role==="owner"? `Pedido por ${loan.borrowerName}`:`De ${loan.ownerName}`} · {formatDate(loan.requested_at)}</p>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-muted-foreground">Prazo</dt><dd className={overdue?"font-semibold text-destructive":""}>{loan.days} {loan.days===1?"dia":"dias"}{loan.due_date&&loan.status==="approved"&&` · ${overdue?"vencido em":"devolver até"} ${formatDate(loan.due_date)}`}{loan.returned_at&&` · devolvido em ${formatDate(loan.returned_at)}`}</dd>
        <dt className="text-muted-foreground">Para quê</dt><dd className="break-words">{loan.purpose}</dd>
        <dt className="text-muted-foreground">Combinado</dt><dd>Concordou em cuidar e repor se perder ou danificar</dd>
      </dl>
      {history.length>0&&<details className="mt-3 rounded-lg border bg-muted/20 p-3" onToggle={(event)=>setShowHistory(event.currentTarget.open)}><summary className="cursor-pointer text-xs font-semibold">Histórico do empréstimo</summary>{showHistory&&<>{history.length===0?<p className="mt-3 text-xs text-muted-foreground">Nenhuma mudança registrada.</p>:<ol className="mt-3 space-y-2 border-l pl-4">{history.map((event)=><li key={event.id} className="relative pl-1 text-xs"><p className="font-medium">{event.note ?? (event.old_status ? statusLabel(event.old_status as LoanStatus) + " → " : "") + statusLabel(event.new_status as LoanStatus)}</p><p className="text-muted-foreground">{formatDate(event.created_at)}</p></li>)}</ol>}</>}</details>}
      {latest&&<div className="mt-3 rounded-lg border bg-muted/30 p-3 text-sm"><p className="font-medium">Prorrogação: {latest.status==="pending"?"aguardando resposta":latest.status==="approved"?"aprovada":"não aprovada"}</p><p className="text-muted-foreground">Pedido de mais {latest.requested_days} dias{latest.message?` · “${latest.message}”`:""}.</p></div>}
      {pending&&role==="owner"&&<div className="mt-3 flex flex-wrap gap-2"><Button size="sm" disabled={decide.isPending} onClick={()=>decide.mutate(true)}>Aceitar prorrogação</Button><Button size="sm" variant="outline" disabled={decide.isPending} onClick={()=>decide.mutate(false)}>Recusar</Button></div>}
      {role==="borrower"&&loan.status==="approved"&&!pending&&<div className="mt-3">
        {!showRequest?<Button size="sm" variant="outline" onClick={()=>setShowRequest(true)}>Pedir mais tempo de leitura</Button>:
          <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
            <div className="space-y-1"><Label htmlFor={`extension-days-${loan.id}`}>Quantos dias a mais?</Label><select id={`extension-days-${loan.id}`} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={days} onChange={e=>setDays(e.target.value)}>{[3,5,7,10,14,21,30].map(n=><option key={n} value={n}>{n} dias</option>)}</select></div>
            <div className="space-y-1"><Label htmlFor={`extension-message-${loan.id}`}>Mensagem para quem emprestou (opcional)</Label><Textarea id={`extension-message-${loan.id}`} value={message} onChange={e=>setMessage(e.target.value)} maxLength={500} placeholder="Explique brevemente por que precisa de mais tempo."/></div>
            <div className="flex flex-wrap gap-2"><Button size="sm" disabled={request.isPending} onClick={()=>request.mutate()}>{request.isPending?"Enviando…":"Enviar pedido"}</Button><Button size="sm" variant="ghost" onClick={()=>setShowRequest(false)}>Cancelar</Button></div>
          </div>}
      </div>}
      {actions.length>0&&<div className="mt-4 flex flex-wrap gap-2">{actions.map((a,i)=><Button key={a.to} size="sm" variant={i===0&&role==="owner"?"default":"outline"} disabled={setStatus.isPending} onClick={()=>setStatus.mutate(a.to)}>{a.label}</Button>)}</div>}
    </div>
  </li>;
}
