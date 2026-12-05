import "server-only";
import { createStorageFromEnv, type ReceiptStorage } from "@smart-collections/storage";

const g = globalThis as unknown as { __scStorage?: ReceiptStorage };

/** Almacenamiento de comprobantes (disco local o S3/R2 según `STORAGE_DRIVER`). */
export function getStorage(): ReceiptStorage {
  return (g.__scStorage ??= createStorageFromEnv(process.env));
}
