import {
  Controller,
  ForbiddenException,
  Headers,
  HttpCode,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { timingSafeEqual } from "node:crypto";
import { AuthGuard, type AuthedRequest } from "../auth/auth.guard";
import { DunningService, type RunSummary } from "./dunning.service";

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

@Controller("dunning")
export class DunningController {
  constructor(
    private readonly dunning: DunningService,
    private readonly config: ConfigService,
  ) {}

  /** «Ejecutar ahora» desde el panel: corre el motor solo para tu organización (owner/admin). */
  @Post("run")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  run(@Req() req: AuthedRequest): Promise<RunSummary> {
    if (req.auth.role === "viewer")
      throw new ForbiddenException("Tu rol no permite ejecutar la cobranza.");
    return this.dunning.runForOrg(req.auth.orgId);
  }

  /** Para un scheduler externo (cron del hosting): corre todas las organizaciones con `X-Cron-Secret`. */
  @Post("run-all")
  @HttpCode(200)
  async runAll(@Headers("x-cron-secret") secret: string | undefined) {
    const expected = this.config.get<string>("CRON_SECRET")?.trim();
    if (!expected) throw new ServiceUnavailableException("CRON_SECRET no está configurado.");
    if (!secret || !safeEqual(secret, expected))
      throw new UnauthorizedException("Secreto inválido.");
    return this.dunning.runAll();
  }
}
