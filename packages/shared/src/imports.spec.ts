import {
  autoDetectMapping,
  hasDuplicateColumns,
  missingRequiredFields,
  normalizeHeader,
  emptyMapping,
} from "./imports";

describe("normalizeHeader", () => {
  it("quita acentos, signos y mayúsculas", () => {
    expect(normalizeHeader("  Nº Factura ")).toBe("n factura");
    expect(normalizeHeader("Teléfono")).toBe("telefono");
    expect(normalizeHeader("Fecha_de_Vencimiento")).toBe("fecha de vencimiento");
  });
});

describe("autoDetectMapping", () => {
  it("detecta cabeceras típicas en español", () => {
    const m = autoDetectMapping([
      "Cliente",
      "RIF",
      "Teléfono",
      "Correo",
      "Nº Factura",
      "Monto",
      "Fecha de vencimiento",
    ]);
    expect(m).toMatchObject({
      debtor_name: 0,
      tax_id: 1,
      whatsapp_phone: 2,
      email: 3,
      invoice_number: 4,
      amount_usd: 5,
      due_date: 6,
      notes: null,
    });
    expect(missingRequiredFields(m)).toEqual([]);
    expect(hasDuplicateColumns(m)).toBe(false);
  });

  it("detecta cabeceras estilo Odoo/inglés", () => {
    const m = autoDetectMapping(["Customer", "Mobile", "Number", "Total", "Due Date"]);
    expect(m).toMatchObject({
      debtor_name: 0,
      whatsapp_phone: 1,
      invoice_number: 2,
      amount_usd: 3,
      due_date: 4,
    });
  });

  it("no confunde columnas de código con el dato (Código Cliente ≠ nombre)", () => {
    const m = autoDetectMapping([
      "Código Cliente",
      "Nombre del Cliente",
      "RIF / Cédula",
      "Saldo USD",
    ]);
    expect(m).toMatchObject({ debtor_name: 1, tax_id: 2, amount_usd: 3 });
  });

  it("no asigna la misma columna a dos campos y reporta lo que falta", () => {
    const m = autoDetectMapping(["Cliente", "Total"]);
    expect(hasDuplicateColumns(m)).toBe(false);
    expect(missingRequiredFields(m).sort()).toEqual([
      "due_date",
      "invoice_number",
      "whatsapp_phone",
    ]);
  });

  it("mapeo vacío no tiene duplicados y faltan los 5 obligatorios", () => {
    expect(hasDuplicateColumns(emptyMapping())).toBe(false);
    expect(missingRequiredFields(emptyMapping())).toHaveLength(5);
  });
});
