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
