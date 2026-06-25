import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

export type Lead = {
  cnpj: string;
  razao_social: string;
  nome_fantasia: string | null;
  cnae_principal: string;
  cnae_descricao: string;
  municipio: string;
  uf: string;
  telefone: string | null;
  email: string | null;
  data_abertura: string; // YYYY-MM-DD
  capital_social: number;
  situacao_cadastral: string;
  porte: string;
};

const filtersSchema = z.object({
  segment_id: z.string().uuid(),
  ufs: z.array(z.string().length(2)).max(27).default([]),
  municipio: z.string().trim().max(120).optional().default(""),
  situacao: z.enum(["ATIVA", "SUSPENSA", "INAPTA", "BAIXADA", "NULA"]).default("ATIVA"),
  capital_min: z.number().min(0).max(1_000_000_000).default(0),
  capital_max: z.number().min(0).max(1_000_000_000).optional(),
  data_abertura_de: z.string().optional(),
  data_abertura_ate: z.string().optional(),
  porte: z.array(z.enum(["MEI", "ME", "EPP", "DEMAIS"])).default([]),
  apenas_celular: z.boolean().default(false),
  com_telefone: z.boolean().default(true),
  com_email: z.boolean().default(false),
  qty: z.number().int().min(1).max(1000),
});

export type LeadFilters = z.infer<typeof filtersSchema>;

export const generateLeads = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => filtersSchema.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const userEmail = context.claims?.email?.toLowerCase();
    const isOwner = userEmail === "jotapedrof98@gmail.com";

    // 1) Perfil + status
    const { data: profile, error: pErr } = await supabase
      .from("profiles")
      .select("status,daily_limit")
      .eq("id", userId)
      .single();
    if (pErr || !profile) throw new Error("Perfil não encontrado");
    if (profile.status !== "approved" && !isOwner) {
      throw new Error("Seu acesso ainda não foi aprovado pelo administrador.");
    }

    // 2) Limite diário
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const { data: todays, error: gErr } = await supabase
      .from("lead_generations")
      .select("qty_returned")
      .eq("user_id", userId)
      .gte("created_at", startOfDay.toISOString());
    if (gErr) throw gErr;
    const used = (todays ?? []).reduce((s, r) => s + (r.qty_returned ?? 0), 0);
    const dailyLimit = isOwner ? 100000 : profile.daily_limit;
    const remaining = dailyLimit - used;
    if (remaining <= 0 && !isOwner) {
      throw new Error(`Limite diário atingido (${profile.daily_limit} leads/dia).`);
    }
    const requested = isOwner ? data.qty : Math.min(data.qty, remaining);

    // 3) Segmento -> CNAEs
    const { data: segment, error: sErr } = await supabase
      .from("segments")
      .select("name,cnae_codes")
      .eq("id", data.segment_id)
      .single();
    if (sErr || !segment) throw new Error("Segmento inválido");

    // 4) Chamada à API
    const apiToken = process.env.CASA_DOS_DADOS_TOKEN || "aa50c7e1b840ea551cb0b1bd29b765514bd8ff537782c4aaa7d5763b9f795fe5bd238ea109b685b4adfc8bdd590ad688d8edc45ac31a5acb76431561cfd802f1";
    if (!apiToken) {
      throw new Error("Token de autenticação da Casa dos Dados não configurado.");
    }

    const leads = await fetchFromCasaDosDados(apiToken, segment.cnae_codes, data, requested);

    // 5) Registra consumo
    await supabase.from("lead_generations").insert({
      user_id: userId,
      filters: data as any,
      qty_requested: data.qty,
      qty_returned: leads.length,
    });

    return {
      leads,
      meta: {
        used_before: used,
        used_after: used + leads.length,
        daily_limit: dailyLimit,
        remaining: Math.max(0, dailyLimit - (used + leads.length)),
        mocked: false,
      },
    };
  });

