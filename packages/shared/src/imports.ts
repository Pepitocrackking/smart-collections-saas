import { z } from "zod";

/** Límites de la importación masiva (se validan en el API; la UI los muestra). */
export const IMPORT_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  maxRows: 5000,
  maxColumns: 50,
  previewRows: 10,
} as const;

export const IMPORT_ACCEPTED_EXTENSIONS = [".csv", ".xlsx"] as const;

export const importPreviewResponseSchema = z.object({
  fileName: z.string(),
  format: z.enum(["csv", "xlsx"]),
  headers: z.array(z.string()),
  totalRows: z.number().int().nonnegative(),
  sampleRows: z.array(z.array(z.string())),
});
export type ImportPreviewResponse = z.infer<typeof importPreviewResponseSchema>;

/** Campos de destino de la importación (deudor + factura en una sola fila). */
export const IMPORT_FIELDS = [
  {
    key: "debtor_name",
    label: "Nombre del deudor",
    required: true,
    aliases: [
      "cliente",
      "nombre",
      "razon social",
      "deudor",
      "customer",
      "partner",
      "nombre cliente",
      "name",
    ],
  },
  {
    key: "whatsapp_phone",
    label: "Teléfono / WhatsApp",
    required: true,
    aliases: [
      "telefono",
      "tlf",
      "celular",
      "movil",
      "whatsapp",
      "phone",
      "mobile",
      "telefono cliente",
    ],
  },
  {
    key: "tax_id",
    label: "RIF / Cédula",
    required: false,
    aliases: ["rif", "cedula", "ci", "nit", "tax id", "vat", "identificacion", "documento fiscal"],
  },
  {
    key: "email",
    label: "Correo electrónico",
    required: false,
    aliases: ["email", "correo", "e mail", "correo electronico", "mail"],
  },
  {
    key: "invoice_number",
    label: "Nº de factura",
    required: true,
    aliases: [
      "factura",
      "nro factura",
      "numero factura",
      "n factura",
      "numero",
      "nro",
      "documento",
      "invoice",
      "invoice number",
      "number",
      "referencia",
    ],
  },
  {
    key: "amount_usd",
    label: "Monto (USD)",
    required: true,
    aliases: [
      "monto",
      "total",
      "saldo",
      "importe",
      "amount",
      "monto usd",
      "total usd",
      "amount total",
      "por cobrar",
    ],
  },
  {
    key: "due_date",
    label: "Fecha de vencimiento",
    required: true,
    aliases: [
      "vencimiento",
      "fecha vencimiento",
      "fecha de vencimiento",
      "vence",
      "due date",
      "date due",
      "fecha limite",
      "fecha vcto",
    ],
  },
  {
    key: "notes",
    label: "Notas",
    required: false,
    aliases: ["notas", "nota", "observaciones", "observacion", "comentarios", "notes"],
  },
] as const;

export type ImportFieldKey = (typeof IMPORT_FIELDS)[number]["key"];
/** Índice de la columna del archivo asignada a cada campo (null = sin asignar). */
export type ColumnMapping = Record<ImportFieldKey, number | null>;

export function emptyMapping(): ColumnMapping {
  return Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, null])) as ColumnMapping;
}

/** minúsculas, sin acentos ni signos: "Nº Factura" → "n factura". */
export function normalizeHeader(header: string): string {
  return header
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Propone un mapeo comparando cada cabecera con los alias de cada campo
 * (exacto primero, luego "contiene"). Una columna se asigna a un solo campo.
 */
export function autoDetectMapping(headers: string[]): ColumnMapping {
  const mapping = emptyMapping();
  const normalized = headers.map(normalizeHeader);
  const used = new Set<number>();

  // 1) coincidencia exacta con un alias
  for (const field of IMPORT_FIELDS) {
    const idx = normalized.findIndex(
      (h, i) => !used.has(i) && h !== "" && (field.aliases as readonly string[]).includes(h),
    );
    if (idx !== -1) {
      mapping[field.key] = idx;
      used.add(idx);
    }
  }

  // 2) la cabecera contiene un alias (≥4 letras); gana el alias más largo y, a igualdad, la columna
  //    más a la izquierda. Se ignoran columnas de código/ID ("Código Cliente" no es el nombre).
  for (const field of IMPORT_FIELDS) {
    if (mapping[field.key] !== null) continue;
    let bestIdx = -1;
    let bestScore = 0;
    for (let idx = 0; idx < normalized.length; idx++) {
      const h = normalized[idx]!;
      if (used.has(idx) || h === "" || CODE_HEADER.test(h)) continue;
      const score = Math.max(
        0,
        ...(field.aliases as readonly string[])
          .filter((a) => a.length >= 4 && h.includes(a))
          .map((a) => a.length),
      );
      if (score > bestScore) {
        bestIdx = idx;
        bestScore = score;
      }
    }
    if (bestIdx !== -1) {
      mapping[field.key] = bestIdx;
      used.add(bestIdx);
    }
  }
  return mapping;
}

const CODE_HEADER = /^(codigo|cod|code|id)( |$)/;

/** Campos obligatorios que aún no tienen columna asignada. */
export function missingRequiredFields(mapping: ColumnMapping): ImportFieldKey[] {
  return IMPORT_FIELDS.filter((f) => f.required && mapping[f.key] === null).map((f) => f.key);
}

/** Dos campos no pueden apuntar a la misma columna. */
export function hasDuplicateColumns(mapping: ColumnMapping): boolean {
  const cols = Object.values(mapping).filter((v): v is number => v !== null);
  return new Set(cols).size !== cols.length;
}
