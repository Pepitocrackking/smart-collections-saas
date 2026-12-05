import { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { SupabaseService } from "../supabase/supabase.service";
import { PortalModule } from "./portal.module";

const tok = (c: string) => c.repeat(64);

function fakeSupabase() {
  const q = {
    select: () => q,
    eq: () => q,
    maybeSingle: () => Promise.resolve({ data: null, error: null }), // 404: lo que importa es el conteo
  };
  return { admin: { from: () => q } };
}

async function makeApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [PortalModule] })
    .useMocker((t) => (t === SupabaseService ? fakeSupabase() : undefined))
    .overrideProvider(ExchangeRatesService)
    .useValue({ getCurrent: jest.fn() })
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  app.set("trust proxy", "loopback");
  await app.init();
  return app;
}

describe("rate limiting del portal", () => {
  it("limita los reportes por IP (5 / 10 min) con 429 y Retry-After", async () => {
    const app = await makeApp();
    const send = (n: number, ip = "203.0.113.7") =>
      request(app.getHttpServer())
        .post(`/public/invoices/${tok(String.fromCharCode(97 + n))}/reports`) // token distinto cada vez
        .set("X-Forwarded-For", ip)
        .field("method", "zelle");

    for (let i = 0; i < 5; i++) await send(i).expect(400); // validación, pero cuenta
    const blocked = await send(5).expect(429);
    expect(blocked.body.message).toContain("Demasiadas solicitudes");
    expect(blocked.headers["retry-after-report-ip"]).toBeDefined(); // cabecera con el nombre del limitador

    // otra IP sigue pudiendo enviar
    await send(6, "198.51.100.9").expect(400);
    await app.close();
  });

  it("limita las consultas a una misma factura (30 / min por token) aunque cambie la IP", async () => {
    const app = await makeApp();
    const get = (i: number) =>
      request(app.getHttpServer())
        .get(`/public/invoices/${tok("d")}`)
        .set("X-Forwarded-For", `10.0.${Math.floor(i / 200)}.${(i % 200) + 1}`);
    for (let i = 0; i < 30; i++) await get(i).expect(404);
    await get(30).expect(429);
    await app.close();
  });

  it("limita las consultas por IP (60 / min) entre tokens distintos", async () => {
    const app = await makeApp();
    const get = (i: number) =>
      request(app.getHttpServer())
        .get(`/public/invoices/${(i % 10).toString(16).repeat(64)}`)
        .set("X-Forwarded-For", "203.0.113.50");
    for (let i = 0; i < 60; i++) await get(i).expect(404);
    await get(60).expect(429);
    await app.close();
  });
});

describe("honeypot", () => {
  it("un bot que llena el campo oculto recibe éxito falso y no se guarda nada", async () => {
    const app = await makeApp();
    const res = await request(app.getHttpServer())
      .post(`/public/invoices/${tok("e")}/reports`)
      .field("website", "http://spam.example")
      .field("method", "zelle")
      .expect(201);
    expect(res.body).toMatchObject({ amountUsd: 0, receiptUploaded: false });
    await app.close();
  });
});
