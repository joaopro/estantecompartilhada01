import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowDown, BookOpen, ClipboardList, Feather, Users } from "lucide-react";

import { AuthForm } from "@/components/auth-form";
import { LandingDemo } from "@/components/landing-demo";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "Estante — sua biblioteca, compartilhada com quem você confia",
      "Catalogue os seus livros pelo código de barras, junte-se a grupos e empreste com registro e combinado claro.",
    ),
  component: Index,
});

const PILLARS = [
  {
    icon: BookOpen,
    title: "Uma biblioteca, enfim organizada",
    text: "Registre seus livros pelo código de barras e reúna títulos, autores e capas em uma estante só sua.",
  },
  {
    icon: Users,
    title: "Partilha entre pessoas de confiança",
    text: "Crie grupos com amigos, família ou leitores próximos. Cada grupo tem sua própria biblioteca.",
  },
  {
    icon: ClipboardList,
    title: "Empréstimos com memória",
    text: "Registre pedidos, prazos e devoluções. O combinado fica claro para quem empresta e para quem recebe.",
  },
];

function Index() {
  return (
    <div className="min-h-screen overflow-hidden bg-background">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
        <div>
          <Logo />
          <p className="ml-10 -mt-1 text-[9px] font-semibold tracking-[0.24em] text-muted-foreground uppercase">
            biblioteca compartilhada
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-full border-primary/25 bg-card/70 px-5">
          <Link to="/auth">Entrar na Estante</Link>
        </Button>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-8 sm:px-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(360px,0.82fr)] lg:gap-16 lg:px-8 lg:pb-28 lg:pt-16">
          <div className="relative">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card/70 px-3.5 py-2 text-[11px] font-semibold tracking-[0.16em] text-primary uppercase">
              <Feather className="size-3.5" />
              Para quem ama livros
            </div>
            <h1 className="max-w-3xl font-display text-[clamp(3.25rem,7vw,6.4rem)] leading-[0.98] font-medium tracking-[-0.055em] text-balance text-foreground">
              Livros bons merecem <span className="text-primary italic">circular.</span>
            </h1>
            <div className="my-7 flex items-center gap-3 text-ember">
              <span className="h-px w-12 bg-current/55" />
              <span className="text-xs tracking-[0.28em]">✦</span>
              <span className="h-px w-12 bg-current/55" />
            </div>
            <p className="max-w-xl text-lg leading-8 text-muted-foreground sm:text-xl">
              Sua biblioteca particular, compartilhada com as pessoas certas. Catalogue o que
              possui, descubra o que seus grupos guardam e empreste com cuidado.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button asChild size="lg" className="h-12 rounded-full px-7 shadow-lg shadow-primary/15">
                <Link to="/auth">Criar minha estante</Link>
              </Button>
              <a
                href="#como-funciona"
                className="inline-flex items-center gap-2 px-2 py-3 text-sm font-semibold text-foreground/75 transition-colors hover:text-primary"
              >
                Conhecer a Estante <ArrowDown className="size-4" />
              </a>
            </div>
            <p className="mt-10 max-w-md border-l-2 border-ember/50 pl-4 font-display text-base italic leading-6 text-muted-foreground">
              Uma boa leitura não termina na última página; às vezes, começa quando passa a
              outras mãos.
            </p>
          </div>

          <div className="relative">
            <div className="absolute -inset-5 rounded-[2rem] border border-ember/15" />
            <div className="relative rounded-[1.5rem] border border-primary-foreground/10 bg-primary p-5 text-primary-foreground shadow-2xl shadow-primary/20 sm:p-7">
              <div className="flex items-center justify-between border-b border-primary-foreground/15 pb-5">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.24em] text-primary-foreground/65 uppercase">
                    Um lugar para cada história
                  </p>
                  <h2 className="mt-1 font-display text-2xl">A sua estante</h2>
                </div>
                <BookOpen className="size-7 text-amber-200/90" />
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3" aria-hidden="true">
                {["spine-1", "spine-2", "spine-3", "spine-4", "spine-5", "spine-1"].map((tone, i) => (
                  <div
                    key={i}
                    className={`flex aspect-[3/4.2] items-end rounded-t-md rounded-b-sm border border-white/10 p-2 shadow-lg ${tone === "spine-1" ? "bg-[#315747]" : tone === "spine-2" ? "bg-[#9a563b]" : tone === "spine-3" ? "bg-[#454b65]" : tone === "spine-4" ? "bg-[#b79a5e]" : "bg-[#673e3d]"}`}
                  >
                    <span className="h-1 w-full rounded-full bg-white/35" />
                  </div>
                ))}
              </div>
              <div className="mt-6 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-primary-foreground/65">Sua próxima descoberta</p>
                    <p className="mt-1 font-display text-lg">Pode estar na estante de alguém.</p>
                  </div>
                  <Users className="size-6 shrink-0 text-amber-200" />
                </div>
              </div>
              <p className="mt-5 text-center text-[9px] font-semibold tracking-[0.25em] text-primary-foreground/50 uppercase">
                Ler · partilhar · devolver
              </p>
            </div>
          </div>
        </section>

        <section className="border-y border-border/80 bg-card/75">
          <div className="mx-auto grid max-w-7xl gap-9 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8 lg:py-16">
            {PILLARS.map((p, index) => (
              <article key={p.title} className="relative">
                <div className="flex size-11 items-center justify-center rounded-full border border-ember/25 bg-background text-ember">
                  <p.icon className="size-5" aria-hidden="true" />
                </div>
                <p className="mt-5 text-[10px] font-semibold tracking-[0.2em] text-ember uppercase">
                  0{index + 1} · O propósito
                </p>
                <h2 className="mt-2 font-display text-2xl font-semibold">{p.title}</h2>
                <p className="mt-3 max-w-sm text-sm leading-7 text-muted-foreground">{p.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-7xl scroll-mt-8 px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="mx-auto mb-10 max-w-2xl text-center">
            <p className="text-[10px] font-semibold tracking-[0.24em] text-ember uppercase">Simples como abrir um livro</p>
            <h2 className="mt-3 font-display text-4xl font-medium tracking-tight sm:text-5xl">
              Da sua prateleira ao mundo.
            </h2>
            <p className="mt-4 leading-7 text-muted-foreground">
              Experimente a demonstração. Explore a experiência antes de criar sua conta.
            </p>
          </div>
          <LandingDemo />
        </section>

        <section className="mx-4 mb-8 overflow-hidden rounded-[1.5rem] bg-primary text-primary-foreground sm:mx-6 lg:mx-auto lg:max-w-7xl">
          <div className="flex flex-col gap-7 px-6 py-12 sm:px-10 md:flex-row md:items-center md:justify-between md:px-14 md:py-16">
            <div className="max-w-2xl">
              <p className="text-[10px] font-semibold tracking-[0.22em] text-primary-foreground/65 uppercase">A biblioteca começa em casa</p>
              <h2 className="mt-3 font-display text-3xl leading-tight font-medium sm:text-4xl">
                Há sempre um livro esperando para ser partilhado.
              </h2>
            </div>
            <Button asChild size="lg" variant="secondary" className="h-12 shrink-0 rounded-full px-7">
              <Link to="/auth">Começar agora</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-7xl px-4 py-8 text-center sm:px-6 lg:px-8">
        <Logo className="justify-center" />
        <p className="mt-3 font-display text-sm italic text-muted-foreground">
          Feita para livros encontrarem novos leitores.
        </p>
        <p className="mt-4 text-[9px] font-semibold tracking-[0.22em] text-muted-foreground/65 uppercase">
          Estante · biblioteca compartilhada
        </p>
      </footer>
    </div>
  );
}
