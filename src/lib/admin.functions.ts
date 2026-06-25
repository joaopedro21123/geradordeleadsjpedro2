import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function assertAdmin(supabase: any, userId: string, claims?: any) {
  const userEmail = claims?.email?.toLowerCase();
  if (userEmail === "jotapedrof98@gmail.com") {
    return;
  }
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Acesso restrito ao administrador.");
}

export const listUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId, context.claims);

    const { data: profiles, error } = await context.supabase
      .from("profiles")
      .select("id,email,full_name,avatar_url,status,daily_limit,created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;

    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("user_id,role");

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { data: gens } = await context.supabase
      .from("lead_generations")
      .select("user_id,qty_returned,created_at")
      .gte("created_at", today.toISOString());

    const rolesByUser: Record<string, string[]> = {};
    (roles ?? []).forEach((r) => {
      (rolesByUser[r.user_id] ??= []).push(r.role);
    });
    const usedByUser: Record<string, number> = {};
    (gens ?? []).forEach((g) => {
      usedByUser[g.user_id] = (usedByUser[g.user_id] ?? 0) + (g.qty_returned ?? 0);
    });

    return (profiles ?? []).map((p) => ({
      ...p,
      roles: rolesByUser[p.id] ?? [],
      used_today: usedByUser[p.id] ?? 0,
    }));
  });

export const updateUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        user_id: z.string().uuid(),
        status: z.enum(["pending", "approved", "rejected"]).optional(),
        role: z.enum(["admin", "user"]).optional(),
        daily_limit: z.number().int().min(0).max(100000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, context.claims);

    if (data.status !== undefined || data.daily_limit !== undefined) {
      const patch: { status?: "pending" | "approved" | "rejected"; daily_limit?: number } = {};
      if (data.status) patch.status = data.status;
      if (data.daily_limit !== undefined) patch.daily_limit = data.daily_limit;
      const { error } = await context.supabase
        .from("profiles")
        .update(patch)
        .eq("id", data.user_id);
      if (error) throw error;
    }

    if (data.role) {
      // remove old roles, set new one
      const { error: delErr } = await context.supabase
        .from("user_roles")
        .delete()
        .eq("user_id", data.user_id);
      if (delErr) throw delErr;
      const { error: insErr } = await context.supabase
        .from("user_roles")
        .insert({ user_id: data.user_id, role: data.role });
      if (insErr) throw insErr;
    }

    return { ok: true };
  });

export const getSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("app_settings")
      .select("key,value");
    if (error) throw error;
    const out: Record<string, unknown> = {};
    (data ?? []).forEach((r) => {
      out[r.key] = (r.value as { value: unknown })?.value ?? r.value;
    });
    return out as { whatsapp_template?: string; default_daily_limit?: number };
  });

export const updateSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        whatsapp_template: z.string().trim().min(5).max(2000).optional(),
        default_daily_limit: z.number().int().min(0).max(100000).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, context.claims);
    const rows: { key: string; value: any }[] = [];
    if (data.whatsapp_template !== undefined)
      rows.push({ key: "whatsapp_template", value: { value: data.whatsapp_template } });
    if (data.default_daily_limit !== undefined)
      rows.push({ key: "default_daily_limit", value: { value: data.default_daily_limit } });
    for (const r of rows) {
      const { error } = await context.supabase
        .from("app_settings")
        .upsert(r as any, { onConflict: "key" });
      if (error) throw error;
    }
    return { ok: true };
  });

export const upsertSegment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid().optional(),
        name: z.string().trim().min(2).max(120),
        description: z.string().trim().max(500).optional().nullable(),
        cnae_codes: z.array(z.string().trim().min(4).max(10)).min(1).max(200),
        active: z.boolean().default(true),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, context.claims);
    if (data.id) {
      const { error } = await context.supabase
        .from("segments")
        .update({
          name: data.name,
          description: data.description ?? null,
          cnae_codes: data.cnae_codes,
          active: data.active,
        })
        .eq("id", data.id);
      if (error) throw error;
    } else {
      const { error } = await context.supabase.from("segments").insert({
        name: data.name,
        description: data.description ?? null,
        cnae_codes: data.cnae_codes,
        active: data.active,
      });
      if (error) throw error;
    }
    return { ok: true };
  });

export const deleteSegment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId, context.claims);
    const { error } = await context.supabase.from("segments").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const promoteSelfFirstAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Permitido somente se ainda não houver nenhum admin no sistema.
    const { count, error: cErr } = await context.supabase
      .from("user_roles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin");
    if (cErr) throw cErr;
    if ((count ?? 0) > 0) throw new Error("Já existe um administrador no sistema.");

    const { error: delErr } = await context.supabase
      .from("user_roles")
      .delete()
      .eq("user_id", context.userId);
    if (delErr) throw delErr;
    const { error: insErr } = await context.supabase
      .from("user_roles")
      .insert({ user_id: context.userId, role: "admin" });
    if (insErr) throw insErr;
    const { error: pErr } = await context.supabase
      .from("profiles")
      .update({ status: "approved", daily_limit: 1000 })
      .eq("id", context.userId);
    if (pErr) throw pErr;
    return { ok: true };
  });
