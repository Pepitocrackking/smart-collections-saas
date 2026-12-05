import { redirect } from "next/navigation";
import type { PaymentMethodsInfo } from "@smart-collections/shared";
import { createClient } from "@/lib/supabase/server";

export type Role = "owner" | "admin" | "viewer";

export type CurrentOrg = {
  id: string;
  name: string;
  webhook_url: string | null;
  manager_email: string | null;
  manager_phone: string | null;
  payment_methods_info: PaymentMethodsInfo;
};

/** Usuario autenticado (validado contra Supabase Auth) o redirección a /login. */
export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, user: data.user };
}

/** Organización activa del usuario (la primera a la que pertenece). null si aún no tiene. */
export async function findOrg() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("organization_members")
    .select(
      "role, organizations(id, name, webhook_url, manager_email, manager_phone, payment_methods_info)",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  const org = data?.organizations;
  if (!data || !org) return { supabase, user, org: null, role: null };
  return {
    supabase,
    user,
    org: {
      ...org,
      payment_methods_info: (org.payment_methods_info ?? {}) as PaymentMethodsInfo,
    } as CurrentOrg,
    role: data.role as Role,
  };
}

/** Igual que findOrg pero redirige a /onboarding si el usuario no tiene organización. */
export async function requireOrg() {
  const ctx = await findOrg();
  if (!ctx.org || !ctx.role) redirect("/onboarding");
  return { supabase: ctx.supabase, user: ctx.user, org: ctx.org, role: ctx.role };
}

export const canWrite = (role: Role) => role === "owner" || role === "admin";
