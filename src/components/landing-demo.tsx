import { BookOpen, Check, Lock, ScanBarcode, Send, Users } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: "scan", label: "Leia o código de barras", icon: ScanBarcode },
  { id: "shelf", label: "Escolha o que empresta", icon: BookOpen },
  { id: "group", label: "Entre em um grupo", icon: Users },
  { id: "loan", label: "Peça emprestado", icon: Send },
] as const;

type StepId = (typeof STEPS)[number]["id"];

const DEMO_BOOKS = [
  { title: "Dom Casmurro", color: "bg-spine-1 text-primary-foreground", height: "h-44" },
  { title: "O Cortiço", color: "bg-spine-2 text-primary-foreground", height: "h-40" },
  { title: "Iracema", color: "bg-spine-4 text-foreground", height: "h-36" },
  { title: "Os Sertões", color: "bg-spine-3 text-primary-foreground", height: "h-48" },
  { title: "Memórias Póstumas", color: "bg-spine-5 text-primary-foreground", height: "h-44" },
  { title: "O Guarani", color: "bg-spine-1 text-primary-foreground", height: "h-38" },
] as const;

const BARS = [3, 1, 2, 1, 1, 3, 2, 1, 3, 1, 2, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1];

function ScanStep() {
  const [scanned, setScanned] = useState(false);
  return (
    <div className="grid items-center gap-8 sm:grid-cols-2">
      <div>
        <div className="relative mx-auto flex h-36 w-full max-w-xs items-center justify-center overflow-hidden rounded-lg border bg-card">
          <div className="flex h-20 items-stretch gap-[3px]" aria-hidden="true">
            {BARS.map((w, i) => (
              <span key={i} className="bg-foreground" style={{ width: w * 2 }} />
            ))}
          </div>
          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-x-4 h-0.5 bg-ember transition-all duration-700",
              scanned ? "top-[80%] opacity-0" : "top-[20%] opacity-100",
            )}
          />
        </div>
        <Button className="mx-auto mt-4 flex" onClick={() => setScanned((s) => !s)}>
          <ScanBarcode /> {scanned ? "Ler outro" : "Ler código"}
        </Button>
      </div>
      <div
        className={cn(
          "rounded-lg border bg-card p-5 transition-all duration-500",
          scanned ? "translate-y-0 opacity-100" : "translate-y-3 opacity-40",
        )}
        aria-live="polite"
      >
        {scanned ? (
          <div className="flex gap-4">
            <div className="flex h-28 w-20 shrink-0 items-end rounded-sm bg-spine-1 p-2 shadow-book">
              <span className="font-display text-xs font-semibold text-primary-foreground">
                Dom Casmurro
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium tracking-wide text-ember uppercase">Encontrado</p>
              <p className="mt-1 font-display text-lg font-semibold">Dom Casmurro</p>
              <p className="text-sm text-muted-foreground">Machado de Assis</p>
              <p className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                <Check className="size-4" /> Na sua estante
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Aponte a câmera para o código de barras atrás do livro. Título, autor e capa aparecem
            sozinhos.
          </p>
        )}
      </div>
    </div>
  );
}

