import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { SupabaseService } from "../supabase/supabase.service";

export interface AuthContext {
  userId: string;
  orgId: string;
  role: "owner" | "admin" | "viewer";
}

export type AuthedRequest = Request & { auth: AuthContext };

/**
 * Valida el JWT de Supabase del usuario (`Authorization: Bearer …`) y deriva su organización
 * activa (la primera membresía, igual que la web). La org nunca se toma del cliente.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly supabase: SupabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) throw new UnauthorizedException("Falta el token de sesión.");

    const { data: userData, error } = await this.supabase.admin.auth.getUser(token);
    if (error || !userData.user) throw new UnauthorizedException("Sesión inválida o expirada.");

    const { data: membership, error: memberError } = await this.supabase.admin
      .from("organization_members")
      .select("org_id, role")
      .eq("user_id", userData.user.id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (memberError) throw new UnauthorizedException("No se pudo verificar tu organización.");
    if (!membership) throw new UnauthorizedException("No perteneces a ninguna organización.");

    req.auth = {
      userId: userData.user.id,
      orgId: membership.org_id as string,
      role: membership.role as AuthContext["role"],
    };
    return true;
  }
}
