import { describeInvoiceEvent } from "./invoice-events";

describe("describeInvoiceEvent", () => {
  it("describe el reporte del cliente en Bs con su comprobante", () => {
    const e = describeInvoiceEvent("payment_reported", {
      amount_usd: 100,
      currency: "VES",
      amount_original: 4850,
      method: "pago_movil",
      reference: "0012",
      has_receipt: true,
    });
    expect(e.title).toBe("El cliente reportó un pago de $100.00 (Bs 4.850,00)");
    expect(e.detail).toBe("Pago Móvil · ref. 0012 · con comprobante");
  });

  it("indica quién aprobó/rechazó y el motivo", () => {
    expect(
      describeInvoiceEvent("payment_approved", { reference: "X1", amount_usd: 60 }, "a@b.c"),
    ).toEqual({ title: "a@b.c aprobó el pago ref. X1", detail: "$60.00 acreditados" });
    expect(
      describeInvoiceEvent("payment_rejected", { reference: "X1", note: "No llegó" }, "a@b.c")
        .detail,
    ).toBe("Motivo: No llegó");
  });

  it("traduce los cambios de estado y atribuye al sistema si no hay actor", () => {
    expect(
      describeInvoiceEvent("status_changed", { from: "pending", to: "paid", amount_paid_usd: 5 })
        .title,
    ).toBe("Estado: Pendiente → Pagada");
    expect(
      describeInvoiceEvent("invoice_created", { amount_usd: 9, status: "pending" }).title,
    ).toBe("El sistema creó la factura");
  });

  it("describe la rotación del enlace sin mostrar ningún token", () => {
    const r = describeInvoiceEvent("token_rotated", {}, "dueno@x.co");
    expect(r.title).toBe("dueno@x.co regeneró el enlace de pago");
    expect(r.detail).toBe("El enlace anterior dejó de funcionar.");
  });
});
