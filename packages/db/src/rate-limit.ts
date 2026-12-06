import { sql } from "drizzle-orm";
import type { Db } from "./client";

/**
 * Almacén de límites de intentos en Postgres (`auth.rate_limit_hit`, migración 13). Cumple la interfaz
 * `RateLimitStore` de `@smart-collections/shared` (tipado estructural: este paquete no depende de él).
 * Usa la conexión del propietario: los roles de la app no pueden tocar esas funciones.
 */
export function createPgRateLimitStore(db: Db) {
  return {
    async hit(key: string, windowSec: number): Promise<{ hits: number; resetInSec: number }> {
      const r = await db.admin.execute(
        sql`select hits, reset_in_sec from auth.rate_limit_hit(${key}, ${windowSec}::int)`,
      );
      const row = r.rows[0] as { hits: number; reset_in_sec: number };
      return { hits: Number(row.hits), resetInSec: Number(row.reset_in_sec) };
    },
    async reset(key: string): Promise<void> {
      await db.admin.execute(sql`select auth.rate_limit_reset(${key})`);
    },
    /** Borra contadores de ventanas ya vencidas (llamar de vez en cuando). Devuelve cuántos. */
    async prune(olderThanSec = 86_400): Promise<number> {
      const r = await db.admin.execute(
        sql`select auth.rate_limit_prune(${olderThanSec}::int) as n`,
      );
      return Number((r.rows[0] as { n: number }).n);
    },
  };
}
