import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { SupabaseService } from "../supabase/supabase.service";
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
  debtors: { name: "X" },
  organizations: { name: "Org", payment_methods_info: {} },
};

const upload = jest.fn();
const remove = jest.fn();
const rpc = jest.fn();

function fakeSupabase() {
  const q = {
    select: () => q,
    eq: () => q,
    maybeSingle: () => Promise.resolve({ data: invoiceRow, error: null }),
  };
  return {
    admin: {
      from: () => q,
      rpc,
      storage: { from: () => ({ upload, remove }) },
    },
  };
}

const rates = {
  getCurrent: jest
    .fn()
    .mockResolvedValue({ rateBs: 50, rateDate: "2026-12-05", source: "bcv", stale: false }),
};

async function makeApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [PortalModule] })
    .useMocker((t) => (t === SupabaseService ? fakeSupabase() : undefined))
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
    upload.mockResolvedValue({ error: null });
    remove.mockResolvedValue({ error: null });
    rpc.mockResolvedValue({ data: "report-1", error: null });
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
    expect(upload.mock.calls[0][2]).toMatchObject({ contentType: "image/png", upsert: false });
    expect(rpc).toHaveBeenCalledWith(
      "submit_payment_report",
      expect.objectContaining({
        p_invoice_id: "inv-1",
        p_amount_usd: 40,
        p_currency: "USD",
        p_rate_bs: null,
        p_receipt_path: path,
      }),
    );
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
    expect(rpc).toHaveBeenCalledWith(
      "submit_payment_report",
      expect.objectContaining({
        p_amount_usd: 50,
        p_amount_original: 2500,
        p_rate_bs: 50,
        p_receipt_path: null,
      }),
    );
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
    expect(rpc).not.toHaveBeenCalled();
    await app.close();
  });

  it("rechaza archivos de más de 5 MB", async () => {
    const app = await makeApp();
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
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
    expect(rpc).not.toHaveBeenCalled();
    await app.close();
  });

  it("si la BD rechaza el reporte borra el comprobante y devuelve el error de negocio", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "duplicate_reference" } });
    const app = await makeApp();
    const res = await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12345")
      .field("amountReported", "40")
      .attach("file", PNG, { filename: "pago.png", contentType: "image/png" })
      .expect(409);
    expect(res.body.message).toContain("referencia");
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
    await app.close();
  });

  it("mapea monto excedido a 422 y factura pagada a 409", async () => {
    const app = await makeApp();
    rpc.mockResolvedValueOnce({ data: null, error: { message: "amount_exceeds_balance" } });
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12345")
      .field("amountReported", "999")
      .expect(422);
    rpc.mockResolvedValueOnce({ data: null, error: { message: "invoice_paid" } });
    await post(app)
      .field("method", "zelle")
      .field("referenceNumber", "ZL-12346")
      .field("amountReported", "9")
      .expect(409);
    await app.close();
  });
});