async function fetchFromCasaDosDados(
  token: string,
  cnaes: string[],
  f: LeadFilters,
  qty: number,
): Promise<Lead[]> {
  const payload: any = {
    pagina: 1,
    limite: qty,
  };

  // 1) ufs
  if (f.ufs && f.ufs.length > 0) {
    payload.uf = f.ufs.map(u => u.toLowerCase());
  }

  // 2) municipio
  if (f.municipio) {
    payload.municipio = [f.municipio.toLowerCase().trim()];
  }

  // 3) situacao
  if (f.situacao) {
    payload.situacao_cadastral = [f.situacao.toUpperCase()];
  }

  // 4) capital_social
  if (f.capital_min || f.capital_max) {
    payload.capital_social = {};
    if (f.capital_min) payload.capital_social.minimo = f.capital_min;
    if (f.capital_max) payload.capital_social.maximo = f.capital_max;
  }

  // 5) data_abertura
  if (f.data_abertura_de || f.data_abertura_ate) {
    payload.data_abertura = {};
    if (f.data_abertura_de) payload.data_abertura.inicio = f.data_abertura_de;
    if (f.data_abertura_ate) payload.data_abertura.fim = f.data_abertura_ate;
  }

  // 6) CNAEs from segment (sanitized)
  if (cnaes && cnaes.length > 0) {
    payload.codigo_atividade_principal = cnaes.map(c => c.replace(/\D/g, ''));
  }

  // 7) Porte
  const codigos: string[] = [];
  if (f.porte.includes("ME")) codigos.push("01");
  if (f.porte.includes("MEI")) codigos.push("01");
  if (f.porte.includes("EPP")) codigos.push("03");
  if (f.porte.includes("DEMAIS")) codigos.push("05");

  if (codigos.length > 0) {
    payload.porte_empresa = { codigos };
  }

  // Exclude optante MEI if ME is checked but MEI is not
  if (f.porte.includes("ME") && !f.porte.includes("MEI")) {
    payload.mei = { excluir_optante: true };
  } else if (f.porte.includes("MEI") && !f.porte.includes("ME")) {
    payload.mei = { somente_optante: true };
  }

  // 8) mais_filtros: com_email, apenas_celular
  const maisFiltros: any = {};
  if (f.com_email) {
    maisFiltros.com_email = true;
  }
  if (f.apenas_celular) {
    maisFiltros.com_telefone = true;
    maisFiltros.somente_celular = true;
  } else if (f.com_telefone) {
    maisFiltros.com_telefone = true;
  }

  if (Object.keys(maisFiltros).length > 0) {
    payload.mais_filtros = maisFiltros;
  }

  const response = await fetch("https://api.casadosdados.com.br/v5/cnpj/pesquisa?tipo_resultado=completo", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": token,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Erro na API Casa dos Dados: ${response.status} - ${errorText}`);
  }

  const resJson = await response.json();
  const items = resJson.cnpjs || [];

  return items.map((item: any) => {
    // 1) Telefone: extract from contato_telefonico
    let telefone: string | null = null;
    if (item.contato_telefonico && item.contato_telefonico.length > 0) {
      const firstPhone = item.contato_telefonico[0];
      const rawDDD = firstPhone.ddd || "";
      const rawNum = firstPhone.numero || "";
      telefone = `${rawDDD}${rawNum}`.replace(/\D/g, "");
    }

    // 2) Email: extract from contato_email
    let email: string | null = null;
    if (item.contato_email && item.contato_email.length > 0) {
      email = item.contato_email[0].email || null;
      if (email) email = email.toLowerCase();
    }

    return {
      cnpj: item.cnpj,
      razao_social: item.razao_social,
      nome_fantasia: item.nome_fantasia || null,
      cnae_principal: item.atividade_principal?.codigo || "",
      cnae_descricao: item.atividade_principal?.descricao || "",
      municipio: item.endereco?.municipio || "",
      uf: item.endereco?.uf || "",
      telefone,
      email,
      data_abertura: item.data_abertura ? item.data_abertura.substring(0, 10) : "",
      capital_social: item.capital_social || 0,
      situacao_cadastral: item.situacao_cadastral?.situacao_atual || "",
      porte: item.porte_empresa?.descricao || "",
    };
  });
}

