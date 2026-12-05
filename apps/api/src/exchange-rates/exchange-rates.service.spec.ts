import { ConfigService } from "@nestjs/config";
import { ServiceUnavailableException } from "@nestjs/common";
import { exchange_rates, lt } from "@smart-collections/db";
import { DbService } from "../db/db.service";
import { fetchBcvRate } from "./bcv-client";
import { ExchangeRatesService } from "./exchange-rates.service";

// Requiere el Postgres local sembrado: `pnpm pg:start && pnpm pg:reset`.
// Las pruebas viven en el año 2000 para no tocar las tasas reales ni depender del reloj.
const URL = process.env.DATABASE_URL ?? "postgresql://app:app@127.0.0.1:55432/smartcollections";
const ORG_1 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const ORG_2 = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";

type Row = {
  org_id: string | null;
  rate_date: string;
  rate_bs: number;
  source: "bcv" | "manual";
};

let dbs: DbService;
beforeAll(() => {
  dbs = new DbService(new ConfigService({ DATABASE_URL: URL, DATABASE_POOL_MAX: "2" }));
});
const clean = () =>
  dbs.db.admin.delete(exchange_rates).where(lt(exchange_rates.rate_date, "2001-01-01"));
beforeEach(clean);
afterAll(async () => {
  await clean();
  await dbs.db.close();
});

const NOW = new Date("2000-06-15T15:00:00Z"); // 11:00 en Caracas
const TODAY = "2000-06-15";

const rowsOf = () =>
  dbs.db.admin.select().from(exchange_rates).where(lt(exchange_rates.rate_date, "2001-01-01"));

async function makeService(initial: Row[], fetchResult: "ok" | "down" | "invalid", rate = 40.5) {
  if (initial.length) await dbs.db.admin.insert(exchange_rates).values(initial);
  const service = new ExchangeRatesService(dbs, new ConfigService({}));
  service.fetchImpl = jest.fn(() => {
    if (fetchResult === "down") return Promise.reject(new Error("ECONNREFUSED"));
    if (fetchResult === "invalid") return Promise.resolve(new Response('{"x":1}', { status: 200 }));
    return Promise.resolve(new Response(JSON.stringify({ promedio: rate }), { status: 200 }));
  }) as unknown as typeof fetch;
  return { service };
}

const row = (o: Partial<Row>): Row => ({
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
    const { service } = await makeService([], "ok", 41.25);
    const cur = await service.getCurrent(ORG_1, NOW);
    expect(cur).toEqual({ rateBs: 41.25, rateDate: TODAY, source: "bcv", stale: false });
    expect(await rowsOf()).toHaveLength(1);
    // segunda llamada: sale de la BD, sin volver a consultar la API
    await service.getCurrent(ORG_1, NOW);
    expect(service.fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("el override manual de la org gana sobre la tasa BCV", async () => {
    const { service } = await makeService(
      [row({ rate_bs: 40 }), row({ org_id: ORG_1, rate_bs: 45, source: "manual" })],
      "ok",
    );
    expect((await service.getCurrent(ORG_1, NOW)).rateBs).toBe(45);
    // otra organización no ve el override
    expect((await service.getCurrent(ORG_2, NOW)).rateBs).toBe(40);
  });

  it("si la API cae usa la última tasa conocida y la marca stale", async () => {
    const { service } = await makeService([row({ rate_date: "2000-06-13", rate_bs: 39 })], "down");
    expect(await service.getCurrent(ORG_1, NOW)).toEqual({
      rateBs: 39,
      rateDate: "2000-06-13",
      source: "bcv",
      stale: true,
    });
  });

  it("con respuesta inválida también cae a la última conocida", async () => {
    const { service } = await makeService(
      [row({ rate_date: "2000-06-11", rate_bs: 38 })],
      "invalid",
    );
    const cur = await service.getCurrent(ORG_1, NOW);
    expect(cur.rateBs).toBe(38);
    expect(cur.stale).toBe(true);
  });

  it("sin API y sin historial responde 503", async () => {
    const { service } = await makeService([], "down");
    await expect(service.getCurrent(ORG_1, NOW)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it("refreshGlobalRate actualiza la fila de hoy en vez de duplicarla", async () => {
    const { service } = await makeService([row({ rate_bs: 40 })], "ok", 42);
    await service.refreshGlobalRate(NOW);
    const rows = await rowsOf();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.rate_bs).toBe(42);
  });

  it("setOverride reemplaza el override anterior y clearOverride vuelve a BCV", async () => {
    const { service } = await makeService([row({ rate_bs: 40 })], "ok");
    await service.setOverride(ORG_1, 50, NOW);
    const second = await service.setOverride(ORG_1, 52.12345, NOW);
    expect(second).toEqual({ rateBs: 52.1235, rateDate: TODAY, source: "manual", stale: false });
    expect((await rowsOf()).filter((r) => r.org_id === ORG_1)).toHaveLength(1);

    const back = await service.clearOverride(ORG_1, NOW);
    expect(back.source).toBe("bcv");
    expect(back.rateBs).toBe(40);
  });

  it("el día cambia según la hora de Caracas, no la UTC", async () => {
    const { service } = await makeService([row({ rate_date: "2000-06-14", rate_bs: 39 })], "down");
    // 01:00 UTC del 15 = 21:00 del 14 en Caracas → la tasa del 14 es "de hoy"
    const cur = await service.getCurrent(ORG_1, new Date("2000-06-15T01:00:00Z"));
    expect(cur.stale).toBe(false);
    expect(cur.rateDate).toBe("2000-06-14");
  });
});
