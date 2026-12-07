import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ThrottlerGuard } from "@nestjs/throttler";
import { timingSafeEqual } from "node:crypto";
import { AuthGuard, type AuthedRequest } from "../auth/auth.guard";
import { DunningService, type RunSummary, type SimulationResult } from "./dunning.service";

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const DAY_MS = 86_400_000;

/** Acepta solo fechas reales YYYY-MM-DD a ±365 días de hoy; undefined = hoy. */
export function parseSimulationDate(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new BadRequestException("La fecha debe tener el formato AAAA-MM-DD.");
  const t = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== value)
    throw new BadRequestException("La fecha no es válida.");
  if (Math.abs(t - Date.now()) > 366 * DAY_MS)
    throw new BadRequestException("La fecha debe estar a menos de un año de hoy.");
  return value;
}

@Controller("dunning")
@UseGuards(ThrottlerGuard)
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

  /**
   * Simulador (dry-run): devuelve los mensajes que saldrían hoy (o en `date`) sin enviar ni guardar
   * nada. `date` (YYYY-MM-DD) permite adelantar el reloj hasta ±1 año para demostrar la cadencia.
   */
  @Post("simulate")
  @HttpCode(200)
  @UseGuards(AuthGuard)
  simulate(
    @Req() req: AuthedRequest,
    @Body() body: { date?: unknown } | undefined,
  ): Promise<SimulationResult> {
    if (req.auth.role === "viewer")
      throw new ForbiddenException("Tu rol no permite simular la cobranza.");
    const date = parseSimulationDate(body?.date);
    return this.dunning.simulate(req.auth.orgId, date);
  }

  /** Para un scheduler externo (cron del hosting): corre todas las organizaciones con `X-Cron-Secret`. */
  @Post("run-all")
  @HttpCode(200)
  async runAll(@Headers("x-cron-secret") secret: string | undefined) {
    this.assertCronSecret(secret);
    return this.dunning.runAll();
  }

  /**
   * Para Vercel Cron, que solo hace `GET` y envía `Authorization: Bearer $CRON_SECRET`.
   * Mismo secreto y misma comparación en tiempo constante que `run-all`.
   */
  @Get("cron")
  async cron(@Headers("authorization") authorization: string | undefined) {
    const bearer = /^Bearer (.+)$/.exec(authorization ?? "")?.[1];
    this.assertCronSecret(bearer);
    return this.dunning.runAll();
  }

  private assertCronSecret(secret: string | undefined): void {
    const expected = this.config.get<string>("CRON_SECRET")?.trim();
    if (!expected) throw new ServiceUnavailableException("CRON_SECRET no está configurado.");
    if (!secret || !safeEqual(secret, expected))
      throw new UnauthorizedException("Secreto inválido.");
  }
}
