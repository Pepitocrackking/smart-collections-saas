import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { fakeSessionResolver } from "../auth/testing";
import { SessionResolver } from "../auth/session-resolver";
import { DbService } from "../db/db.service";
import { fakeDbService, renderQuery } from "../db/testing";
import { RECEIPT_STORAGE } from "../storage/storage.module";
import { PortalModule } from "./portal.module";
import { parseAmount } from "./portal.service";
import { detectReceipt } from "./receipt-file";

const TOKEN = "c".repeat(64);
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32),
]);

const invoiceRow = {
  id: "inv-1",
  org_id: "org-1",
  invoice_number: "F-1",
  amount_usd: 100,
  amount_paid_usd: 0,
  due_date: "2030-01-01",
  status: "pending",
  debtor_name: "X",
  org_name: "Org",
  payment_methods_info: {},
};

const upload = jest.fn();
const remove = jest.fn();
const execute = jest.fn();
const storage = { put: upload, remove };

const rates = {
  getCurrent: jest
    .fn()
    .mockResolvedValue({ rateBs: 50, rateDate: "2026-12-05", source: "bcv", stale: false }),
};

async function makeApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [PortalModule] })
    .useMocker((t) => {
      if (t === DbService) return fakeDbService({ rows: [invoiceRow], execute }).service;
      if (t === RECEIPT_STORAGE) return storage;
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

describe("detectReceipt", () => {
  it("reconoce jpeg, png, webp y pdf por sus bytes", () => {
    const pad = Buffer.alloc(16);
    expect(detectReceipt(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), pad]))?.ext).toBe(
      "jpg",
    );
    expect(detectReceipt(PNG)?.mime).toBe("image/png");
    expect(
      detectReceipt(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]))
        ?.ext,
    ).toBe("webp");
    expect(detectReceipt(Buffer.concat([Buffer.from("%PDF-1.7\n"), pad]))?.mime).toBe(
      "application/pdf",
    );
  });
  it("rechaza ejecutables, html y archivos vacíos aunque se disfracen", () => {
    expect(detectReceipt(Buffer.from("MZ" + "\0".repeat(30)))).toBeNull();
    expect(detectReceipt(Buffer.from("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(detectReceipt(Buffer.alloc(0))).toBeNull();
  });
});

describe("parseAmount", () => {
  it.each([
    ["10.5", 10.5],
    ["10,5", 10.5],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    [" 100 ", 100],
  ])("%s → %s", (raw, expected) => expect(parseAmount(raw)).toBe(expected));
  it("devuelve NaN con basura", () => {
    expect(parseAmount("abc")).toBeNaN();
    expect(parseAmount("")).toBeNaN();
    expect(parseAmount(undefined)).toBeNaN();
  });
});

describe("POST /public/invoices/:token/reports", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    upload.mockResolvedValue(undefined);
    remove.mockResolvedValue(undefined);
    execute.mockResolvedValue({ rows: [{ id: "report-1" }] });
  });

  const post = (app: INestApplication) =>
    request(app.getHttpServer()).post(`/public/invoices/${TOKEN}/reports`);

  it("guarda el reporte en USD con comprobante", async () => {
    const app = await makeApp();
    const res = await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12345")
      .field("amountReported", "40")
      .attach("file", PNG, { filename: "pago.png", contentType: "image/png" })
      .expect(201);
    expect(res.body).toEqual({ id: "report-1", amountUsd: 40, receiptUploaded: true });
    const path = upload.mock.calls[0][0] as string;
    expect(path).toMatch(/^org-1\/inv-1\/[0-9a-f-]{36}\.png$/);
    expect(upload.mock.calls[0][2]).toBe("image/png");
    const q = renderQuery(execute.mock.calls[0][0]);
    expect(q.sql).toContain("public.submit_payment_report");
    // factura, método, referencia, monto USD, moneda, monto original, tasa, comprobante
    expect(q.params).toEqual(["inv-1", "zelle", "ZL-12345", 40, "USD", 40, null, path]);
    await app.close();
  });

  it("convierte bolívares a USD con la tasa vigente y funciona sin comprobante", async () => {
    const app = await makeApp();
    const res = await post(app)
      .field("method", "pago_movil")
      .field("referenceNumber", "00123456")
      .field("amountReported", "2.500,00")
      .field("currency", "VES")
      .expect(201);
    expect(res.body).toEqual({ id: "report-1", amountUsd: 50, receiptUploaded: false });
    expect(upload).not.toHaveBeenCalled();
    expect(renderQuery(execute.mock.calls[0][0]).params).toEqual([
      "inv-1",
      "pago_movil",
      "00123456",
      50,
      "VES",
      2500,
      50,
      null,
    ]);
    await app.close();
  });

  it("rechaza un archivo que no es imagen/PDF aunque declare image/png", async () => {
    const app = await makeApp();
    const res = await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12345")
      .field("amountReported", "40")
      .attach("file", Buffer.from("<script>alert(1)</script>".padEnd(40)), {
        filename: "x.png",
        contentType: "image/png",
      })
      .expect(400);
    expect(res.body.message).toContain("imagen");
    expect(upload).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    await app.close();
  });

  it("rechaza archivos de más de 4 MB", async () => {
    const app = await makeApp();
    const big = Buffer.concat([PNG, Buffer.alloc(4 * 1024 * 1024)]);
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12345")
      .field("amountReported", "40")
      .attach("file", big, { filename: "grande.png", contentType: "image/png" })
      .expect(413);
    expect(upload).not.toHaveBeenCalled();
    await app.close();
  });

  it("valida los campos (método, referencia, monto)", async () => {
    const app = await makeApp();
    await post(app)
      .field("method", "bitcoin")
      .field("referenceNumber", "ZL-1234")
      .field("amountReported", "5")
      .expect(400);
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ab")
      .field("amountReported", "5")
      .expect(400);
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-1234")
      .field("amountReported", "-5")
      .expect(400);
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-1234")
      .field("amountReported", "abc")
      .expect(400);
    expect(execute).not.toHaveBeenCalled();
    await app.close();
  });

  it("si la BD rechaza el reporte borra el comprobante y devuelve el error de negocio", async () => {
    execute.mockRejectedValueOnce(new Error("duplicate_reference"));
    const app = await makeApp();
    const res = await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12345")
      .field("amountReported", "40")
      .attach("file", PNG, { filename: "pago.png", contentType: "image/png" })
      .expect(409);
    expect(res.body.message).toContain("referencia");
    expect(remove).toHaveBeenCalledWith(upload.mock.calls[0][0]);
    await app.close();
  });

  it("mapea monto excedido a 422 y factura pagada a 409", async () => {
    const app = await makeApp();
    execute.mockRejectedValueOnce(new Error("amount_exceeds_balance"));
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12345")
      .field("amountReported", "999")
      .expect(422);
    execute.mockRejectedValueOnce(new Error("invoice_paid"));
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12346")
      .field("amountReported", "9")
      .expect(409);
    await app.close();
  });
});
