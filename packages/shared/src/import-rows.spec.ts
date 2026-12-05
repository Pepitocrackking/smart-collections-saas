import {
  applyMapping,
  columnMappingSchema,
  normalizeImportRow,
  parseAmount,
  parseFlexibleDate,
  type RawImportRow,
} from "./import-rows";
import { autoDetectMapping, emptyMapping } from "./imports";

describe("parseAmount", () => {
  it.each([
    ["150", 150],
    ["150.5", 150.5],
    ["150,5", 150.5],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["1.234", 1234],
    ["1,234", 1234],
    ["$ 1 234,5", 1234.5],
    ["USD 80", 80],
    ["10.999", 10999],
    ["0,125", 0.13],
  ])("%s → %s", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(["", "abc", "-5", "0", "0,00", "1.2.3,4,5x"])("rechaza %j", (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe("parseFlexibleDate", () => {
  it.each([
    ["2026-12-31", "2026-12-31"],
    ["2026-1-5", "2026-01-05"],
    ["31/12/2026", "2026-12-31"],
    ["5-1-2027", "2027-01-05"],
    ["05.01.27", "2027-01-05"],
    ["2026-12-31T00:00:00Z", "2026-12-31"],
    ["46022", "2025-12-31"],
  ])("%s → %s", (input, expected) => {
    expect(parseFlexibleDate(input)).toBe(expected);
  });

  it.each(["", "31/02/2026", "2026-13-01", "ayer", "99/99/9999", "1999-01-01", "123"])(
    "rechaza %j",
    (input) => {
      expect(parseFlexibleDate(input)).toBeNull();
    },
  );
});

const ok: RawImportRow = {
  debtor_name: " Acme C.A. ",
  whatsapp_phone: "0412-555 0101",
  tax_id: "J-12345678-9",
  email: "",
  notes: "",
  invoice_number: " F-1001 ",
  amount_usd: "1.234,50",
  due_date: "31/12/2026",
};

describe("normalizeImportRow", () => {
  it("normaliza una fila válida y omite opcionales vacíos", () => {
    expect(normalizeImportRow(ok)).toEqual({
      ok: true,
      data: {
        debtor_name: "Acme C.A.",
        whatsapp_phone: "+584125550101",
        tax_id: "J-12345678-9",
        invoice_number: "F-1001",
        amount_usd: 1234.5,
        due_date: "2026-12-31",
      },
    });
  });

  it("reporta todos los errores de la fila a la vez", () => {
    const r = normalizeImportRow({
      ...ok,
      debtor_name: "A",
      whatsapp_phone: "12",
      email: "no-es-correo",
      invoice_number: "",
      amount_usd: "0",
      due_date: "32/13/2026",
    });
    expect(r).toEqual({
      ok: false,
      errors: {
        debtor_name: "Mínimo 2 caracteres",
        whatsapp_phone: "Teléfono inválido (7 a 15 dígitos)",
        email: "Correo inválido",
        invoice_number: "Requerido",
        amount_usd: "Monto inválido (debe ser mayor que 0)",
        due_date: "Fecha inválida (usa AAAA-MM-DD o DD/MM/AAAA)",
      },
    });
  });

  it("marca requeridos vacíos", () => {
    const r = normalizeImportRow({
      ...ok,
      debtor_name: "",
      whatsapp_phone: "",
      amount_usd: "",
      due_date: "",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toMatchObject({
        debtor_name: "Requerido",
        whatsapp_phone: "Requerido",
        amount_usd: "Requerido",
        due_date: "Requerido",
      });
    }
  });
});

describe("applyMapping y columnMappingSchema", () => {
  const headers = ["Cliente", "Teléfono", "Factura", "Monto", "Vence"];
  const mapping = autoDetectMapping(headers);

  it("extrae los campos mapeados de una fila", () => {
    const raw = applyMapping(["Acme", "0412-5550101", "F-1", "10", "2026-12-31"], mapping);
    expect(raw).toMatchObject({
      debtor_name: "Acme",
      invoice_number: "F-1",
      amount_usd: "10",
      email: "",
    });
  });

  it("acepta un mapeo completo y rechaza índices fuera de rango, faltantes y repetidos", () => {
    const schema = columnMappingSchema(headers.length);
    expect(schema.safeParse(mapping).success).toBe(true);
    expect(schema.safeParse({ ...mapping, notes: 9 }).success).toBe(false);
    expect(schema.safeParse(emptyMapping()).success).toBe(false);
    expect(schema.safeParse({ ...mapping, tax_id: mapping.debtor_name }).success).toBe(false);
    expect(schema.safeParse({ ...mapping, extra: 1 }).success).toBe(false);
  });
});
