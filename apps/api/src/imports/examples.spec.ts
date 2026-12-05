import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { autoDetectMapping, missingRequiredFields } from "@smart-collections/shared";
import { parseTabularFile } from "./file-parser";
import { validateTable } from "./import-validation";

const EXAMPLES = resolve(__dirname, "../../../../examples");
const none = () => Promise.resolve(new Set<string>());

async function load(name: string) {
  return parseTabularFile(name, readFileSync(resolve(EXAMPLES, name)));
}

describe("archivos de ejemplo (examples/)", () => {
  it("Saint (CSV con ; , BOM, DD/MM/AAAA y 1.234,56)", async () => {
    const table = await load("saint-cuentas-por-cobrar.csv");
    expect(table.headers).toHaveLength(8);
    const mapping = autoDetectMapping(table.headers);
    expect(missingRequiredFields(mapping)).toEqual([]);
    // "Código Cliente" no debe confundirse con el nombre del deudor
    expect(table.headers[mapping.debtor_name!]).toBe("Nombre del Cliente");
    expect(table.headers[mapping.amount_usd!]).toBe("Monto Pendiente");

    const { response, valid } = await validateTable(table.rows, mapping, none);
    expect(response.summary).toEqual({
      total: 11,
      valid: 7,
      errors: 3,
      duplicatesInFile: 1,
      alreadyExist: 0,
    });
    expect(valid[0]!.data).toMatchObject({
      debtor_name: "Distribuidora Los Andes C.A.",
      whatsapp_phone: "+584125550111",
      tax_id: "J-30123456-7",
      invoice_number: "FAC-00101",
      amount_usd: 1250,
      due_date: "2027-01-15",
    });
    expect(response.issues.map((i) => [i.row, i.status])).toEqual([
      [8, "duplicate_in_file"],
      [9, "error"],
      [10, "error"],
      [11, "error"],
    ]);
  });

  it("Odoo (CSV con cabeceras en inglés y 1,234.56)", async () => {
    const table = await load("odoo-invoices.csv");
    const mapping = autoDetectMapping(table.headers);
    expect(missingRequiredFields(mapping)).toEqual([]);
    expect(table.headers[mapping.due_date!]).toBe("Due Date");
    expect(table.headers[mapping.amount_usd!]).toBe("Amount Due");

    const { response, valid } = await validateTable(table.rows, mapping, none);
    expect(response.summary).toEqual({
      total: 8,
      valid: 5,
      errors: 2,
      duplicatesInFile: 1,
      alreadyExist: 0,
    });
    expect(valid.find((v) => v.data.invoice_number === "INV/2026/0005")!.data.amount_usd).toBe(
      12480.75,
    );
  });

  it("Excel (.xlsx con fechas y números reales)", async () => {
    const table = await load("facturas-excel.xlsx");
    expect(table.format).toBe("xlsx");
    const mapping = autoDetectMapping(table.headers);
    expect(missingRequiredFields(mapping)).toEqual([]);
    expect(table.headers[mapping.tax_id!]).toBe("RIF / Cédula");
    expect(table.headers[mapping.notes!]).toBe("Observaciones");

    const { response, valid } = await validateTable(table.rows, mapping, none);
    expect(response.summary).toEqual({
      total: 8,
      valid: 5,
      errors: 2,
      duplicatesInFile: 1,
      alreadyExist: 0,
    });
    expect(valid[0]!.data).toMatchObject({
      invoice_number: "A-2001",
      amount_usd: 1850,
      due_date: "2027-01-10",
      notes: "Pago a 30 días",
    });
  });
});
