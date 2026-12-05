import { SessionResolver, type ResolvedSession } from "./session-resolver";

/**
 * Doble de `SessionResolver` para los tests de controladores: el token «valido» resuelve a un usuario
 * con ese rol (o sin organización si `role` es null); cualquier otro token es una sesión inválida.
 */
export function fakeSessionResolver(role: "owner" | "admin" | "viewer" | null, userId = "u1") {
  return {
    resolve: (token: string): Promise<ResolvedSession | null> =>
      Promise.resolve(
        token === "valido" ? { userId, membership: role ? { orgId: "org-1", role } : null } : null,
      ),
  } satisfies Pick<SessionResolver, "resolve">;
}
