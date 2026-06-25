import { createFileRoute, Link } from "@tanstack/react-router";
import { Sparkles, Filter, MessageCircle, Shield, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Gerador de Leads — Leads B2B qualificados" },
      { name: "description", content: "Encontre empresas por segmento, região e perfil. Contato direto via WhatsApp." },
      { property: "og:title", content: "Gerador de Leads" },
      { property: "og:description", content: "Encontre empresas por segmento, região e perfil. Contato direto via WhatsApp." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="text-sm font-semibold">Gerador de Leads</span>
          </div>
          <Button asChild size="sm">
            <Link to="/auth">Entrar</Link>
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 py-20 md:py-28">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Plataforma privada — acesso por aprovação
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight md:text-6xl">
            Leads B2B qualificados <span className="text-accent">na hora</span>.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            Encontre empresas por segmento, região, faturamento e perfil de
            atividade. Receba telefone, email e CNPJ — e fale direto no WhatsApp
            com um clique.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/auth">
                Solicitar acesso <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="mt-20 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: Filter,
              title: "Filtros estratégicos",
              text: "Segmento, UF, município, situação, capital social, porte, data de abertura e mais.",
            },
            {
              icon: MessageCircle,
              title: "WhatsApp 1 clique",
              text: "Abre conversa com o celular do CNPJ e mensagem padrão pronta.",
            },
            {
              icon: Shield,
              title: "Acesso controlado",
              text: "Cada usuário é aprovado individualmente com limite diário de leads.",
            },
          ].map((f) => (
            <div key={f.title} className="rounded-xl border bg-card p-5">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-accent/10 text-accent">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-3 font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        Developed by <span className="font-medium text-foreground">JPedro</span>
      </footer>
    </div>
  );
}
