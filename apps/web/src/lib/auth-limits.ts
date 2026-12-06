import "server-only";
import { headers } from "next/headers";
import { createPgRateLimitStore } from "@smart-collections/db";
import {
  authLimits,
  checkRateLimits,
  formatRetryAfter,
  type RateLimitRule,
} from "@smart-collections/shared";
import { getDb } from "@/lib/db";

const limits = () => authLimits(Number(process.env.RATE_LIMIT_FACTOR ?? 1));
const store = () => createPgRateLimitStore(getDb());

/**
 * IP del cliente. Detrás de un proxy de confianza (`WEB_TRUST_PROXY=true`: Vercel, Railway, nginx…) se toma
 * la última IP de `X-Forwarded-For`, la que añadió ese proxy; sin él la cabecera la puede inventar
 * cualquiera, así que se ignora y todos comparten el cubo «directo» (el límite por correo sigue vigente).
 */
export async function clientIp(): Promise<string> {
  if (process.env.WEB_TRUST_PROXY !== "true") return "directo";
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "desconocida";
}

const tooMany = (retryAfterSec: number) =>
  `Demasiados intentos. Vuelve a probar en ${formatRetryAfter(retryAfterSec)}.`;

/** Devuelve el mensaje de bloqueo, o `null` si el intento puede seguir. Cuenta el intento. */
async function check(rules: RateLimitRule[]): Promise<string | null> {
  try {
    const d = await checkRateLimits(store(), rules);
    // limpieza ocasional de contadores de ventanas ya vencidas (la tabla no crece sin fin)
    if (Math.random() < 0.01)
      void store()
        .prune()
        .catch(() => undefined);
    return d.allowed ? null : tooMany(d.retryAfterSec);
  } catch (e) {
    // si la tabla no responde, no se deja a nadie fuera de su cuenta: se registra y se sigue
    console.error("[auth-limits] no se pudo comprobar el límite:", e);
    return null;
  }
}

const norm = (email: string) => email.trim().toLowerCase();

export async function limitLogin(email: string): Promise<string | null> {
  const l = limits();
  const ip = await clientIp();
  return check([
    { key: `login:ip:${ip}`, ...l.loginIp },
    { key: `login:email:${norm(email)}`, ...l.loginEmail },
  ]);
}

/** Tras un login correcto se olvida el contador del correo (el de la IP sigue su ventana). */
export async function clearLoginLimit(email: string): Promise<void> {
  try {
    await store().reset(`login:email:${norm(email)}`);
  } catch (e) {
    console.error("[auth-limits] no se pudo reiniciar el límite:", e);
  }
}

export async function limitRegister(): Promise<string | null> {
  return check([{ key: `register:ip:${await clientIp()}`, ...limits().registerIp }]);
}

export async function limitForgot(): Promise<string | null> {
  return check([{ key: `forgot:ip:${await clientIp()}`, ...limits().forgotIp }]);
}

/** El límite por correo de «olvidé mi contraseña» no se le dice al usuario (no revela nada): solo se omite el envío. */
export async function forgotEmailExceeded(email: string): Promise<boolean> {
  const l = limits();
  return (await check([{ key: `forgot:email:${norm(email)}`, ...l.forgotEmail }])) !== null;
}

export async function limitReset(): Promise<string | null> {
  return check([{ key: `reset:ip:${await clientIp()}`, ...limits().resetIp }]);
}
