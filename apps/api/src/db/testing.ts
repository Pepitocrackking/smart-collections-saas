import { PgDialect } from "drizzle-orm/pg-core";

export type SentQuery = { sql: string; params: unknown[] };

/** SQL + parámetros de un fragmento `sql\`…\`` o condición de Drizzle (para afirmar qué se consultó). */
export const renderQuery = (q: unknown): SentQuery =>
  new PgDialect().sqlToQuery(q as Parameters<PgDialect["sqlToQuery"]>[0]);

export interface FakeDbOptions {
  /** Filas que devuelve cualquier `select()…` (si no hay `selects` pendientes). */
  rows?: unknown[];
  /** Filas por llamada a `select()`, en orden; al agotarse se usa `rows`. */
  selects?: unknown[][];
  /** Resultado de `execute()` (por defecto `{ rows: [] }`). */
  execute?: jest.Mock;
}

/**
 * Doble de `DbService` para tests de servicios/controladores sin base de datos. `select()…` devuelve
 * filas fijas sin importar la forma de la consulta; `update/insert/delete/execute` quedan anotados en
 * `writes` (para afirmar que un modo «dry-run» no escribe) y los `update().set().where()` en `updates`.
 */
export function fakeDbService(opts: FakeDbOptions = {}) {
  const wheres: SentQuery[] = [];
  const writes: string[] = [];
  const updates: { patch: Record<string, unknown>; where: SentQuery | null }[] = [];
  const pending = [...(opts.selects ?? [])];

  const newChain = (rows: unknown[]) => {
    const chain: Record<string, unknown> = {};
    for (const m of ["from", "leftJoin", "innerJoin", "orderBy", "limit", "groupBy"]) {
      chain[m] = () => chain;
    }
    chain.where = (cond: unknown) => {
      if (cond) wheres.push(renderQuery(cond));
      return chain;
    };
    chain.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(rows).then(resolve, reject);
    return chain;
  };

  const baseExecute = opts.execute ?? jest.fn().mockResolvedValue({ rows: [] });
  const execute = jest.fn((...args: unknown[]) => {
    writes.push("execute");
    return baseExecute(...args);
  });

  const admin = {
    select: () => newChain(pending.length ? pending.shift()! : (opts.rows ?? [])),
    update: () => ({
      set: (patch: Record<string, unknown>) => ({
        where: (cond: unknown) => {
          writes.push("update");
          updates.push({ patch, where: cond ? renderQuery(cond) : null });
          return Object.assign(Promise.resolve([]), { returning: () => Promise.resolve([]) });
        },
      }),
    }),
    insert: () => ({
      values: () => {
        writes.push("insert");
        return Promise.resolve([]);
      },
    }),
    delete: () => ({
      where: () => {
        writes.push("delete");
        return Promise.resolve([]);
      },
    }),
    execute,
  };
  return { service: { db: { admin } }, wheres, writes, updates, execute: baseExecute };
}
