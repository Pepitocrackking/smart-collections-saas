import "server-only";
import { createDb, type Db } from "@smart-collections/db";

// En desarrollo Next recarga módulos: el pool se guarda en globalThis para no abrir uno por recarga.
const g = globalThis as unknown as { __scDb?: Db };

/** Conexión única a Postgres (Neon o local). `DATABASE_URL` = rol propietario (pooled en Neon). */
export function getDb(): Db {
  if (!g.__scDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Falta DATABASE_URL (ver .env.example).");
    g.__scDb = createDb({ url, max: Number(process.env.DATABASE_POOL_MAX ?? 10) });
  }
  return g.__scDb;
}
