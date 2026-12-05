import { autoDetectMapping } from "@smart-collections/shared";
import { validateTable } from "./import-validation";

const headers = ["Cliente", "Teléfono", "Factura", "Monto", "Vence"];
const mapping = autoDetectMapping(headers);
const none = () => Promise.resolve(new Set<string>());

describe("validateTable", () => {
  it("separa válidas, con error, duplicadas en el archivo y ya existentes", async () => {
    const rows = [
      ["Acme", "0412-5550101", "F-1", "100", "31/12/2026"], // fila 2: válida
      ["Beta", "0414-5550102", "F-2", "abc", "2026-12-31"], // fila 3: monto inválido
      ["Acme", "0412-5550101", "F-1", "100", "31/12/2026"], // fila 4: duplicada de la 2
      ["Gamma", "0416-5550103", "F-3", "50,5", "2027-01-15"], // fila 5: ya existe en BD
      ["Delta", "12", "", "10", "2027-01-15"], // fila 6: teléfono + nº factura
      ["Epsilon", "0424-5550104", "F-5", "75", "2027-02-01"], // fila 7: válida
    ];
    const lookup = jest.fn((numbers: string[]) =>
      Promise.resolve(new Set(numbers.filter((n) => n === "F-3"))),
    );

    const { response, valid } = await validateTable(rows, mapping, lookup);

    expect(response.summary).toEqual({
      total: 6,
      valid: 2,
      errors: 2,
      duplicatesInFile: 1,
      alreadyExist: 1,
    });
    expect(valid.map((v) => [v.row, v.data.invoice_number])).toEqual([
      [2, "F-1"],
      [7, "F-5"],
    ]);
    expect(response.issues.map((i) => [i.row, i.status])).toEqual([
      [3, "error"],
      [4, "duplicate_in_file"],
      [5, "already_exists"],
      [6, "error"],
    ]);
    expect(response.issues[0]!.errors).toEqual([
      { field: "amount_usd", message: "Monto inválido (debe ser mayor que 0)" },
    ]);
    expect(response.issues[1]!.duplicate_of_row).toBe(2);
    expect(response.issues[3]!.errors!.map((e) => e.field).sort()).toEqual([
      "invoice_number",
      "whatsapp_phone",
    ]);
    // solo consulta la BD con las facturas únicas y válidas
    expect(lookup).toHaveBeenCalledWith(["F-1", "F-3", "F-5"]);
  });

  it("una fila inválida no oculta a una válida con el mismo número", async () => {
    const rows = [
      ["Acme", "0412-5550101", "F-1", "mal", "2026-12-31"],
      ["Acme", "0412-5550101", "F-1", "100", "2026-12-31"],
    ];
    const { response, valid } = await validateTable(rows, mapping, none);
    expect(response.summary).toMatchObject({ valid: 1, errors: 1, duplicatesInFile: 0 });
    expect(valid[0]!.row).toBe(3);
  });

  it("no consulta la BD si no hay filas válidas y maneja archivo sin datos", async () => {
    const lookup = jest.fn(none);
    const r = await validateTable([["", "", "", "", ""]], mapping, lookup);
    expect(r.response.summary.errors).toBe(1);
    expect(lookup).not.toHaveBeenCalled();
    expect((await validateTable([], mapping, lookup)).response.summary.total).toBe(0);
  });
});
