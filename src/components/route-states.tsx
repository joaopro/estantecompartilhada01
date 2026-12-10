import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";

export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold">Não foi possível carregar esta página</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Confira a sua conexão e tente de novo.
      </p>
      <Button
        className="mt-6"
        onClick={() => {
          router.invalidate();
          reset();
        }}
      >
        Tentar de novo
      </Button>
    </div>
  );
}

export function RouteNotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-semibold">Não encontramos isso</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        O que você procura não existe ou você não tem acesso.
      </p>
      <Button asChild className="mt-6">
        <Link to="/estante">Voltar para a minha estante</Link>
      </Button>
    </div>
  );
}
