import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, ClipboardList, Users } from "lucide-react";

import { AuthForm } from "@/components/auth-form";
import { LandingDemo } from "@/components/landing-demo";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/seo";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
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
    title: "Tudo o que você tem, em um lugar",
    text: "Leia o código de barras e o livro entra na sua estante com título, autor e capa.",
  },
  {
    icon: Users,
    title: "Grupos de confiança",
    text: "Amigos, família, clube de leitura: cada grupo enxerga as estantes de quem participa.",
  },
  {
    icon: ClipboardList,
    title: "Empréstimo com combinado",
    text: "Quem pede diz por quanto tempo, para quê e se compromete a cuidar. Você decide.",
  },
];

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Logo />
        <Button asChild variant="outline">
          <Link to="/auth">Entrar</Link>
        </Button>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-8 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:pt-16">
          <div>
            <p className="text-sm font-semibold tracking-widest text-ember uppercase">
              Biblioteca compartilhada
            </p>
            <h1 className="mt-4 text-4xl leading-[1.05] font-semibold text-balance sm:text-6xl">
              Seus livros catalogados. Suas estantes, abertas para quem você confia.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              A Estante guarda a lista de todos os livros que você tem e deixa o seu grupo pedir
              emprestado, com registro de quem pegou, por quanto tempo e para quê.
            </p>
            <a
              href="#como-funciona"
              className="mt-8 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              Ver como funciona ↓
            </a>
          </div>
          <AuthForm />
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3">
            {PILLARS.map((p) => (
              <div key={p.title}>
                <p.icon className="size-6 text-ember" aria-hidden="true" />
                <h2 className="mt-3 text-xl font-semibold">{p.title}</h2>
                <p className="mt-2 text-sm text-muted-foreground">{p.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-16 sm:px-6">
          <h2 className="text-3xl font-semibold sm:text-4xl">Experimente em quatro passos</h2>
          <p className="mt-2 mb-8 text-muted-foreground">
            Uma demonstração para mexer à vontade. Nada aqui é salvo.
          </p>
          <LandingDemo />
        </section>

        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 px-4 py-14 sm:px-6 md:flex-row md:items-center md:justify-between">
            <h2 className="max-w-xl text-3xl font-semibold">
              Comece pela prateleira mais próxima de você.
            </h2>
            <Button asChild size="lg" variant="secondary">
              <Link to="/auth">Criar a minha estante</Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
        Estante · feita para quem empresta livro e quer ele de volta.
      </footer>
    </div>
  );
}
