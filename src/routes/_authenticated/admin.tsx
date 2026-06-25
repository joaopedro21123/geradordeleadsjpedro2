import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Crown, Users, Cog, Layers, ShieldCheck, Trash2, Plus, MessageSquare, Save } from "lucide-react";

import { AppHeader, AppFooter } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import {
  listUsers, updateUser, getSettings, updateSettings,
  upsertSegment, deleteSegment, promoteSelfFirstAdmin,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminPage,
});

function AdminPage() {
  const router = useRouter();
  const { user, isAdmin, loading, refetch } = useProfile();
  const promote = useServerFn(promoteSelfFirstAdmin);
  const [promoting, setPromoting] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.navigate({ to: "/auth", replace: true });
  }, [user, loading, router]);

  if (loading) return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Carregando...</div>;

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col">
        <AppHeader />
        <main className="mx-auto w-full max-w-md flex-1 px-4 py-12">
          <div className="rounded-2xl border bg-card p-6 text-center">
            <Crown className="mx-auto h-8 w-8 text-warning" />
            <h2 className="mt-3 text-lg font-semibold">Acesso restrito</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Esta área é exclusiva para administradores.
            </p>
            <p className="mt-4 text-xs text-muted-foreground">
              Se você é o primeiro administrador do sistema, promova-se agora:
            </p>
            <Button
              className="mt-3"
              disabled={promoting}
              onClick={async () => {
                setPromoting(true);
                try {
                  await promote();
                  toast.success("Você agora é administrador.");
                  refetch();
                } catch (e: any) {
                  toast.error(e.message ?? "Falha");
                } finally {
                  setPromoting(false);
                }
              }}
            >
              <ShieldCheck className="mr-2 h-4 w-4" /> Tornar-me administrador
            </Button>
          </div>
        </main>
        <AppFooter />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:py-8">
        <h1 className="text-2xl font-semibold">Administração</h1>
        <p className="text-sm text-muted-foreground">Gerencie acessos, mensagem do WhatsApp e segmentos.</p>

        <Tabs defaultValue="users" className="mt-6">
          <TabsList>
            <TabsTrigger value="users"><Users className="mr-1.5 h-4 w-4" />Usuários</TabsTrigger>
            <TabsTrigger value="whatsapp"><MessageSquare className="mr-1.5 h-4 w-4" />WhatsApp</TabsTrigger>
            <TabsTrigger value="segments"><Layers className="mr-1.5 h-4 w-4" />Segmentos</TabsTrigger>
            <TabsTrigger value="settings"><Cog className="mr-1.5 h-4 w-4" />Configurações</TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="mt-4"><UsersTab /></TabsContent>
          <TabsContent value="whatsapp" className="mt-4"><WhatsAppTab /></TabsContent>
          <TabsContent value="segments" className="mt-4"><SegmentsTab /></TabsContent>
          <TabsContent value="settings" className="mt-4"><SettingsTab /></TabsContent>
        </Tabs>
      </main>
      <AppFooter />
    </div>
  );
}

