import { Injectable } from "@nestjs/common";
import { and, asc, eq, gt, organization_members, sessions, sql } from "@smart-collections/db";
import { DbService } from "../db/db.service";

export interface ResolvedSession {
  userId: string;
  /** Organización activa (la primera membresía, igual que la web) o null si aún no tiene. */
  membership: { orgId: string; role: "owner" | "admin" | "viewer" } | null;
}

/**
 * Resuelve el token de sesión de Better Auth (`auth.sessions.token`, el mismo que la web guarda en su
 * cookie y reenvía como Bearer) a usuario + organización. Comparte base de datos con la web.
 */
@Injectable()
export class SessionResolver {
  constructor(private readonly dbs: DbService) {}

  /** null si el token no existe o la sesión expiró. */
  async resolve(token: string): Promise<ResolvedSession | null> {
    const { admin } = this.dbs.db;
    const [session] = await admin
      .select({ userId: sessions.user_id })
      .from(sessions)
      .where(and(eq(sessions.token, token), gt(sessions.expires_at, sql`now()`)))
      .limit(1);
    if (!session) return null;

    const [member] = await admin
      .select({ orgId: organization_members.org_id, role: organization_members.role })
      .from(organization_members)
      .where(eq(organization_members.user_id, session.userId))
      .orderBy(asc(organization_members.created_at))
      .limit(1);
    return {
      userId: session.userId,
      membership: member
        ? { orgId: member.orgId, role: member.role as "owner" | "admin" | "viewer" }
        : null,
    };
  }
}
