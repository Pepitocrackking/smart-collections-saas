import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { fakeSessionResolver } from "../auth/testing";
import { SessionResolver } from "../auth/session-resolver";
import { DbService } from "../db/db.service";
import { fakeDbService } from "../db/testing";
import { RECEIPT_STORAGE } from "../storage/storage.module";
import { PortalModule } from "./portal.module";
import { sanitizePaymentMethods } from "./portal.service";

const TOKEN = "a".repeat(64);

const invoiceRow = {
  id: "inv-1",
  org_id: "org-1",
  invoice_number: "F-100",
  amount_usd: "100.00",
  amount_paid_usd: "40.00",
  due_date: "2020-01-01",
  status: "pending",
  debtor_name: "Abastos El Sol",
  org_name: "Distribuidora Andina",
  payment_methods_info: {
    zelle: { email: "pagos@andina.example", titular: "Andina", secreto: "no" },
    otro: { x: 1 },
  },
};

let lookups: { params: unknown[] }[] = [];

const rates = {
  getCurrent: jest.fn().mockResolvedValue({
    rateBs: 40,
    rateDate: "2026-12-05",
    source: "bcv",
    stale: false,
  }),
};

async function makeApp(found = true): Promise<INestApplication> {
  const db = fakeDbService({ rows: found ? [invoiceRow] : [] });
  lookups = db.wheres;
  const moduleRef = await Test.createTestingModule({ imports: [PortalModule] })
    .useMocker((t) => {
      if (t === DbService) return db.service;
      if (t === RECEIPT_STORAGE) return {};
      if (t === SessionResolver) return fakeSessionResolver(null);
      return undefined;
    })
    .overrideProvider(ExchangeRatesService)
    .useValue(rates)
    .compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe("Portal público", () => {
  beforeEach(() => {
    lookups.length = 0;
    rates.getCurrent.mockClear();
  });

  it("devuelve el desglose USD/Bs sin datos internos", async () => {
    const app = await makeApp();
    const res = await request(app.getHttpServer()).get(`/public/invoices/${TOKEN}`).expect(200);
    expect(res.body).toMatchObject({
      organizationName: "Distribuidora Andina",
      debtorName: "Abastos El Sol",
      invoiceNumber: "F-100",
      amountUsd: 100,
      amountPaidUsd: 40,
      balanceUsd: 60,
      status: "overdue",
      balanceBs: 2400,
      rate: { rateBs: 40, source: "bcv" },
      paymentMethods: { zelle: { email: "pagos@andina.example", titular: "Andina" } },
    });
    // no se filtran ids ni claves desconocidas
    const text = JSON.stringify(res.body);
    expect(text).not.toContain("org-1");
    expect(text).not.toContain("inv-1");
    expect(text).not.toContain("secreto");
    expect(text).not.toContain("otro");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(rates.getCurrent).toHaveBeenCalledWith("org-1", expect.any(Date));
    await app.close();
  });

  it("404 genérico para token mal formado o inexistente (sin consultar la BD si es inválido)", async () => {
    const app = await makeApp(false);
    await request(app.getHttpServer()).get("/public/invoices/corto").expect(404);
    await request(app.getHttpServer())
      .get(`/public/invoices/${"A".repeat(64)}`)
      .expect(404);
    expect(lookups).toHaveLength(0);
    const miss = await request(app.getHttpServer()).get(`/public/invoices/${TOKEN}`).expect(404);
    expect(miss.body.message).toBe("Enlace no válido.");
    expect(lookups.flatMap((w) => w.params)).toEqual([TOKEN]);
    await app.close();
  });

  it("sin tasa disponible muestra solo USD", async () => {
    rates.getCurrent.mockRejectedValueOnce(new Error("sin tasa"));
    const app = await makeApp();
    const res = await request(app.getHttpServer()).get(`/public/invoices/${TOKEN}`).expect(200);
    expect(res.body.rate).toBeNull();
    expect(res.body.balanceBs).toBeNull();
    await app.close();
  });
});

describe("sanitizePaymentMethods", () => {
  it("descarta claves desconocidas, valores no string y vacíos", () => {
    expect(
      sanitizePaymentMethods({
        zelle: { email: " a@b.c ", titular: "", x: "y" },
        pago_movil: { banco: 12 },
        transferencia: "texto",
      }),
    ).toEqual({ zelle: { email: "a@b.c" } });
    expect(sanitizePaymentMethods(null)).toEqual({});
  });
});
