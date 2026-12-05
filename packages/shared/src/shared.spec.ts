import { createPaymentReportSchema, healthResponseSchema, invoiceStatusSchema } from "./index";

describe("@smart-collections/shared", () => {
  it("valida estados de factura", () => {
    expect(invoiceStatusSchema.safeParse("paid").success).toBe(true);
    expect(invoiceStatusSchema.safeParse("cancelled").success).toBe(false);
  });

  it("valida un reporte de pago", () => {
    const ok = createPaymentReportSchema.safeParse({
      method: "zelle",
      referenceNumber: "ABC123",
      amountReported: 150.5,
    });
    expect(ok.success).toBe(true);
    const bad = createPaymentReportSchema.safeParse({
      method: "bitcoin",
      referenceNumber: "x",
      amountReported: -1,
    });
    expect(bad.success).toBe(false);
  });

  it("valida la respuesta de health", () => {
    expect(
      healthResponseSchema.safeParse({ status: "ok", service: "api", time: "now" }).success,
    ).toBe(true);
  });
});
