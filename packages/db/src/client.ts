import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
/** Transacción de Drizzle (lo que reciben `withUser` y `admin.transaction`). */
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface DbOptions {
  /** Cadena de conexión del rol PROPIETARIO (en Neon, la «pooled»). */
  url: string;
  /** Conexiones máximas del pool (en serverless, pocas: el pooler de Neon multiplexa). */
  max?: number;
}

export interface Db {
  pool: Pool;
  /**
   * Equivale al «service role» de Supabase: la conexión del propietario, que se salta RLS. Úsalo solo
   * en el servidor para lo que no es de un usuario (portal público, cron, colas, importaciones ya
   * autorizadas). Nunca con datos que dependan de un identificador que venga del cliente sin validar.
   */
  admin: Database;
  /**
   * Ejecuta `fn` como un usuario autenticado: dentro de una transacción fija `role authenticated` y
   * las claims del JWT (`auth.uid()`), así que RLS filtra por organización exactamente igual que con
   * Supabase. Si `fn` lanza, se revierte todo.
   */
  withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createDb({ url, max = 10 }: DbOptions, poolConfig: PoolConfig = {}): Db {
  const pool = new Pool({ connectionString: url, max, ...poolConfig });
  // un error en una conexión ociosa no debe tumbar el proceso
  pool.on("error", (e) => console.error("[db] error en conexión ociosa:", e.message));
  const admin = drizzle(pool, { schema });

  return {
    pool,
    admin,
    async withUser(userId, fn) {
      if (!UUID.test(userId)) throw new Error("withUser: userId no es un uuid válido");
      return admin.transaction(async (tx) => {
        // 1) claims (is_local = true: solo valen en esta transacción) 2) rol sin BYPASSRLS
        await tx.execute(
          sql`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: "authenticated" })}, true)`,
        );
        await tx.execute(sql`set local role authenticated`);
        return fn(tx);
      });
    },
    close: () => pool.end(),
  };
}

export interface PgErrorInfo {
  /** SQLSTATE (23505 = unique, 42501 = permiso/RLS, P0001 = `raise exception`…). */
  code: string;
  /** Mensaje de Postgres (en nuestras funciones: `forbidden`, `already_reviewed`, `note_required`…). */
  message: string;
  constraint?: string;
}

/**
 * Drizzle envuelve el error de `pg` en «Failed query: …» y deja el original en `cause`. Esto lo
 * desenvuelve para poder decidir por código SQLSTATE o por el mensaje de las funciones SQL.
 * Devuelve null si no es un error de Postgres.
 */
export function pgError(e: unknown): PgErrorInfo | null {
  let cur: unknown = e;
  for (let i = 0; i < 4 && cur && typeof cur === "object"; i++) {
    const o = cur as { code?: unknown; message?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof o.code === "string" && /^[0-9A-Z]{5}$/.test(o.code)) {
      return {
        code: o.code,
        message: String(o.message ?? ""),
        constraint: typeof o.constraint === "string" ? o.constraint : undefined,
      };
    }
    cur = o.cause;
  }
  return null;
}
