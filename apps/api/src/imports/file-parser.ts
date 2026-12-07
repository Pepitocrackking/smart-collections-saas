import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import { parse } from "csv-parse/sync";
import ExcelJS from "exceljs";
import { IMPORT_LIMITS } from "@smart-collections/shared";

export type TabularFormat = "csv" | "xlsx";

export interface ParsedTable {
  format: TabularFormat;
  headers: string[];
  /** Filas de datos (sin cabecera), todas como texto, rellenadas al ancho de la cabecera. */
  rows: string[][];
}

export function detectFormat(fileName: string): TabularFormat {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) return "csv";
  if (lower.endsWith(".xlsx")) return "xlsx";
  throw new BadRequestException("Formato no soportado: sube un archivo .csv o .xlsx.");
}

/** Elige el delimitador más frecuente en la primera línea (Excel en español exporta con `;`). */
export function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const candidates = [",", ";", "\t", "|"];
  let best = ",";
  let bestCount = 0;
  for (const c of candidates) {
    const count = firstLine.split(c).length - 1;
    if (count > bestCount) {
      best = c;
      bestCount = count;
    }
  }
  return best;
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") {
    if ("result" in value) return cellToString(value.result as ExcelJS.CellValue); // fórmula
    if ("richText" in value) return value.richText.map((t) => t.text).join("");
    if ("text" in value) return String(value.text); // hipervínculo
    if ("error" in value) return "";
  }
  return String(value).trim();
}

function normalize(matrix: string[][]): { headers: string[]; rows: string[][] } {
  const nonEmpty = matrix.filter((r) => r.some((c) => c.trim() !== ""));
  if (nonEmpty.length === 0) throw new BadRequestException("El archivo está vacío.");

  const rawHeaders = nonEmpty[0]!.map((h) => h.trim());
  let width = rawHeaders.length;
  while (width > 0 && rawHeaders[width - 1] === "") width--; // columnas vacías a la derecha
  if (width === 0)
    throw new BadRequestException("La primera fila debe contener los nombres de las columnas.");
  if (width > IMPORT_LIMITS.maxColumns) {
    throw new BadRequestException(
      `El archivo tiene demasiadas columnas (máximo ${IMPORT_LIMITS.maxColumns}).`,
    );
  }

  const seen = new Map<string, number>();
  const headers = rawHeaders.slice(0, width).map((h, i) => {
    const base = h || `Columna ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });

  const rows = nonEmpty.slice(1).map((r) => headers.map((_, i) => (r[i] ?? "").trim()));
  if (rows.length > IMPORT_LIMITS.maxRows) {
    throw new BadRequestException(
      `El archivo tiene demasiadas filas (máximo ${IMPORT_LIMITS.maxRows}).`,
    );
  }
  return { headers, rows };
}

export function parseCsv(buffer: Buffer): ParsedTable {
  const text = buffer.toString("utf8");
  let matrix: string[][];
  try {
    matrix = parse(text, {
      delimiter: detectDelimiter(text),
      relax_column_count: true,
      skip_empty_lines: true,
      bom: true,
    }) as string[][];
  } catch {
    throw new BadRequestException("No se pudo leer el CSV: revisa que esté bien formado.");
  }
  return { format: "csv", ...normalize(matrix) };
}

export async function parseXlsx(buffer: Buffer): Promise<ParsedTable> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new BadRequestException(
      "No se pudo leer el Excel: ¿está dañado o protegido con contraseña?",
    );
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException("El libro de Excel no tiene hojas.");
  if (sheet.rowCount > IMPORT_LIMITS.maxRows + 1 + 1000) {
    // corte barato antes de materializar la matriz (margen para filas vacías)
    throw new BadRequestException(
      `El archivo tiene demasiadas filas (máximo ${IMPORT_LIMITS.maxRows}).`,
    );
  }

  const matrix: string[][] = [];
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    for (let c = 1; c <= Math.min(row.cellCount, IMPORT_LIMITS.maxColumns + 1); c++) {
      cells.push(cellToString(row.getCell(c).value));
    }
    matrix.push(cells);
  });
  return { format: "xlsx", ...normalize(matrix) };
}

export async function parseTabularFile(fileName: string, buffer: Buffer): Promise<ParsedTable> {
  if (buffer.length === 0) throw new BadRequestException("El archivo está vacío.");
  if (buffer.length > IMPORT_LIMITS.maxFileBytes) {
    throw new PayloadTooLargeException("El archivo supera el tamaño máximo de 4 MB.");
  }
  const format = detectFormat(fileName);
  return format === "csv" ? parseCsv(buffer) : parseXlsx(buffer);
}
