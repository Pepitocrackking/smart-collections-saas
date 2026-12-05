import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";

export type SessionUser = { id: string; email: string };

/** Sesión actual (cookie → `auth.sessions`) o null. Una consulta por petición (React cache). */
export const getSession = cache(async () => {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  return {
    user: { id: session.user.id, email: session.user.email } satisfies SessionUser,
    // token en claro de la sesión: se reenvía como Bearer al API de NestJS (misma base de datos)
    token: session.session.token,
  };
});

/** Usuario autenticado o redirección a /login. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
