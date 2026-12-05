import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { SessionResolver } from "./session-resolver";

export interface AuthContext {
  userId: string;
  orgId: string;
  role: "owner" | "admin" | "viewer";
}

export type AuthedRequest = Request & { auth: AuthContext };

/**
 * Valida el token de sesión de Better Auth (`Authorization: Bearer …`) contra `auth.sessions` y
 * deriva su organización activa (la primera membresía, igual que la web). La org nunca se toma del
 * cliente.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionResolver) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) throw new UnauthorizedException("Falta el token de sesión.");

    let resolved;
    try {
      resolved = await this.sessions.resolve(token);
    } catch {
      throw new UnauthorizedException("No se pudo verificar tu sesión.");
    }
    if (!resolved) throw new UnauthorizedException("Sesión inválida o expirada.");
    if (!resolved.membership)
      throw new UnauthorizedException("No perteneces a ninguna organización.");

    req.auth = {
      userId: resolved.userId,
      orgId: resolved.membership.orgId,
      role: resolved.membership.role,
    };
    return true;
  }
}
