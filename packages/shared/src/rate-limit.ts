/**
 * Límite de intentos por ventana fija, con almacenamiento intercambiable (memoria para tests y
 * desarrollo, Postgres en producción: ver `packages/db`). Lo usan las acciones de login, registro y
 * recuperación de contraseña de la web.
 */
export interface RateLimitStore {
  /** Cuenta un intento en la ventana de `windowSec` segundos y devuelve el total y el tiempo restante. */
  hit(key: string, windowSec: number): Promise<{ hits: number; resetInSec: number }>;
  /** Olvida el contador de la clave (p. ej. tras un login correcto). */
  reset(key: string): Promise<void>;
}

export interface RateLimitRule {
  key: string;
  max: number;
  windowSec: number;
}

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSec: number };

/**
 * Cuenta un intento en cada regla. Si alguna se pasa del máximo, bloquea y dice cuánto esperar (el
 * mayor de los tiempos de las reglas excedidas). Todas las reglas cuentan aunque una ya bloquee, así
 * un atacante no «gana» intentos gratis en las demás.
 */
export async function checkRateLimits(
  store: RateLimitStore,
  rules: RateLimitRule[],
): Promise<RateLimitDecision> {
  let retryAfterSec = 0;
  for (const rule of rules) {
    const { hits, resetInSec } = await store.hit(rule.key, rule.windowSec);
    if (hits > rule.max) retryAfterSec = Math.max(retryAfterSec, resetInSec);
  }
  return retryAfterSec > 0 ? { allowed: false, retryAfterSec } : { allowed: true };
}

/** Almacén en memoria (un proceso). Para tests y desarrollo; en producción usa el de Postgres. */
export function createMemoryRateLimitStore(now: () => number = Date.now): RateLimitStore {
  const entries = new Map<string, { hits: number; start: number; windowMs: number }>();
  return {
    async hit(key, windowSec) {
      const t = now();
      const windowMs = windowSec * 1000;
      let e = entries.get(key);
      if (!e || e.start + windowMs <= t) {
        e = { hits: 0, start: t, windowMs };
        entries.set(key, e);
      }
      e.hits += 1;
      return { hits: e.hits, resetInSec: Math.max(1, Math.ceil((e.start + windowMs - t) / 1000)) };
    },
    async reset(key) {
      entries.delete(key);
    },
  };
}

/** Parámetros de los límites de autenticación (una sola fuente, con test). */
export interface AuthLimits {
  /** Intentos de login por IP. */
  loginIp: { max: number; windowSec: number };
  /** Intentos de login por correo (desde cualquier IP). */
  loginEmail: { max: number; windowSec: number };
  registerIp: { max: number; windowSec: number };
  forgotIp: { max: number; windowSec: number };
  forgotEmail: { max: number; windowSec: number };
  resetIp: { max: number; windowSec: number };
}

/** `ipFactor` multiplica solo los límites por IP (los e2e comparten IP; los de correo no cambian). */
export function authLimits(ipFactor = 1): AuthLimits {
  const f = Number.isFinite(ipFactor) && ipFactor >= 1 ? Math.floor(ipFactor) : 1;
  return {
    loginIp: { max: 30 * f, windowSec: 600 },
    loginEmail: { max: 8, windowSec: 600 },
    registerIp: { max: 10 * f, windowSec: 3600 },
    forgotIp: { max: 10 * f, windowSec: 600 },
    forgotEmail: { max: 3, windowSec: 600 },
    resetIp: { max: 10 * f, windowSec: 600 },
  };
}

export function formatRetryAfter(sec: number): string {
  if (sec < 60) return `${sec} segundos`;
  const min = Math.ceil(sec / 60);
  return min === 1 ? "1 minuto" : `${min} minutos`;
}
