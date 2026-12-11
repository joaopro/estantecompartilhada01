import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError } from "@/lib/errors";
import { profileQuery } from "@/lib/queries";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => pageHead("Perfil — Estante", "O nome que os seus grupos veem na Estante."),
  loader: ({ context }) => context.queryClient.ensureQueryData(profileQuery(context.user.id)),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ProfilePage,
});

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const { data: profile } = useSuspenseQuery(profileQuery(user.id));
  const queryClient = useQueryClient();
  const [name, setName] = useState(profile?.display_name ?? "");

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name.trim() })
        .eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      toast.success("Perfil salvo.");
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  return (
    <div className="max-w-md">
      <h1 className="text-3xl font-semibold sm:text-4xl">Perfil</h1>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="profile-name">Nome que os grupos veem</Label>
          <Input
            id="profile-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-email">E-mail</Label>
          <Input id="profile-email" value={user.email} readOnly disabled />
        </div>
        <Button type="submit" disabled={save.isPending}>
          Salvar
        </Button>
      </form>
    </div>
  );
}
