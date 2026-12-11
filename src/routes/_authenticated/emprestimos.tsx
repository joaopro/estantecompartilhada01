import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";

import { BookCover } from "@/components/book-cover";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { allowedActions, statusLabel, type LoanRole, type LoanStatus } from "@/lib/loan-rules";
import { loansQuery, type LoanView } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/emprestimos")({
  head: () =>
    pageHead("Empréstimos — Estante", "O registro dos livros que você emprestou e pegou emprestado."),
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

  return (
    <div>
      <h1 className="text-3xl font-semibold sm:text-4xl">Empréstimos</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        O registro de todos os pedidos: quem, por quanto tempo e para quê.
      </p>

      <Tabs defaultValue="received" className="mt-6">
        <TabsList>
          <TabsTrigger value="received">
            Dos meus livros{waiting > 0 ? ` (${waiting})` : ""}
          </TabsTrigger>
          <TabsTrigger value="made">Que eu pedi</TabsTrigger>
        </TabsList>
        <TabsContent value="received">
          <LoanList
            loans={received}
            role="owner"
            empty="Ninguém pediu um livro seu ainda."
          />
        </TabsContent>
        <TabsContent value="made">
          <LoanList
            loans={made}
            role="borrower"
            empty="Você ainda não pediu nenhum livro. Procure um nos seus grupos."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function LoanList({ loans, role, empty }: { loans: LoanView[]; role: LoanRole; empty: string }) {
  if (loans.length === 0) {
    return <p className="mt-6 text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="mt-4 space-y-3">
      {loans.map((loan) => (
        <LoanCard key={loan.id} loan={loan} role={role} />
      ))}
    </ul>
  );
}

function LoanCard({ loan, role }: { loan: LoanView; role: LoanRole }) {
  const queryClient = useQueryClient();
  const setStatus = useMutation({
    mutationFn: async (status: LoanStatus) => {
      const { error } = await supabase.from("loans").update({ status }).eq("id", loan.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["loans"] });
      await queryClient.invalidateQueries({ queryKey: ["books"] });
      await queryClient.invalidateQueries({ queryKey: ["group"] });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const title = loan.book?.title ?? "Livro removido";
  const actions = allowedActions(loan.status, role);
  const active = loan.status === "pending" || loan.status === "approved";

  return (
    <li className="grid grid-cols-[4rem_minmax(0,1fr)] gap-4 rounded-xl border bg-card p-4">
      <BookCover title={title} coverUrl={loan.book?.cover_url ?? null} />
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 font-sans text-base leading-snug font-semibold">{title}</h2>
          <Badge variant={active ? "default" : "outline"} className={loan.status === "approved" ? "bg-ember text-ember-foreground" : undefined}>
            {statusLabel(loan.status)}
          </Badge>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {role === "owner" ? `Pedido por ${loan.borrowerName}` : `De ${loan.ownerName}`} ·{" "}
          {formatDate(loan.requested_at)}
        </p>
        <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Tempo</dt>
          <dd>
            {loan.days} {loan.days === 1 ? "dia" : "dias"}
            {loan.due_date && loan.status === "approved" && ` · devolver até ${formatDate(loan.due_date)}`}
            {loan.returned_at && ` · devolvido em ${formatDate(loan.returned_at)}`}
          </dd>
          <dt className="text-muted-foreground">Para quê</dt>
          <dd className="break-words">{loan.purpose}</dd>
          <dt className="text-muted-foreground">Combinado</dt>
          <dd>Concordou em cuidar e repor se perder ou danificar</dd>
        </dl>
        {actions.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {actions.map((action, i) => (
              <Button
                key={action.to}
                size="sm"
                variant={i === 0 && role === "owner" ? "default" : "outline"}
                disabled={setStatus.isPending}
                onClick={() => setStatus.mutate(action.to)}
              >
                {action.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}
