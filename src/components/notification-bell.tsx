import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";

type Notice = {
  id: string; message: string; type: string; loan_id: string | null; read_at: string | null; created_at: string;
};

export function NotificationBell({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["notifications", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications")
        .select("id, message, type, loan_id, read_at, created_at")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return data as Notice[];
    },
    refetchInterval: 30000,
  });
  const markRead = useMutation({
    mutationFn: async (ids: string[]) => {
      if (!ids.length) return;
      const { error } = await supabase.from("notifications")
        .update({ read_at: new Date().toISOString() })
        .in("id", ids).eq("user_id", userId).is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications", userId] }),
    onError: () => toast.error("Não foi possível atualizar as notificações."),
  });
  const notices = query.data ?? [];
  const unread = notices.filter((n) => !n.read_at);
  return (
    <DropdownMenu onOpenChange={(open) => {
      if (open && unread.length) markRead.mutate(unread.map((n) => n.id));
    }}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" aria-label={`Notificações, ${unread.length} não lidas`}>
          <Bell className="size-4" />
          {unread.length > 0 && <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-ember text-[9px] font-bold text-white">{unread.length > 9 ? "9+" : unread.length}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-2rem))]">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0">Notificações</DropdownMenuLabel>
          {unread.length > 0 && <span className="text-[10px] text-muted-foreground">{unread.length} novas</span>}
        </div>
        <DropdownMenuSeparator />
        {query.isLoading ? <p className="px-2 py-4 text-sm text-muted-foreground">Carregando…</p>
          : query.isError ? <p className="px-2 py-4 text-sm text-destructive">Não foi possível carregar.</p>
          : notices.length === 0 ? <p className="px-2 py-5 text-center text-sm text-muted-foreground">Nenhuma notificação por enquanto.</p>
          : notices.map((notice) => (
            <DropdownMenuItem key={notice.id} onSelect={() => { markRead.mutate([notice.id]); if (notice.loan_id) void navigate({ to: "/emprestimos" }); }} className="items-start gap-2 whitespace-normal py-3 cursor-pointer">
              <span className={`mt-1.5 size-2 shrink-0 rounded-full ${notice.read_at ? "bg-border" : "bg-ember"}`} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{notice.message}</span>
                <span className="mt-1 block text-[10px] text-muted-foreground">{new Date(notice.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
              </span>
            </DropdownMenuItem>
          ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/emprestimos" className="flex items-center gap-2 font-medium"><CheckCheck className="size-4" /> Ver empréstimos</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
