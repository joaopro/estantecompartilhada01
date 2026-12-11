import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, HelpCircle, Plus, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { BarcodeScanner } from "@/components/barcode-scanner";
import { BookCover } from "@/components/book-cover";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { findBookCover, lookupIsbn, type BookDraft } from "@/lib/book-lookup";
import { friendlyError } from "@/lib/errors";
import { isValidIsbn, normalizeIsbn } from "@/lib/isbn";

function HelpHint({ children }: { children: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label="Onde encontrar esta informação?" className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <HelpCircle className="size-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-56 leading-relaxed">{children}</TooltipContent>
    </Tooltip>
  );
}

const EMPTY: BookDraft = {
  isbn: "",
  title: "",
  authors: "",
  publisher: "",
  published_year: "",
  cover_url: null,
  category: null,
};

export function AddBookDialog({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [searching, setSearching] = useState(false);
  const [draft, setDraft] = useState<BookDraft | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [lendable, setLendable] = useState(true);
  const [category, setCategory] = useState("");
  const [readingDuration, setReadingDuration] = useState("");
  const [searchingCover, setSearchingCover] = useState(false);

  function reset() {
    setCode("");
    setScanning(false);
    setSearching(false);
    setDraft(null);
    setHint(null);
    setLendable(true);
    setCategory("");
    setReadingDuration("");
  }

  async function search(raw: string) {
    const isbn = normalizeIsbn(raw);
    setScanning(false);
    setCode(isbn);
    if (!isValidIsbn(isbn)) {
      setHint("Este código não parece um ISBN. Confira os 13 números abaixo do código de barras.");
      return;
    }
    setSearching(true);
    setHint(null);
    const found = await lookupIsbn(isbn);
    setSearching(false);
    if (found) {
      setDraft(found);
      setCategory(found.category ?? "");
      setHint(found.category ? `Categoria sugerida automaticamente pelo catálogo: ${found.category}. Você pode alterá-la.` : "O catálogo encontrou o livro, mas não informou assuntos suficientes para sugerir uma categoria. Escolha manualmente.");
    } else {
      setDraft({ ...EMPTY, isbn });
      setCategory("");
      setHint("Não achei este código nos catálogos. Preencha os dados do livro à mão.");
    }
  }

  const save = useMutation({
    mutationFn: async (book: BookDraft) => {
      const { error } = await supabase.from("books").insert({
        owner_id: userId,
        isbn: book.isbn,
        title: book.title.trim(),
        authors: book.authors.trim(),
        publisher: book.publisher.trim(),
        published_year: book.published_year.trim(),
        cover_url: book.cover_url,
        lendable,
        category: category || null,
        reading_duration: readingDuration || null,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["books"] });
      await queryClient.invalidateQueries({ queryKey: ["group"] });
      toast.success("Livro adicionado à sua estante.");
      reset();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    void search(code);
  }

  async function searchCover() {
    if (!draft) return;
    setSearchingCover(true);
    const cover = await findBookCover(draft);
    setSearchingCover(false);
    if (cover) {
      set("cover_url", cover);
      toast.success("Encontramos uma capa para este livro.");
    } else {
      toast.error("Não encontramos uma capa nos catálogos. Você pode tentar novamente mais tarde.");
    }
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    if (draft) save.mutate(draft);
  }

  const set = (field: keyof BookDraft, value: string) =>
    setDraft((d) => (d ? { ...d, [field]: value } : d));

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus /> Adicionar livro
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <TooltipProvider>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Adicionar livro</DialogTitle>
          <DialogDescription>
            Leia o código de barras com a câmera ou digite o ISBN que fica atrás do livro.
          </DialogDescription>
        </DialogHeader>

        {!draft ? (
          <div className="space-y-4">
            {scanning && <BarcodeScanner onDetected={(isbn) => void search(isbn)} />}
            <Button
              type="button"
              variant={scanning ? "outline" : "secondary"}
              className="w-full"
              onClick={() => setScanning((s) => !s)}
            >
              <Camera /> {scanning ? "Fechar a câmera" : "Ler com a câmera"}
            </Button>

            <form onSubmit={handleSearch} className="space-y-1.5">
              <div className="flex items-center gap-1.5"><Label htmlFor="isbn-input">Código de barras (ISBN)</Label><HelpHint>O ISBN fica na contracapa, geralmente logo abaixo das barras. Se não houver código, use “Meu livro não tem código de barras”.</HelpHint></div>
              <div className="flex gap-2">
                <Input
                  id="isbn-input"
                  inputMode="numeric"
                  placeholder="978…"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <Button type="submit" disabled={searching || code.trim() === ""}>
                  <Search /> {searching ? "Buscando…" : "Buscar"}
                </Button>
              </div>
            </form>

            {hint && (
              <p role="alert" className="text-sm text-destructive">
                {hint}
              </p>
            )}

            <button
              type="button"
              className="cursor-pointer text-sm text-muted-foreground underline-offset-4 hover:underline"
              onClick={() => setDraft({ ...EMPTY })}
            >
              Meu livro não tem código de barras
            </button>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            {hint && (
              <p role="status" className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
                {hint}
              </p>
            )}
            <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-4">
              <div className="space-y-2"><BookCover title={draft.title || "Sem título"} coverUrl={draft.cover_url} /><Button type="button" size="sm" variant="outline" className="h-auto min-h-9 w-full whitespace-normal px-1.5 py-2 text-center text-[11px] leading-tight [&_svg]:shrink-0" onClick={() => void searchCover()} disabled={searchingCover}><Search className="size-3" /><span className="min-w-0 whitespace-normal break-words">{searchingCover ? "Procurando…" : draft.cover_url ? "Buscar outra capa" : "Buscar capa na internet"}</span></Button></div>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5"><Label htmlFor="book-title">Título</Label><HelpHint>O título aparece na capa ou na folha de rosto, nas primeiras páginas.</HelpHint></div>
                  <Input
                    id="book-title"
                    value={draft.title}
                    onChange={(e) => set("title", e.target.value)}
                    maxLength={300}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5"><Label htmlFor="book-authors">Autores</Label><HelpHint>Confira a capa ou a folha de rosto. Se houver mais de um autor, separe os nomes por vírgula.</HelpHint></div>
                  <Input
                    id="book-authors"
                    value={draft.authors}
                    onChange={(e) => set("authors", e.target.value)}
                  />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5"><Label htmlFor="book-publisher">Editora</Label><HelpHint>O nome da editora costuma aparecer na parte inferior da folha de rosto ou na página de direitos autorais, logo no início do livro.</HelpHint></div>
                <Input
                  id="book-publisher"
                  value={draft.publisher}
                  onChange={(e) => set("publisher", e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5"><Label htmlFor="book-year">Ano</Label><HelpHint>Procure na página de direitos autorais, geralmente no verso da folha de rosto. Use o ano desta edição, não necessariamente o ano da primeira publicação.</HelpHint></div>
                <Input
                  id="book-year"
                  inputMode="numeric"
                  value={draft.published_year}
                  onChange={(e) => set("published_year", e.target.value)}
                  maxLength={4}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5"><Label htmlFor="book-category">Categoria</Label><HelpHint>Escolha pelo assunto principal do livro. Se estiver em dúvida, pode deixar “Sem categoria” e preencher depois.</HelpHint></div>
              <select id="book-category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Sem categoria</option>
                {["Fantasia", "Ficção científica", "Romance", "História", "Filosofia", "Religião", "Biografia", "Literatura clássica", "Suspense", "Poesia", "Autoajuda", "Infantil", "Didático", "Outros"].map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <div>
                <Label>Quanto tempo você levou para ler?</Label>
                <p className="mt-1 text-xs text-muted-foreground">Escolha uma faixa aproximada. É opcional.</p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ["under_day", "Até 1 dia"],
                  ["1_3_days", "2 a 3 dias"],
                  ["4_7_days", "4 a 7 dias"],
                  ["1_2_weeks", "1 a 2 semanas"],
                  ["3_4_weeks", "3 a 4 semanas"],
                  ["over_month", "Mais de um mês"],
                ].map(([value, label]) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={readingDuration === value ? "secondary" : "outline"}
                    aria-pressed={readingDuration === value}
                    className={readingDuration === value ? "border-primary" : ""}
                    onClick={() => setReadingDuration(readingDuration === value ? "" : value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              {readingDuration && (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-4 hover:underline"
                  onClick={() => setReadingDuration("")}
                >
                  Limpar escolha
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-4 rounded-md border px-3 py-2.5">
              <Label htmlFor="book-lendable" className="font-normal">
                Disponível para empréstimo nos meus grupos
              </Label>
              <Switch id="book-lendable" checked={lendable} onCheckedChange={setLendable} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={reset}>
                Voltar
              </Button>
              <Button type="submit" disabled={save.isPending}>
                Adicionar à estante
              </Button>
            </div>
          </form>
        )}
        </TooltipProvider>
      </DialogContent>
    </Dialog>
  );
}
