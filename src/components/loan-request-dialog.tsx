import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { MAX_LOAN_DAYS, validateLoanRequest } from "@/lib/loan-rules";
import type { Book } from "@/lib/queries";

export function LoanRequestDialog({
  book,
  ownerName,
  userId,
  onClose,
}: {
  book: Book;
  ownerName: string;
  userId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [days, setDays] = useState("15");
  const [purpose, setPurpose] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const request = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("loans").insert({
        book_id: book.id,
        borrower_id: userId,
        days: Number(days),
        purpose: purpose.trim(),
        agreed_to_care: agreed,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["loans"] });
      toast.success(`Pedido enviado para ${ownerName}.`);
      onClose();
    },
    onError: (e) => setProblem(friendlyError(e)),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const issue = validateLoanRequest({ days: Number(days), purpose, agreed });
    setProblem(issue);
    if (!issue) request.mutate();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Pedir emprestado</DialogTitle>
          <DialogDescription>
            “{book.title}”, de {ownerName}. O pedido fica aguardando a aprovação.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="loan-days">Por quantos dias você pretende ficar com o livro?</Label>
            <Input
              id="loan-days"
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_LOAN_DAYS}
              value={days}
              onChange={(e) => setDays(e.target.value)}
              className="w-28"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="loan-purpose">Para que você quer o livro?</Label>
            <Textarea
              id="loan-purpose"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="Ex.: leitura para a faculdade, clube do livro…"
            />
          </div>
          <div className="flex items-start gap-2.5 rounded-md border bg-secondary/50 p-3">
            <Checkbox
              id="loan-agree"
              checked={agreed}
              onCheckedChange={(v) => setAgreed(v === true)}
              className="mt-0.5"
            />
            <Label htmlFor="loan-agree" className="text-sm leading-snug font-normal">
              Concordo em cuidar do livro e estou ciente de que terei de repor um exemplar igual se
              eu perder ou danificar.
            </Label>
          </div>
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={request.isPending}>
              Enviar pedido
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
