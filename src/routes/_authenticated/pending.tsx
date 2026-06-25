import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Clock, LogOut, XCircle } from "lucide-react";
import { useProfile } from "@/hooks/useProfile";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

export const Route = createFileRoute("/_authenticated/pending")({
  component: PendingPage,
});

function PendingPage() {
  const { profile, loading, refetch } = useProfile();
  const router = useRouter();
  const qc = useQueryClient();

  // Re-checa a cada 15s se o admin já aprovou
  useEffect(() => {
    const t = setInterval(() => refetch(), 15000);
    return () => clearInterval(t);
  }, [refetch]);

  useEffect(() => {
    if (profile?.status === "approved") router.navigate({ to: "/app", replace: true });
  }, [profile?.status, router]);

  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Carregando...</div>;

  const rejected = profile?.status === "rejected";

  async function signOut() {
    qc.clear();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
        <div className={`mx-auto grid h-14 w-14 place-items-center rounded-full ${rejected ? "bg-destructive/10 text-destructive" : "bg-accent/10 text-accent"}`}>
          {rejected ? <XCircle className="h-6 w-6" /> : <Clock className="h-6 w-6" />}
        </div>
        <h1 className="mt-4 text-xl font-semibold">
          {rejected ? "Acesso não aprovado" : "Aguardando aprovação"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {rejected
            ? "Seu cadastro foi reprovado. Faça um novo cadastro ou tente logar novamente para solicitar acesso de novo."
            : "Seu cadastro foi recebido. Assim que o administrador aprovar, esta tela libera o gerador automaticamente."}
        </p>
        <p className="mt-4 text-xs text-muted-foreground">{profile?.email}</p>
        <Button variant="outline" className="mt-6 w-full" onClick={signOut}>
          <LogOut className="mr-2 h-4 w-4" /> Sair
        </Button>
      </div>
    </div>
  );
}
