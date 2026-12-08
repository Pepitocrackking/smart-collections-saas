import {
  agingBucket,
  buildPaymentMethodsInfo,
  daysPastDue,
  debtorInputSchema,
  effectiveInvoiceStatus,
  flattenPaymentMethods,
  formatBs,
  invoiceInputSchema,
  normalizePhone,
  organizationInputSchema,
  VE_BANK_LABELS,
  resolveBank,
} from "./index";

describe("fechas y estados", () => {
  it("calcula días vencidos", () => {
    expect(daysPastDue("2026-12-01", "2026-12-05")).toBe(4);
    expect(daysPastDue("2026-12-10", "2026-12-05")).toBe(-5);
    expect(daysPastDue("2026-12-05", "2026-12-05")).toBe(0);
    expect(daysPastDue("2026-02-28", "2026-03-01")).toBe(1);
  });

  it("muestra como vencida una factura pendiente con fecha pasada", () => {
    expect(effectiveInvoiceStatus("pending", "2026-12-01", "2026-12-05")).toBe("overdue");
    expect(effectiveInvoiceStatus("pending", "2026-12-05", "2026-12-05")).toBe("pending");
    expect(effectiveInvoiceStatus("paid", "2026-01-01", "2026-12-05")).toBe("paid");
    expect(effectiveInvoiceStatus("in_review", "2026-01-01", "2026-12-05")).toBe("in_review");
  });

  it("clasifica la antigüedad de saldos", () => {
    const today = "2026-12-05";
    expect(agingBucket("2026-12-10", today)).toBe("al_dia");
    expect(agingBucket("2026-12-04", today)).toBe("0-30");
    expect(agingBucket("2026-11-05", today)).toBe("0-30");
    expect(agingBucket("2026-11-04", today)).toBe("31-60");
    expect(agingBucket("2026-10-05", today)).toBe("61-90");
    expect(agingBucket("2026-08-01", today)).toBe("+90");
  });
});

describe("teléfonos", () => {
  it("normaliza formatos venezolanos e internacionales", () => {
    expect(normalizePhone("0412-555 0001")).toBe("+584125550001");
    expect(normalizePhone("+58 412 5550001")).toBe("+584125550001");
    expect(normalizePhone("+1 (305) 555-0100")).toBe("+13055550100");
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("abc")).toBeNull();
  });
});

describe("esquemas de formulario", () => {
  it("valida deudor y normaliza teléfono", () => {
    const ok = debtorInputSchema.parse({ name: "Abastos El Sol", whatsapp_phone: "0412-5550001" });
    expect(ok.whatsapp_phone).toBe("+584125550001");
    expect(debtorInputSchema.safeParse({ name: "A", whatsapp_phone: "0412-5550001" }).success).toBe(
      false,
    );
    expect(
      debtorInputSchema.safeParse({ name: "Abastos", whatsapp_phone: "12", email: "x" }).success,
    ).toBe(false);
  });

  it("valida factura con coerción de monto", () => {
    const ok = invoiceInputSchema.parse({
      debtor_id: "d0000001-0000-4000-8000-00000000000a",
      invoice_number: "F-1",
      amount_usd: "150.50",
      due_date: "2026-12-31",
    });
    expect(ok.amount_usd).toBe(150.5);
    expect(
      invoiceInputSchema.safeParse({
        debtor_id: "no-uuid",
        invoice_number: "",
        amount_usd: "-5",
        due_date: "31/12/2026",
      }).success,
    ).toBe(false);
  });

  it("convierte datos de pago planos a JSON y de vuelta", () => {
    const input = organizationInputSchema.parse({
      name: "Mi Empresa",
      zelle_email: "pagos@x.com",
      pm_banco: "Banesco (0134)",
      pm_telefono: "04125550101",
    });
    const info = buildPaymentMethodsInfo(input);
    expect(info).toEqual({
      zelle: { email: "pagos@x.com" },
      pago_movil: { banco: "Banesco (0134)", telefono: "04125550101" },
    });
    expect(info.transferencia).toBeUndefined();
    expect(flattenPaymentMethods(info).pm_banco).toBe("Banesco (0134)");
    expect(flattenPaymentMethods(undefined).zelle_email).toBe("");
  });
});

describe("bancos (lista cerrada)", () => {
  const base = { name: "Mi Empresa" };

  it("rechaza un banco escrito a mano o inventado", () => {
    for (const banco of ["Banesco", "Mi bancoo falso (9999)", "<script>"]) {
      expect(organizationInputSchema.safeParse({ ...base, pm_banco: banco }).success).toBe(false);
      expect(organizationInputSchema.safeParse({ ...base, tr_banco: banco }).success).toBe(false);
    }
  });

  it("acepta cada banco de la lista y deja el campo vacío como opcional", () => {
    for (const label of VE_BANK_LABELS) {
      expect(organizationInputSchema.safeParse({ ...base, pm_banco: label }).success).toBe(true);
    }
    expect(organizationInputSchema.safeParse(base).success).toBe(true);
  });

  it("resolveBank traduce datos anteriores (nombre o código) a la etiqueta de la lista", () => {
    expect(resolveBank("Banesco (0134)")).toBe("Banesco (0134)");
    expect(resolveBank("mercantil")).toBe("Mercantil (0105)");
    expect(resolveBank("0102")).toBe("Banco de Venezuela (0102)");
    expect(resolveBank("Banco que no existe")).toBe("");
    expect(resolveBank(undefined)).toBe("");
  });
});

describe("formato", () => {
  it("convierte USD a Bs con 2 decimales", () => {
    expect(formatBs(100, 48.5)).toContain("4.850,00");
  });
});
