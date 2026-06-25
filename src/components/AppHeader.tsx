import { Link, useRouter } from "@tanstack/react-router";
import { LogOut, Shield, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/useProfile";
import { useQueryClient } from "@tanstack/react-query";

export function AppHeader() {
  const { profile, isAdmin } = useProfile();
  const router = useRouter();
  const qc = useQueryClient();

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  }

  return (
    <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <Link to="/app" className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Gerador de Leads</div>
            <div className="text-[11px] text-muted-foreground">
              {profile?.full_name ?? profile?.email ?? "—"}
            </div>
          </div>
        </Link>

        <nav className="flex items-center gap-1">
          {isAdmin && (
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin">
                <Shield className="mr-1.5 h-4 w-4" /> Administração
              </Link>
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={signOut}>
            <LogOut className="mr-1.5 h-4 w-4" /> Sair
          </Button>
        </nav>
      </div>
    </header>
  );
}

export function AppFooter() {
  return (
    <footer className="border-t py-6 text-center text-xs text-muted-foreground">
      Developed by <span className="font-medium text-foreground">JPedro</span>
    </footer>
  );
}
