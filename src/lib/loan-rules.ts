// Mirrors the loan rules enforced by the database triggers on public.loans.
// The database is the authority; this file only decides what the UI offers.

export type LoanStatus = "pending" | "approved" | "rejected" | "cancelled" | "returned";
export type LoanRole = "owner" | "borrower";
export type LoanAction = { to: LoanStatus; label: string };

export const MAX_LOAN_DAYS = 365;

export const STATUS_LABELS: Record<LoanStatus, string> = {
  pending: "Aguardando resposta",
  approved: "Emprestado",
  rejected: "Recusado",
  cancelled: "Cancelado",
  returned: "Devolvido",
};

export function statusLabel(status: string): string {
  return status in STATUS_LABELS ? STATUS_LABELS[status as LoanStatus] : status;
}

/** What each side may do next: the owner answers and confirms the return, the borrower may only cancel. */
export function allowedActions(status: string, role: LoanRole): LoanAction[] {
  if (status === "pending" && role === "owner") {
    return [
      { to: "approved", label: "Aprovar" },
      { to: "rejected", label: "Recusar" },
    ];
  }
  if (status === "pending" && role === "borrower") {
    return [{ to: "cancelled", label: "Cancelar pedido" }];
  }
  if (status === "approved" && role === "owner") {
    return [{ to: "returned", label: "Marcar como devolvido" }];
  }
  return [];
}

/** Returns the problem with a loan request, or null when it can be sent. */
export function validateLoanRequest(input: {
  days: number;
  purpose: string;
  agreed: boolean;
}): string | null {
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > MAX_LOAN_DAYS) {
    return `Informe por quantos dias pretende ficar com o livro (de 1 a ${MAX_LOAN_DAYS}).`;
  }
  if (input.purpose.trim().length === 0) {
    return "Conte para que você quer o livro.";
  }
  if (!input.agreed) {
    return "É preciso concordar em cuidar do livro e repor em caso de dano ou perda.";
  }
  return null;
}
