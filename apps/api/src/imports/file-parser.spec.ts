import ExcelJS from "exceljs";
import { IMPORT_LIMITS } from "@smart-collections/shared";
import { detectDelimiter, parseTabularFile } from "./file-parser";

const csv = (text: string) => Buffer.from(text, "utf8");

async function xlsxBuffer(rows: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Facturas");
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("detectDelimiter", () => {
  it("detecta coma, punto y coma y tabulador", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
    expect(detectDelimiter("a\tb\tc")).toBe("\t");
  });
});

describe("parseTabularFile · CSV", () => {
  it("lee cabeceras y filas, ignora BOM y filas vacías", async () => {
    const t = await parseTabularFile(
      "f.csv",
      csv("﻿Cliente,Factura,Monto\nAcme,F-1,100\n\n,,\nBeta,F-2,50\n"),
    );
    expect(t.format).toBe("csv");
    expect(t.headers).toEqual(["Cliente", "Factura", "Monto"]);
    expect(t.rows).toEqual([
      ["Acme", "F-1", "100"],
      ["Beta", "F-2", "50"],
    ]);
  });

  it("soporta punto y coma, comillas y comas dentro de campos", async () => {
    const t = await parseTabularFile("f.CSV", csv('Cliente;Nota\n"Acme, C.A.";"dijo ""hola"""\n'));
    expect(t.rows).toEqual([["Acme, C.A.", 'dijo "hola"']]);
  });

  it("rellena filas cortas y renombra cabeceras vacías o duplicadas", async () => {
    const t = await parseTabularFile("f.csv", csv("A,,A\n1\n"));
    expect(t.headers).toEqual(["A", "Columna 2", "A (2)"]);
    expect(t.rows).toEqual([["1", "", ""]]);
  });

  it("rechaza archivo vacío y formato desconocido", async () => {
    await expect(parseTabularFile("f.csv", csv("\n\n"))).rejects.toThrow("vacío");
    await expect(parseTabularFile("f.csv", Buffer.alloc(0))).rejects.toThrow("vacío");
    await expect(parseTabularFile("f.pdf", csv("a,b"))).rejects.toThrow("Formato no soportado");
  });

  it("rechaza más filas o columnas que el límite", async () => {
    const many =
      "a\n" + Array.from({ length: IMPORT_LIMITS.maxRows + 1 }, (_, i) => String(i)).join("\n");
    await expect(parseTabularFile("f.csv", csv(many))).rejects.toThrow("demasiadas filas");
    const wide = Array.from({ length: IMPORT_LIMITS.maxColumns + 1 }, (_, i) => `c${i}`).join(",");
    await expect(parseTabularFile("f.csv", csv(wide + "\n1"))).rejects.toThrow(
      "demasiadas columnas",
    );
  });

  it("rechaza archivos que superan el tamaño máximo", async () => {
    await expect(
      parseTabularFile("f.csv", Buffer.alloc(IMPORT_LIMITS.maxFileBytes + 1, "a")),
    ).rejects.toThrow("5 MB");
  });
});

describe("parseTabularFile · XLSX", () => {
  it("lee números, fechas, fórmulas y texto como cadenas", async () => {
    const buf = await xlsxBuffer([
      ["Cliente", "Factura", "Monto", "Vence", "Total"],
      ["Acme", "F-1", 100.5, new Date(Date.UTC(2026, 11, 31)), { formula: "C2*2", result: 201 }],
    ]);
    const t = await parseTabularFile("f.xlsx", buf);
    expect(t.format).toBe("xlsx");
    expect(t.headers).toEqual(["Cliente", "Factura", "Monto", "Vence", "Total"]);
    expect(t.rows).toEqual([["Acme", "F-1", "100.5", "2026-12-31", "201"]]);
  });

  it("rechaza un .xlsx corrupto", async () => {
    await expect(parseTabularFile("f.xlsx", Buffer.from("no soy un excel"))).rejects.toThrow(
      "No se pudo leer el Excel",
    );
  });
});