function ShelfStep() {
  const [locked, setLocked] = useState<Set<string>>(() => new Set(["Os Sertões"]));
  const toggle = (title: string) =>
    setLocked((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        Toque em um livro para marcar como <strong className="text-foreground">não empresto</strong>.
        Ele continua na sua estante, mas ninguém consegue pedir.
      </p>
      <div className="mt-6 flex items-end justify-center gap-1.5 px-2">
        {DEMO_BOOKS.map((b) => {
          const isLocked = locked.has(b.title);
          return (
            <button
              key={b.title}
              type="button"
              aria-pressed={isLocked}
              aria-label={`${b.title}: ${isLocked ? "não empresto" : "disponível"}`}
              onClick={() => toggle(b.title)}
              className={cn(
                "relative flex w-10 cursor-pointer items-center justify-center rounded-t-sm transition-all duration-300 hover:-translate-y-1 sm:w-12",
                b.height,
                b.color,
                isLocked && "opacity-45 grayscale",
              )}
            >
              <span className="font-display text-xs font-semibold [writing-mode:vertical-rl]">
                {b.title}
              </span>
              {isLocked && (
                <Lock className="absolute top-2 size-3.5" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      <div className="h-3 rounded-sm bg-wood" aria-hidden="true" />
      <p className="mt-4 text-center text-sm font-medium" aria-live="polite">
        {DEMO_BOOKS.length - locked.size} disponíveis para empréstimo · {locked.size} só seus
      </p>
    </div>
  );
}

const DEMO_MEMBERS = [
  { name: "Ana", books: 42, color: "bg-spine-2 text-primary-foreground" },
  { name: "Caio", books: 17, color: "bg-spine-3 text-primary-foreground" },
  { name: "Lia", books: 63, color: "bg-spine-5 text-primary-foreground" },
];

function GroupStep() {
  const [joined, setJoined] = useState(false);
  const total = DEMO_MEMBERS.reduce((sum, m) => sum + m.books, 0) + (joined ? DEMO_BOOKS.length : 0);
  return (
    <div className="grid items-center gap-8 sm:grid-cols-2">
      <div className="rounded-lg border bg-card p-5">
        <p className="font-display text-lg font-semibold">Clube do bairro</p>
        <ul className="mt-4 space-y-3">
          {DEMO_MEMBERS.map((m) => (
            <li key={m.name} className="flex items-center gap-3 text-sm">
              <span className={cn("flex size-8 items-center justify-center rounded-full font-semibold", m.color)}>
                {m.name.charAt(0)}
              </span>
              <span className="flex-1">{m.name}</span>
              <span className="text-muted-foreground">{m.books} livros</span>
            </li>
          ))}
          {joined && (
            <li className="flex items-center gap-3 text-sm">
              <span className="flex size-8 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground">
                V
              </span>
              <span className="flex-1 font-medium">Você</span>
              <span className="text-muted-foreground">{DEMO_BOOKS.length} livros</span>
            </li>
          )}
        </ul>
      </div>
      <div className="text-center sm:text-left">
        <p className="font-display text-5xl font-semibold text-primary" aria-live="polite">
          {total}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">livros ao alcance do grupo</p>
        <Button className="mt-5" variant={joined ? "outline" : "default"} onClick={() => setJoined((j) => !j)}>
          {joined ? "Sair do grupo" : "Entrar com o código de convite"}
        </Button>
      </div>
    </div>
  );
}

const DAY_OPTIONS = [7, 15, 30];

function LoanStep() {
  const [days, setDays] = useState(15);
  const [agreed, setAgreed] = useState(false);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div className="mx-auto max-w-sm text-center" role="status">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check />
        </span>
        <p className="mt-4 font-display text-xl font-semibold">Pedido enviado</p>
        <p className="mt-1 text-sm text-muted-foreground">
          A Ana recebe o seu pedido de {days} dias e decide se empresta. Tudo fica no registro de
          empréstimos dos dois.
        </p>
        <Button variant="outline" className="mt-5" onClick={() => { setSent(false); setAgreed(false); }}>
          Fazer outro pedido
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md rounded-lg border bg-card p-5">
      <p className="font-display text-lg font-semibold">Pedir “O Cortiço” para a Ana</p>
      <p className="mt-4 text-sm font-medium">Por quanto tempo?</p>
      <div className="mt-2 flex gap-2">
        {DAY_OPTIONS.map((d) => (
          <Button key={d} size="sm" variant={days === d ? "default" : "outline"} aria-pressed={days === d} onClick={() => setDays(d)}>
            {d} dias
          </Button>
        ))}
      </div>
      <p className="mt-4 text-sm font-medium">Para quê?</p>
      <p className="mt-1 rounded-md border bg-background px-3 py-2 text-sm text-muted-foreground">
        Leitura do clube deste mês
      </p>
      <div className="mt-4 flex items-start gap-2">
        <Checkbox id="demo-agree" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
        <Label htmlFor="demo-agree" className="text-sm leading-snug font-normal">
          Concordo em cuidar do livro e em repor um exemplar igual se eu perder ou estragar.
        </Label>
      </div>
      <Button className="mt-5 w-full" disabled={!agreed} onClick={() => setSent(true)}>
        Enviar pedido
      </Button>
    </div>
  );
}

export function LandingDemo() {
  const [step, setStep] = useState<StepId>("scan");
  return (
    <div>
      <div role="tablist" aria-label="Como funciona" className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {STEPS.map((s, i) => {
          const active = s.id === step;
          return (
            <button
              key={s.id}
              role="tab"
              type="button"
              id={`demo-tab-${s.id}`}
              aria-selected={active}
              aria-controls="demo-panel"
              onClick={() => setStep(s.id)}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card hover:bg-accent",
              )}
            >
              <span className={cn("font-display text-lg", active ? "opacity-80" : "text-ember")}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">{s.label}</span>
              <s.icon className="size-4 shrink-0 opacity-70" aria-hidden="true" />
            </button>
          );
        })}
      </div>
      <div
        id="demo-panel"
        role="tabpanel"
        aria-labelledby={`demo-tab-${step}`}
        className="mt-4 rounded-xl border bg-secondary/50 p-6 sm:p-10"
      >
        {step === "scan" && <ScanStep />}
        {step === "shelf" && <ShelfStep />}
        {step === "group" && <GroupStep />}
        {step === "loan" && <LoanStep />}
      </div>
    </div>
  );
}
