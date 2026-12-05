import "server-only";
import { redirect } from "next/navigation";
import type { PaymentMethodsInfo } from "@smart-collections/shared";
import { asc, eq, organization_members, organizations, type Tx } from "@smart-collections/db";
import { getDb } from "@/lib/db";
import { requireUser } from "@/lib/session";

export type Role = "owner" | "admin" | "viewer";

export type CurrentOrg = {
  id: string;
  name: string;
  webhook_url: string | null;
  manager_email: string | null;
  manager_phone: string | null;
  payment_methods_info: PaymentMethodsInfo;
};

/** Ejecuta `fn` como el usuario (transacción con RLS): igual que usar el cliente de Supabase con su sesión. */
export type RunAsUser = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;

export const runAs =
  (userId: string): RunAsUser =>
  (fn) =>
    getDb().withUser(userId, fn);

/** Organización activa del usuario (la primera a la que pertenece). org = null si aún no tiene. */
export async function findOrg() {
  const { user, token } = await requireUser();
  const run = runAs(user.id);
  const row = await run(async (tx) => {
    const rows = await tx
      .select({
        role: organization_members.role,
        id: organizations.id,
        name: organizations.name,
        webhook_url: organizations.webhook_url,
        manager_email: organizations.manager_email,
        manager_phone: organizations.manager_phone,
        payment_methods_info: organizations.payment_methods_info,
      })
      .from(organization_members)
      .innerJoin(organizations, eq(organizations.id, organization_members.org_id))
      .where(eq(organization_members.user_id, user.id))
      .orderBy(asc(organization_members.created_at))
      .limit(1);
    return rows[0] ?? null;
  });

  if (!row) return { run, user, token, org: null, role: null };
  const { role, ...org } = row;
  return {
    run,
    user,
    token,
    org: {
      ...org,
      payment_methods_info: (org.payment_methods_info ?? {}) as PaymentMethodsInfo,
    } as CurrentOrg,
    role: role as Role,
  };
}

/** Igual que findOrg pero redirige a /onboarding si el usuario no tiene organización. */
export async function requireOrg() {
  const ctx = await findOrg();
  if (!ctx.org || !ctx.role) redirect("/onboarding");
  return { run: ctx.run, user: ctx.user, token: ctx.token, org: ctx.org, role: ctx.role };
}

export const canWrite = (role: Role) => role === "owner" || role === "admin";
