import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Search, Phone, Mail, MessageCircle, Download, Loader2, Filter, AlertCircle, Copy,
} from "lucide-react";

import { AppHeader, AppFooter } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import { generateLeads, type Lead } from "@/lib/leads.functions";
import { getSettings } from "@/lib/admin.functions";

const UF_LIST = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
const PORTES = ["MEI", "ME", "EPP", "DEMAIS"] as const;

export const Route = createFileRoute("/_authenticated/app")({
  component: GeneratorPage,
});

function GeneratorPage() {
  const router = useRouter();
  const { profile, loading } = useProfile();

  useEffect(() => {
    if (!loading && profile && profile.status !== "approved") {
      router.navigate({ to: "/pending", replace: true });
    }
  }, [profile, loading, router]);

  if (loading || !profile) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Carregando...</div>;
  }
  if (profile.status !== "approved") return null;

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:py-8">
        <Generator />
      </main>
      <AppFooter />
    </div>
  );
}

function Generator() {
  const generate = useServerFn(generateLeads);
  const getSettingsFn = useServerFn(getSettings);

  const segmentsQuery = useQuery({
    queryKey: ["segments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("segments")
        .select("id,name,description,cnae_codes,active")
        .eq("active", true)
        .order("sort_order");
      if (error) throw error;
      return data;
    },
  });
  const settingsQuery = useQuery({
    queryKey: ["settings"],
    queryFn: () => getSettingsFn(),
  });

  const [filters, setFilters] = useState({
    segment_id: "",
    ufs: [] as string[],
    municipio: "",
    situacao: "ATIVA" as "ATIVA" | "SUSPENSA" | "INAPTA" | "BAIXADA" | "NULA",
    capital_min: 0,
    capital_max: undefined as number | undefined,
    data_abertura_de: "",
    data_abertura_ate: "",
    porte: [] as ("MEI" | "ME" | "EPP" | "DEMAIS")[],
    apenas_celular: false,
    com_telefone: true,
    com_email: false,
    qty: 50,
  });

  const [results, setResults] = useState<Lead[] | null>(null);
  const [meta, setMeta] = useState<{ used_after: number; daily_limit: number; remaining: number; mocked: boolean } | null>(null);

  const runMutation = useMutation({
    mutationFn: async () => {
      if (!filters.segment_id) throw new Error("Escolha um segmento");
      return await generate({
        data: {
          ...filters,
          data_abertura_de: filters.data_abertura_de || undefined,
          data_abertura_ate: filters.data_abertura_ate || undefined,
          capital_max: filters.capital_max ?? undefined,
        },
      });
    },
    onSuccess: (res) => {
      setResults(res.leads);
      setMeta(res.meta);
      if (res.meta.mocked) {
        toast.info("Modo demonstração", {
          description: "Resultados simulados. Conecte a API para leads reais.",
        });
      } else {
        toast.success(`${res.leads.length} leads gerados`);
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  function toggleUF(uf: string) {
    setFilters((f) => ({
      ...f,
      ufs: f.ufs.includes(uf) ? f.ufs.filter((x) => x !== uf) : [...f.ufs, uf],
    }));
  }
  function togglePorte(p: typeof PORTES[number]) {
    setFilters((f) => ({
      ...f,
      porte: f.porte.includes(p) ? f.porte.filter((x) => x !== p) : [...f.porte, p],
    }));
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      {/* Filtros */}
      <aside className="rounded-2xl border bg-card p-5">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-accent" />
          <h2 className="font-semibold">Filtros</h2>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <Label>Segmento *</Label>
            <Select value={filters.segment_id} onValueChange={(v) => setFilters({ ...filters, segment_id: v })}>
              <SelectTrigger><SelectValue placeholder="Escolha um segmento" /></SelectTrigger>
              <SelectContent>
                {(segmentsQuery.data ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label>UF</Label>
            <div className="mt-1 flex flex-wrap gap-1">
              {UF_LIST.map((uf) => (
                <button
                  type="button"
                  key={uf}
                  onClick={() => toggleUF(uf)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                    filters.ufs.includes(uf)
                      ? "border-accent bg-accent text-accent-foreground"
                      : "bg-background hover:bg-muted"
                  }`}
                >
                  {uf}
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="municipio">Município</Label>
            <Input id="municipio" placeholder="Ex.: São Paulo"
              value={filters.municipio}
              onChange={(e) => setFilters({ ...filters, municipio: e.target.value })} />
          </div>

          <div>
            <Label>Situação cadastral</Label>
            <Select value={filters.situacao} onValueChange={(v) => setFilters({ ...filters, situacao: v as any })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ATIVA">Ativa</SelectItem>
                <SelectItem value="SUSPENSA">Suspensa</SelectItem>
                <SelectItem value="INAPTA">Inapta</SelectItem>
                <SelectItem value="BAIXADA">Baixada</SelectItem>
                <SelectItem value="NULA">Nula</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Capital mín. (R$)</Label>
              <Input type="number" min={0} value={filters.capital_min}
                onChange={(e) => setFilters({ ...filters, capital_min: Number(e.target.value) || 0 })} />
            </div>
            <div>
              <Label>Capital máx. (R$)</Label>
              <Input type="number" min={0} placeholder="—"
                value={filters.capital_max ?? ""}
                onChange={(e) => setFilters({ ...filters, capital_max: e.target.value ? Number(e.target.value) : undefined })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Aberta de</Label>
              <Input type="date" value={filters.data_abertura_de}
                onChange={(e) => setFilters({ ...filters, data_abertura_de: e.target.value })} />
            </div>
            <div>
              <Label>até</Label>
              <Input type="date" value={filters.data_abertura_ate}
                onChange={(e) => setFilters({ ...filters, data_abertura_ate: e.target.value })} />
            </div>
          </div>

          <div>
            <Label>Porte</Label>
            <div className="mt-1 flex flex-wrap gap-1">
              {PORTES.map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => togglePorte(p)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                    filters.porte.includes(p)
                      ? "border-accent bg-accent text-accent-foreground"
                      : "bg-background hover:bg-muted"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-lg border bg-background p-3">
            <Row label="Possui telefone" checked={filters.com_telefone}
              onCheckedChange={(v) => setFilters({ ...filters, com_telefone: v })} />
            <Row label="Apenas celular (9...)" checked={filters.apenas_celular}
              onCheckedChange={(v) => setFilters({ ...filters, apenas_celular: v })} />
            <Row label="Possui email" checked={filters.com_email}
              onCheckedChange={(v) => setFilters({ ...filters, com_email: v })} />
          </div>

          <div>
            <Label htmlFor="qty">Quantidade de leads</Label>
            <Input id="qty" type="number" min={1} max={1000}
              value={filters.qty}
              onChange={(e) => setFilters({ ...filters, qty: Math.max(1, Math.min(1000, Number(e.target.value) || 1)) })} />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Respeita o limite diário definido pelo administrador.
            </p>
          </div>

          <Button className="w-full" disabled={runMutation.isPending || !filters.segment_id}
            onClick={() => runMutation.mutate()}>
            {runMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Gerar leads
          </Button>
        </div>
      </aside>

      {/* Resultados */}
      <section className="space-y-4">
        {meta && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3 text-sm">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{results?.length ?? 0} leads</Badge>
              <span className="text-muted-foreground">
                Consumo hoje: <b className="text-foreground">{meta.used_after}</b> / {meta.daily_limit}
              </span>
              {meta.mocked && (
                <Badge variant="outline" className="border-warning/40 text-warning">
                  <AlertCircle className="mr-1 h-3 w-3" /> demonstração
                </Badge>
              )}
            </div>
            {results && results.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => exportCSV(results)}>
                <Download className="mr-2 h-4 w-4" /> Exportar CSV
              </Button>
            )}
          </div>
        )}

        {!results && (
          <div className="grid min-h-[400px] place-items-center rounded-2xl border border-dashed bg-card/50 text-center">
            <div className="max-w-sm p-6">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/10 text-accent">
                <Search className="h-5 w-5" />
              </div>
              <h3 className="mt-3 font-semibold">Configure os filtros e gere leads</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Comece escolhendo o segmento, depois ajuste UF, situação, porte e quantidade.
              </p>
            </div>
          </div>
        )}

        {results && results.length === 0 && (
          <div className="rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground">
            Nenhum lead encontrado para esses filtros.
          </div>
        )}

        {results && results.length > 0 && (
          <ResultsTable leads={results} whatsappTemplate={settingsQuery.data?.whatsapp_template ?? ""} />
        )}
      </section>
    </div>
  );
}

function Row({ label, checked, onCheckedChange }: { label: string; checked: boolean; onCheckedChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between">
      <Label className="text-sm font-normal">{label}</Label>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

function ResultsTable({ leads, whatsappTemplate }: { leads: Lead[]; whatsappTemplate: string }) {
  const tpl = useMemo(() => whatsappTemplate || "Olá, {razao_social}!", [whatsappTemplate]);

  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Empresa</th>
              <th className="px-4 py-3">Local</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Abertura</th>
              <th className="px-4 py-3">Porte</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {leads.map((l) => (
              <tr key={l.cnpj} className="hover:bg-muted/30">
                <td className="px-4 py-3">
                  <div className="font-medium leading-tight">{l.razao_social}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">{formatCNPJ(l.cnpj)}</div>
                </td>
                <td className="px-4 py-3">{l.municipio}/{l.uf}</td>
                <td className="px-4 py-3">{l.telefone ? formatPhone(l.telefone) : <span className="text-muted-foreground">—</span>}</td>
                <td className="px-4 py-3">{l.email ?? <span className="text-muted-foreground">—</span>}</td>
                <td className="px-4 py-3 text-xs">{l.data_abertura}</td>
                <td className="px-4 py-3"><Badge variant="outline">{l.porte}</Badge></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="icon" title="Copiar CNPJ"
                      onClick={() => { navigator.clipboard.writeText(l.cnpj); toast.success("CNPJ copiado"); }}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                    {l.telefone && (
                      <Button variant="ghost" size="icon" title="Copiar telefone"
                        onClick={() => { navigator.clipboard.writeText(l.telefone!); toast.success("Telefone copiado"); }}>
                        <Phone className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {l.email && (
                      <Button variant="ghost" size="icon" title="Copiar email"
                        onClick={() => { navigator.clipboard.writeText(l.email!); toast.success("Email copiado"); }}>
                        <Mail className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {l.telefone && (
                      <Button variant="default" size="icon" title="Abrir WhatsApp"
                        className="bg-[#25D366] text-white hover:bg-[#1ebe5c]"
                        onClick={() => openWhatsApp(l, tpl)}>
                        <MessageCircle className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function openWhatsApp(l: Lead, tpl: string) {
  if (!l.telefone) return;
  const phone = "55" + l.telefone.replace(/\D/g, "");
  const msg = tpl
    .replace(/{razao_social}/g, l.razao_social)
    .replace(/{nome_fantasia}/g, l.nome_fantasia ?? l.razao_social)
    .replace(/{municipio}/g, l.municipio)
    .replace(/{uf}/g, l.uf)
    .replace(/{cnpj}/g, formatCNPJ(l.cnpj));
  window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

function formatCNPJ(c: string) {
  const v = c.replace(/\D/g, "").padStart(14, "0");
  return `${v.slice(0,2)}.${v.slice(2,5)}.${v.slice(5,8)}/${v.slice(8,12)}-${v.slice(12,14)}`;
}
function formatPhone(p: string) {
  const v = p.replace(/\D/g, "");
  if (v.length === 11) return `(${v.slice(0,2)}) ${v.slice(2,7)}-${v.slice(7)}`;
  if (v.length === 10) return `(${v.slice(0,2)}) ${v.slice(2,6)}-${v.slice(6)}`;
  return p;
}
function exportCSV(leads: Lead[]) {
  const headers = ["CNPJ","Razão Social","Nome Fantasia","UF","Município","Telefone","Email","Data Abertura","Capital Social","Situação","Porte","CNAE"];
  const rows = leads.map((l) => [
    formatCNPJ(l.cnpj), l.razao_social, l.nome_fantasia ?? "", l.uf, l.municipio,
    l.telefone ? formatPhone(l.telefone) : "", l.email ?? "", l.data_abertura,
    String(l.capital_social), l.situacao_cadastral, l.porte, l.cnae_descricao,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `leads-${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
