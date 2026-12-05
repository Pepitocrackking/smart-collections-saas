import {
  applyMapping,
  normalizeImportRow,
  type ColumnMapping,
  type ImportFieldKey,
  type ImportRowData,
  type ImportRowReport,
  type ImportValidationResponse,
} from "@smart-collections/shared";

export interface ValidatedRow {
  /** Número de fila en el archivo original (la cabecera es la 1). */
  row: number;
  data: ImportRowData;
}

export interface ValidationOutcome {
  response: ImportValidationResponse;
  /** Filas listas para importar (válidas, únicas y que no existen ya en la organización). */
  valid: ValidatedRow[];
}

/** Nº de facturas que ya existen en la org, a partir de los de las filas válidas del archivo. */
export type ExistingLookup = (invoiceNumbers: string[]) => Promise<Set<string>>;

/**
 * Valida el archivo fila a fila. Una fila queda como: válida, con error de formato, duplicada dentro
 * del archivo (gana la primera válida) o ya existente en la organización (se omite, no se sobrescribe).
 */
export async function validateTable(
  rows: string[][],
  mapping: ColumnMapping,
  lookupExisting: ExistingLookup,
): Promise<ValidationOutcome> {
  const issues: ImportRowReport[] = [];
  const candidates: ValidatedRow[] = [];

  rows.forEach((cells, i) => {
    const row = i + 2;
    const raw = applyMapping(cells, mapping);
    const result = normalizeImportRow(raw);
    if (!result.ok) {
      issues.push({
        row,
        status: "error",
        invoice_number: raw.invoice_number.trim(),
        debtor_name: raw.debtor_name.trim(),
        errors: Object.entries(result.errors).map(([field, message]) => ({
          field: field as ImportFieldKey,
          message: message!,
        })),
      });
      return;
    }
    candidates.push({ row, data: result.data });
  });

  const firstRowByNumber = new Map<string, number>();
  const unique: ValidatedRow[] = [];
  let duplicatesInFile = 0;
  for (const c of candidates) {
    const first = firstRowByNumber.get(c.data.invoice_number);
    if (first !== undefined) {
      duplicatesInFile++;
      issues.push({
        row: c.row,
        status: "duplicate_in_file",
        invoice_number: c.data.invoice_number,
        debtor_name: c.data.debtor_name,
        duplicate_of_row: first,
      });
    } else {
      firstRowByNumber.set(c.data.invoice_number, c.row);
      unique.push(c);
    }
  }

  const existing = unique.length
    ? await lookupExisting(unique.map((u) => u.data.invoice_number))
    : new Set<string>();
  const valid: ValidatedRow[] = [];
  let alreadyExist = 0;
  for (const u of unique) {
    if (existing.has(u.data.invoice_number)) {
      alreadyExist++;
      issues.push({
        row: u.row,
        status: "already_exists",
        invoice_number: u.data.invoice_number,
        debtor_name: u.data.debtor_name,
      });
    } else {
      valid.push(u);
    }
  }

  issues.sort((a, b) => a.row - b.row);
  return {
    valid,
    response: {
      summary: {
        total: rows.length,
        valid: valid.length,
        errors: issues.filter((x) => x.status === "error").length,
        duplicatesInFile,
        alreadyExist,
      },
      issues,
    },
  };
}
