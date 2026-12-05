import type { ThrottlerModuleOptions } from "@nestjs/throttler";

/**
 * Límites del portal público (anónimo, la única credencial es el token). Cada endpoint se limita
 * por IP del cliente y por token, así que una IP rotando no puede machacar una misma factura.
 * `RATE_LIMIT_FACTOR` los multiplica (p. ej. 1000 en e2e); por defecto 1.
 */
const factor = () => {
  const n = Number(process.env.RATE_LIMIT_FACTOR);
  return Number.isFinite(n) && n > 0 ? n : 1;
};
const limit = (base: number) => () => Math.max(1, Math.round(base * factor()));

const isGet = (ctx: { switchToHttp(): { getRequest(): { method: string } } }) =>
  ctx.switchToHttp().getRequest().method !== "GET";
const isPost = (ctx: { switchToHttp(): { getRequest(): { method: string } } }) =>
  ctx.switchToHttp().getRequest().method !== "POST";

const byIp = (req: Record<string, unknown>) => String(req.ip ?? "desconocida");
const byToken = (req: Record<string, unknown>) =>
  String((req.params as Record<string, string> | undefined)?.token ?? "sin-token").slice(0, 64);

export const PORTAL_THROTTLING: ThrottlerModuleOptions = {
  errorMessage: "Demasiadas solicitudes. Espera unos minutos e intenta de nuevo.",
  throttlers: [
    { name: "view-ip", ttl: 60_000, limit: limit(60), skipIf: isGet, getTracker: byIp },
    { name: "view-token", ttl: 60_000, limit: limit(30), skipIf: isGet, getTracker: byToken },
    { name: "report-ip", ttl: 600_000, limit: limit(5), skipIf: isPost, getTracker: byIp },
    { name: "report-token", ttl: 3_600_000, limit: limit(10), skipIf: isPost, getTracker: byToken },
  ],
};

/**
 * Límite por IP para los endpoints de cobranza (ejecutar, simular, run-all con secreto): ya exigen
 * sesión o `X-Cron-Secret`, pero esto frena la fuerza bruta del secreto y el abuso de un token robado.
 */
export const DUNNING_THROTTLING: ThrottlerModuleOptions = {
  errorMessage: "Demasiadas solicitudes. Espera un minuto e intenta de nuevo.",
  throttlers: [{ name: "dunning-ip", ttl: 60_000, limit: limit(30), getTracker: byIp }],
};
