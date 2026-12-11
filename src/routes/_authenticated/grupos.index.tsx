import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { groupsQuery } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/grupos/")({
  validateSearch: (search: Record<string, unknown>) => ({
    convite: typeof search.convite === "string" ? search.convite : undefined,
  }),
  head: () => pageHead("Grupos — Estante", "Os grupos com quem você compartilha a sua estante."),
  loader: ({ context }) => context.queryClient.ensureQueryData(groupsQuery()),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: GroupsPage,
});

function GroupsPage() {
  const { data: groups } = useSuspenseQuery(groupsQuery());
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { convite } = Route.useSearch();
  const [name, setName] = useState("");
  const [code, setCode] = useState(() => convite ?? "");

  const open = async (groupId: string) => {
    await queryClient.invalidateQueries({ queryKey: ["groups"] });
    await navigate({ to: "/grupos/$groupId", params: { groupId } });
  };

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_group", { p_name: name });
      if (error) throw error;
      return data;
    },
    onSuccess: open,
    onError: (e) => toast.error(friendlyError(e)),
  });

  const join = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("join_group", { p_code: code });
      if (error) throw error;
      return data;
    },
    onSuccess: open,
    onError: (e) => toast.error(friendlyError(e)),
  });

  const submit = (run: () => void) => (e: FormEvent) => {
    e.preventDefault();
    run();
  };

  return (
    <div>
      <h1 className="text-3xl font-semibold sm:text-4xl">Grupos</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Quem está no mesmo grupo vê as estantes uns dos outros e pode pedir livros emprestados.
      </p>

      {convite && (
        <section className="mt-6 rounded-xl border border-primary/30 bg-primary/5 p-4">
          <p className="font-semibold">Você recebeu um convite para um grupo</p>
          <p className="mt-1 text-sm text-muted-foreground">O código já foi preenchido. Confirme para entrar na comunidade.</p>
          <Button className="mt-3" disabled={join.isPending || !code.trim()} onClick={() => join.mutate()}>
            {join.isPending ? "Entrando…" : "Aceitar convite e entrar"}
          </Button>
        </section>
      )}

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <form onSubmit={submit(() => join.mutate())} className="rounded-xl border bg-card p-5">
          <h2 className="text-xl font-semibold">Entrar em um grupo</h2>
          <Label htmlFor="join-code" className="mt-3 block text-sm font-normal text-muted-foreground">
            Código de convite que você recebeu
          </Label>
          <div className="mt-1.5 flex gap-2">
            <Input
              id="join-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Ex.: A1B2C3D4"
              className="uppercase"
              maxLength={8}
              required
            />
            <Button type="submit" disabled={join.isPending}>
              Entrar
            </Button>
          </div>
        </form>

        <form onSubmit={submit(() => create.mutate())} className="rounded-xl border bg-card p-5">
          <h2 className="text-xl font-semibold">Criar um grupo</h2>
          <Label htmlFor="group-name" className="mt-3 block text-sm font-normal text-muted-foreground">
            Nome do grupo
          </Label>
          <div className="mt-1.5 flex gap-2">
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Clube do livro"
              maxLength={80}
              required
            />
            <Button type="submit" variant="secondary" disabled={create.isPending}>
              Criar
            </Button>
          </div>
        </form>
      </div>

      <h2 className="mt-10 text-xl font-semibold">Meus grupos</h2>
      {groups.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Você ainda não participa de nenhum grupo. Crie um e passe o código de convite para os
          amigos.
        </p>
      ) : (
        <ul className="mt-4 divide-y rounded-xl border bg-card">
          {groups.map((g) => (
            <li key={g.id}>
              <Link
                to="/grupos/$groupId"
                params={{ groupId: g.id }}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 transition-colors hover:bg-accent"
              >
                <span className="flex min-w-0 items-center gap-4">
                  <Avatar className="size-14 shrink-0 rounded-xl border border-border shadow-sm">
                    <AvatarImage src={g.avatar_url ?? undefined} alt={g.name} className="object-cover" />
                    <AvatarFallback className="rounded-xl bg-primary/10 text-primary">
                      <Users className="size-6" aria-hidden="true" />
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0">
                    <span className="block truncate font-display text-lg font-semibold">{g.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {g.memberCount} {g.memberCount === 1 ? "pessoa" : "pessoas"}
                    </span>
                    {g.description ? <span className="mt-0.5 block truncate text-xs text-muted-foreground/80">{g.description}</span> : null}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
