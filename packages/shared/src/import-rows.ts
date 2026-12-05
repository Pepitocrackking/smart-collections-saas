import { z } from "zod";
import { normalizePhone } from "./domain";
import { IMPORT_FIELDS, type ColumnMapping, type ImportFieldKey } from "./imports";

/** Fila cruda del archivo ya mapeada a campos (todo texto). */
export type RawImportRow = Record<ImportFieldKey, string>;

/** Fila validada y normalizada, lista para insertar. */
export interface ImportRowData {
  debtor_name: string;
  whatsapp_phone: string;
  tax_id?: string;
  email?: string;
  notes?: string;
  invoice_number: string;
  amount_usd: number;
  due_date: string;
}

export type ImportRowErrors = Partial<Record<ImportFieldKey, string>>;

export type ImportRowResult =
  { ok: true; data: ImportRowData } | { ok: false; errors: ImportRowErrors };

/**
 * Convierte "150", "150.50", "1.234,56", "1,234.56", "$ 1 234,5" o "USD 80" en número con 2 decimales.
 * Devuelve null si no es un monto positivo reconocible.
 */
export function parseAmount(input: string): number | null {
  const cleaned = input.replace(/[^\d.,-]/g, "");
  if (!cleaned || cleaned.includes("-")) return null;

  const lastDot = cleaned.lastIndexOf(".");
  const lastComma = cleaned.lastIndexOf(",");
  let normalized: string;
  if (lastDot !== -1 && lastComma !== -1) {
    const decimalSep = lastDot > lastComma ? "." : ",";
    const thousandsSep = decimalSep === "." ? "," : ".";
    normalized = cleaned.split(thousandsSep).join("").replace(decimalSep, ".");
  } else if (lastComma !== -1 || lastDot !== -1) {
    const sep = lastComma !== -1 ? "," : ".";
    const parts = cleaned.split(sep);
    // "1.234" = mil doscientos treinta y cuatro (convención es-VE), pero "0,125" es decimal
    const isThousands =
      parts[0] !== "0" && (parts.length > 2 || (parts.length === 2 && parts[1]!.length === 3));
    normalized = isThousands ? parts.join("") : `${parts[0]}.${parts[1]}`;
  } else {
    normalized = cleaned;
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Math.round(Number(normalized) * 100) / 100;
  return Number.isFinite(value) && value > 0 ? value : null;
}

function validIso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d)
    return null;
  if (y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Acepta YYYY-MM-DD, DD/MM/YYYY (también con - o .), DD/MM/YY y números de serie de Excel. */
export function parseFlexibleDate(input: string): string | null {
  const v = input.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(v);
  if (m) return validIso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(v);
  if (m) {
    const year = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return validIso(year, Number(m[2]), Number(m[1]));
  }
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    const serial = Math.floor(Number(v));
    if (serial >= 36526 && serial <= 73415) {
      const date = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
      return validIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    }
  }
  return null;
}

const emailSchema = z.string().email();

/** Valida y normaliza una fila; devuelve todos los errores por campo (no solo el primero). */
export function normalizeImportRow(raw: RawImportRow): ImportRowResult {
  const errors: ImportRowErrors = {};
  const t = (k: ImportFieldKey) => (raw[k] ?? "").trim();

  const debtor_name = t("debtor_name");
  if (debtor_name.length < 2)
    errors.debtor_name = debtor_name ? "Mínimo 2 caracteres" : "Requerido";
  else if (debtor_name.length > 160) errors.debtor_name = "Máximo 160 caracteres";

  const phoneRaw = t("whatsapp_phone");
  const whatsapp_phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (!whatsapp_phone)
    errors.whatsapp_phone = phoneRaw ? "Teléfono inválido (7 a 15 dígitos)" : "Requerido";

  const tax_id = t("tax_id");
  if (tax_id.length > 40) errors.tax_id = "Máximo 40 caracteres";

  const email = t("email");
  if (email && (!emailSchema.safeParse(email).success || email.length > 200))
    errors.email = "Correo inválido";

  const notes = t("notes");
  if (notes.length > 500) errors.notes = "Máximo 500 caracteres";

  const invoice_number = t("invoice_number");
  if (!invoice_number) errors.invoice_number = "Requerido";
  else if (invoice_number.length > 60) errors.invoice_number = "Máximo 60 caracteres";

  const amountRaw = t("amount_usd");
  const amount_usd = amountRaw ? parseAmount(amountRaw) : null;
  if (amount_usd === null)
    errors.amount_usd = amountRaw ? "Monto inválido (debe ser mayor que 0)" : "Requerido";
  else if (amount_usd > 100_000_000) errors.amount_usd = "Monto demasiado alto";

  const dueRaw = t("due_date");
  const due_date = dueRaw ? parseFlexibleDate(dueRaw) : null;
  if (!due_date)
    errors.due_date = dueRaw ? "Fecha inválida (usa AAAA-MM-DD o DD/MM/AAAA)" : "Requerido";

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      debtor_name,
      whatsapp_phone: whatsapp_phone!,
      ...(tax_id && { tax_id }),
      ...(email && { email }),
      ...(notes && { notes }),
      invoice_number,
      amount_usd: amount_usd!,
      due_date: due_date!,
    },
  };
}

/** Extrae de una fila del archivo (array de celdas) los campos mapeados. */
export function applyMapping(row: string[], mapping: ColumnMapping): RawImportRow {
  return Object.fromEntries(
    IMPORT_FIELDS.map((f) => {
      const col = mapping[f.key];
      return [f.key, col === null ? "" : (row[col] ?? "")];
    }),
  ) as RawImportRow;
}

/** Mapeo recibido del cliente: índices enteros, obligatorios presentes y sin columnas repetidas. */
export function columnMappingSchema(columnCount: number) {
  const idx = z
    .number()
    .int()
    .min(0)
    .max(columnCount - 1)
    .nullable();
  return z
    .object(
      Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, idx])) as Record<
        ImportFieldKey,
        typeof idx
      >,
    )
    .strict()
    .superRefine((m, ctx) => {
      for (const f of IMPORT_FIELDS) {
        if (f.required && m[f.key] === null) {
          ctx.addIssue({ code: "custom", message: `Falta asignar: ${f.label}`, path: [f.key] });
        }
      }
      const cols = Object.values(m).filter((v): v is number => v !== null);
      if (new Set(cols).size !== cols.length) {
        ctx.addIssue({
          code: "custom",
          message: "Una misma columna está asignada a más de un dato",
        });
      }
    });
}

export type ImportRowStatus = "valid" | "error" | "duplicate_in_file" | "already_exists";

export interface ImportRowReport {
  /** Número de fila en el archivo original (la cabecera es la 1). */
  row: number;
  status: ImportRowStatus;
  invoice_number: string;
  debtor_name: string;
  errors?: { field: ImportFieldKey; message: string }[];
  /** Fila del archivo donde apareció primero este nº de factura (solo duplicate_in_file). */
  duplicate_of_row?: number;
}

export interface ImportValidationResponse {
  summary: {
    total: number;
    valid: number;
    errors: number;
    duplicatesInFile: number;
    alreadyExist: number;
  };
  /** Todas las filas que NO son válidas (errores y omitidas), en orden de fila. */
  issues: ImportRowReport[];
}

export interface ImportRunResponse {
  created: { invoices: number; debtorsCreated: number; debtorsReused: number };
  skipped: { errors: number; duplicatesInFile: number; alreadyExist: number };
  /** Filas no importadas (errores y omitidas), en orden de fila. */
  issues: ImportRowReport[];
}