/* -------------------- Usuários -------------------- */
function UsersTab() {
  const list = useServerFn(listUsers);
  const update = useServerFn(updateUser);
  const qc = useQueryClient();

  const q = useQuery({ queryKey: ["admin-users"], queryFn: () => list() });
  const m = useMutation({
    mutationFn: (vars: { user_id: string; status?: "pending" | "approved" | "rejected"; role?: "admin" | "user"; daily_limit?: number }) => update({ data: vars }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  if (q.isLoading) return <div className="text-sm text-muted-foreground">Carregando...</div>;

  const users = q.data ?? [];
  const pending = users.filter((u) => u.status === "pending");
  const approved = users.filter((u) => u.status === "approved");
  const rejected = users.filter((u) => u.status === "rejected");

  return (
    <div className="space-y-6">
      {pending.length > 0 && (
        <Section title={`Aguardando aprovação (${pending.length})`}>
          {pending.map((u) => (
            <UserRow key={u.id} u={u}
              onApprove={() => m.mutate({ user_id: u.id, status: "approved" })}
              onReject={() => m.mutate({ user_id: u.id, status: "rejected" })}
              onRoleChange={(r: "admin" | "user") => m.mutate({ user_id: u.id, role: r })}
              onLimitChange={(n: number) => m.mutate({ user_id: u.id, daily_limit: n })}
            />
          ))}
        </Section>
      )}

      <Section title={`Aprovados (${approved.length})`}>
        {approved.length === 0 && <Empty text="Nenhum usuário aprovado ainda." />}
        {approved.map((u) => (
          <UserRow key={u.id} u={u}
            onApprove={() => m.mutate({ user_id: u.id, status: "approved" })}
            onReject={() => m.mutate({ user_id: u.id, status: "rejected" })}
            onRoleChange={(r: "admin" | "user") => m.mutate({ user_id: u.id, role: r })}
            onLimitChange={(n: number) => m.mutate({ user_id: u.id, daily_limit: n })}
          />
        ))}
      </Section>

      {rejected.length > 0 && (
        <Section title={`Reprovados (${rejected.length})`}>
          {rejected.map((u) => (
            <UserRow key={u.id} u={u}
              onApprove={() => m.mutate({ user_id: u.id, status: "approved" })}
              onReject={() => m.mutate({ user_id: u.id, status: "rejected" })}
              onRoleChange={(r: "admin" | "user") => m.mutate({ user_id: u.id, role: r })}
              onLimitChange={(n: number) => m.mutate({ user_id: u.id, daily_limit: n })}
            />
          ))}
        </Section>
      )}
    </div>
  );
}

function UserRow({ u, onApprove, onReject, onRoleChange, onLimitChange }: any) {
  const [limit, setLimit] = useState<number>(u.daily_limit);
  const role = u.roles?.includes("admin") ? "admin" : "user";

  return (
    <div className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-[1fr_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate font-medium">{u.full_name || u.email}</span>
          <StatusBadge status={u.status} />
          {role === "admin" && <Badge className="bg-warning/20 text-warning-foreground"><Crown className="mr-1 h-3 w-3" />admin</Badge>}
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">{u.email}</div>
        <div className="mt-1 text-xs text-muted-foreground">
          Consumo hoje: <b className="text-foreground">{u.used_today}</b> / {u.daily_limit}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Label className="text-xs">Limite/dia</Label>
          <Input type="number" min={0} className="h-8 w-24" value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            onBlur={() => limit !== u.daily_limit && onLimitChange(limit)} />
        </div>

        <Select value={role} onValueChange={onRoleChange}>
          <SelectTrigger className="h-8 w-[120px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="user">Usuário</SelectItem>
            <SelectItem value="admin">Administrador</SelectItem>
          </SelectContent>
        </Select>

        {u.status !== "approved" && (
          <Button size="sm" onClick={onApprove}>Aprovar</Button>
        )}
        {u.status !== "rejected" && (
          <Button size="sm" variant="outline" onClick={onReject}>Reprovar</Button>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    pending: "bg-warning/15 text-warning-foreground border-warning/30",
    approved: "bg-success/15 text-success border-success/30",
    rejected: "bg-destructive/15 text-destructive border-destructive/30",
  };
  const txt: Record<string, string> = { pending: "Pendente", approved: "Aprovado", rejected: "Reprovado" };
  return <Badge variant="outline" className={map[status]}>{txt[status]}</Badge>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-muted-foreground">{title}</h3>
      <div className="space-y-2">{children}</div>
    </div>
  );
}
function Empty({ text }: { text: string }) {
  return <div className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">{text}</div>;
}

/* -------------------- WhatsApp -------------------- */
function WhatsAppTab() {
  const get = useServerFn(getSettings);
  const update = useServerFn(updateSettings);
  const q = useQuery({ queryKey: ["settings"], queryFn: () => get() });
  const [val, setVal] = useState("");
  useEffect(() => { if (q.data?.whatsapp_template) setVal(q.data.whatsapp_template); }, [q.data]);

  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => update({ data: { whatsapp_template: val } }),
    onSuccess: () => { toast.success("Mensagem salva"); qc.invalidateQueries({ queryKey: ["settings"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="rounded-2xl border bg-card p-5">
        <h3 className="font-semibold">Mensagem padrão do WhatsApp</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Esta mensagem aparece quando o usuário clica no botão WhatsApp em um lead.
        </p>
        <Textarea className="mt-4 min-h-[180px]" value={val} onChange={(e) => setVal(e.target.value)} maxLength={2000} />
        <Button className="mt-3" onClick={() => m.mutate()} disabled={m.isPending}>
          <Save className="mr-2 h-4 w-4" /> Salvar mensagem
        </Button>
      </div>
      <div className="rounded-2xl border bg-card p-5 text-sm">
        <h4 className="font-semibold">Placeholders disponíveis</h4>
        <ul className="mt-2 space-y-1 font-mono text-xs text-muted-foreground">
          <li>{"{razao_social}"}</li>
          <li>{"{nome_fantasia}"}</li>
          <li>{"{municipio}"}</li>
          <li>{"{uf}"}</li>
          <li>{"{cnpj}"}</li>
        </ul>
      </div>
    </div>
  );
}

/* -------------------- Segmentos -------------------- */
function SegmentsTab() {
  const upsert = useServerFn(upsertSegment);
  const del = useServerFn(deleteSegment);
  const qc = useQueryClient();

  const q = useQuery({
    queryKey: ["admin-segments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("segments")
        .select("id,name,description,cnae_codes,active,sort_order")
        .order("sort_order");
      if (error) throw error;
      return data;
    },
  });

  const mUpsert = useMutation({
    mutationFn: (vars: { id?: string; name: string; description?: string | null; cnae_codes: string[]; active: boolean }) => upsert({ data: vars }),
    onSuccess: () => { toast.success("Segmento salvo"); qc.invalidateQueries({ queryKey: ["admin-segments"] }); qc.invalidateQueries({ queryKey: ["segments"] }); },
    onError: (e: any) => toast.error(e.message),
  });
  const mDel = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => { toast.success("Segmento removido"); qc.invalidateQueries({ queryKey: ["admin-segments"] }); qc.invalidateQueries({ queryKey: ["segments"] }); },
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <SegmentDialog onSave={(v) => mUpsert.mutate(v)} trigger={<Button><Plus className="mr-2 h-4 w-4" />Novo segmento</Button>} />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {(q.data ?? []).map((s) => (
          <div key={s.id} className="rounded-xl border bg-card p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-medium">{s.name}</h4>
                  {!s.active && <Badge variant="outline">inativo</Badge>}
                </div>
                {s.description && <p className="text-xs text-muted-foreground">{s.description}</p>}
              </div>
              <div className="flex gap-1">
                <SegmentDialog
                  initial={s}
                  onSave={(v) => mUpsert.mutate({ ...v, id: s.id })}
                  trigger={<Button variant="outline" size="sm">Editar</Button>}
                />
                <Button variant="ghost" size="icon" onClick={() => {
                  if (confirm(`Remover "${s.name}"?`)) mDel.mutate(s.id);
                }}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {s.cnae_codes.map((c) => (
                <span key={c} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">{c}</span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SegmentDialog({ initial, onSave, trigger }: { initial?: any; onSave: (v: any) => void; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initial?.name ?? "");
  const [desc, setDesc] = useState(initial?.description ?? "");
  const [codes, setCodes] = useState((initial?.cnae_codes ?? []).join(", "));
  const [active, setActive] = useState(initial?.active ?? true);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{initial ? "Editar segmento" : "Novo segmento"}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Nome</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </div>
          <div>
            <Label>Descrição (opcional)</Label>
            <Input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} />
          </div>
          <div>
            <Label>Códigos CNAE (separados por vírgula)</Label>
            <Textarea value={codes} onChange={(e) => setCodes(e.target.value)} placeholder="5611201, 5611203, 5611204"
              className="font-mono text-xs" />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-2">
            <Label className="text-sm">Ativo</Label>
            <Switch checked={active} onCheckedChange={setActive} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button onClick={() => {
            const parsed = codes.split(/[,\s]+/).map((s: string) => s.trim()).filter(Boolean);
            if (!name.trim() || parsed.length === 0) { toast.error("Preencha nome e CNAEs"); return; }
            onSave({ name: name.trim(), description: desc.trim() || null, cnae_codes: parsed, active });
            setOpen(false);
          }}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------- Configurações -------------------- */
function SettingsTab() {
  const get = useServerFn(getSettings);
  const update = useServerFn(updateSettings);
  const q = useQuery({ queryKey: ["settings"], queryFn: () => get() });
  const [limit, setLimit] = useState<number>(50);
  useEffect(() => { if (q.data?.default_daily_limit !== undefined) setLimit(Number(q.data.default_daily_limit)); }, [q.data]);

  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => update({ data: { default_daily_limit: limit } }),
    onSuccess: () => { toast.success("Configuração salva"); qc.invalidateQueries({ queryKey: ["settings"] }); },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="max-w-md rounded-2xl border bg-card p-5">
      <h3 className="font-semibold">Limite diário padrão</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Quantos leads cada novo usuário poderá gerar por dia ao se cadastrar.
      </p>
      <div className="mt-4 flex items-end gap-2">
        <div className="flex-1">
          <Label>Leads / dia</Label>
          <Input type="number" min={0} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
        </div>
        <Button onClick={() => m.mutate()} disabled={m.isPending}>
          <Save className="mr-2 h-4 w-4" /> Salvar
        </Button>
      </div>
    </div>
  );
}
