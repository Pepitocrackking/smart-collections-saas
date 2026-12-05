import { ConfigService } from "@nestjs/config";
import { ServiceUnavailableException } from "@nestjs/common";
import type { SupabaseService } from "../supabase/supabase.service";
import { fetchBcvRate } from "./bcv-client";
import { ExchangeRatesService } from "./exchange-rates.service";

type Row = {
  id: string;
  org_id: string | null;
  rate_date: string;
  rate_bs: number;
  source: "bcv" | "manual";
};

/** Mini PostgREST en memoria: lo justo para la tabla exchange_rates. */
function fakeDb(initial: Row[] = []) {
  const rows = [...initial];
  let seq = 0;
  function from() {
    const filters: Array<(r: Row) => boolean> = [];
    let op: "select" | "update" | "delete" = "select";
    let patch: Partial<Row> = {};
    let orderDesc = false;
    let max = Infinity;
    const run = () => {
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op === "update") hit.forEach((r) => Object.assign(r, patch));
      if (op === "delete") hit.forEach((r) => rows.splice(rows.indexOf(r), 1));
      const sorted = orderDesc
        ? [...hit].sort((a, b) => b.rate_date.localeCompare(a.rate_date))
        : hit;
      return sorted.slice(0, max);
    };
    const q: Record<string, unknown> = {
      select: () => q,
      update: (p: Partial<Row>) => ((op = "update"), (patch = p), q),
      delete: () => ((op = "delete"), q),
      insert: (r: Omit<Row, "id">) => {
        const dup = rows.some((x) => x.org_id === r.org_id && x.rate_date === r.rate_date);
        if (dup) return Promise.resolve({ error: { code: "23505", message: "duplicate" } });
        rows.push({ id: `r${++seq}`, ...r });
        return Promise.resolve({ error: null });
      },
      is: (col: keyof Row, v: null) => (filters.push((r) => r[col] === v), q),
      eq: (col: keyof Row, v: unknown) => (filters.push((r) => r[col] === v), q),
      lte: (col: keyof Row, v: string) => (filters.push((r) => (r[col] as string) <= v), q),
      order: (_c: string, o: { ascending: boolean }) => ((orderDesc = !o.ascending), q),
      limit: (n: number) => ((max = n), q),
      maybeSingle: () => Promise.resolve({ data: run()[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown) => resolve({ error: null, data: run() }),
    };
    return q;
  }
  return { rows, supabase: { admin: { from } } as unknown as SupabaseService };
}

const NOW = new Date("2026-12-05T15:00:00Z"); // 11:00 en Caracas
const TODAY = "2026-12-05";

function makeService(initial: Row[], fetchResult: "ok" | "down" | "invalid", rate = 40.5) {
  const db = fakeDb(initial);
  const service = new ExchangeRatesService(db.supabase, new ConfigService({}));
  service.fetchImpl = jest.fn(() => {
    if (fetchResult === "down") return Promise.reject(new Error("ECONNREFUSED"));
    if (fetchResult === "invalid") return Promise.resolve(new Response('{"x":1}', { status: 200 }));
    return Promise.resolve(new Response(JSON.stringify({ promedio: rate }), { status: 200 }));
  }) as unknown as typeof fetch;
  return { service, db };
}

const row = (o: Partial<Row>): Row => ({
  id: "x" + Math.random(),
  org_id: null,
  rate_date: TODAY,
  rate_bs: 40,
  source: "bcv",
  ...o,
});

describe("fetchBcvRate", () => {
  const respond = (body: unknown, status = 200) =>
    (() =>
      Promise.resolve(new Response(JSON.stringify(body), { status }))) as unknown as typeof fetch;

  it("usa promedio y, si falta, venta", async () => {
    expect(await fetchBcvRate("http://x", respond({ promedio: 36.5 }))).toBe(36.5);
    expect(await fetchBcvRate("http://x", respond({ promedio: null, venta: 37.1 }))).toBe(37.1);
  });
  it("falla con HTTP de error, formato raro o tasa inválida", async () => {
    await expect(fetchBcvRate("http://x", respond({}, 500))).rejects.toThrow("500");
    await expect(fetchBcvRate("http://x", respond({ nombre: "x" }))).rejects.toThrow("formato");
    await expect(fetchBcvRate("http://x", respond({ promedio: -3 }))).rejects.toThrow("formato");
    await expect(fetchBcvRate("http://x", respond({ promedio: "40" }))).rejects.toThrow("formato");
  });
  it("falla si la red cae", async () => {
    const down = (() => Promise.reject(new Error("boom"))) as unknown as typeof fetch;
    await expect(fetchBcvRate("http://x", down)).rejects.toThrow("No se pudo contactar");
  });
});

describe("ExchangeRatesService", () => {
  it("sin tasa de hoy la pide a la API y la guarda (caché diario)", async () => {
    const { service, db } = makeService([], "ok", 41.25);
    const cur = await service.getCurrent("org-1", NOW);
    expect(cur).toEqual({ rateBs: 41.25, rateDate: TODAY, source: "bcv", stale: false });
    expect(db.rows).toHaveLength(1);
    // segunda llamada: sale de la BD, sin volver a consultar la API
    await service.getCurrent("org-1", NOW);
    expect(service.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("el override manual de la org gana sobre la tasa BCV", async () => {
    const { service } = makeService(
      [row({ rate_bs: 40 }), row({ org_id: "org-1", rate_bs: 45, source: "manual" })],
      "ok",
    );
    expect((await service.getCurrent("org-1", NOW)).rateBs).toBe(45);
    // otra organización no ve el override
    expect((await service.getCurrent("org-2", NOW)).rateBs).toBe(40);
  });

  it("si la API cae usa la última tasa conocida y la marca stale", async () => {
    const { service } = makeService([row({ rate_date: "2026-12-03", rate_bs: 39 })], "down");
    expect(await service.getCurrent("org-1", NOW)).toEqual({
      rateBs: 39,
      rateDate: "2026-12-03",
      source: "bcv",
      stale: true,
    });
  });

  it("con respuesta inválida también cae a la última conocida", async () => {
    const { service } = makeService([row({ rate_date: "2026-12-01", rate_bs: 38 })], "invalid");
    const cur = await service.getCurrent("org-1", NOW);
    expect(cur.rateBs).toBe(38);
    expect(cur.stale).toBe(true);
  });

  it("sin API y sin historial responde 503", async () => {
    const { service } = makeService([], "down");
    await expect(service.getCurrent("org-1", NOW)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it("refreshGlobalRate actualiza la fila de hoy en vez de duplicarla", async () => {
    const { service, db } = makeService([row({ rate_bs: 40 })], "ok", 42);
    await service.refreshGlobalRate(NOW);
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0]?.rate_bs).toBe(42);
  });

  it("setOverride reemplaza el override anterior y clearOverride vuelve a BCV", async () => {
    const { service, db } = makeService([row({ rate_bs: 40 })], "ok");
    await service.setOverride("org-1", 50, NOW);
    const second = await service.setOverride("org-1", 52.12345, NOW);
    expect(second).toEqual({ rateBs: 52.1235, rateDate: TODAY, source: "manual", stale: false });
    expect(db.rows.filter((r) => r.org_id === "org-1")).toHaveLength(1);

    const back = await service.clearOverride("org-1", NOW);
    expect(back.source).toBe("bcv");
    expect(back.rateBs).toBe(40);
  });

  it("el día cambia según la hora de Caracas, no la UTC", async () => {
    const { service } = makeService([row({ rate_date: "2026-12-04", rate_bs: 39 })], "down");
    // 01:00 UTC del 5 = 21:00 del 4 en Caracas → la tasa del 4 es "de hoy"
    const cur = await service.getCurrent("org-1", new Date("2026-12-05T01:00:00Z"));
    expect(cur.stale).toBe(false);
    expect(cur.rateDate).toBe("2026-12-04");
  });
});
