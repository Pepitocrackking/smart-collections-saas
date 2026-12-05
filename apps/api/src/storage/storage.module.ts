import { Global, Module } from "@nestjs/common";
import { createStorageFromEnv, type ReceiptStorage } from "@smart-collections/storage";

/** Token de inyección del almacenamiento de comprobantes (disco local o S3/R2). */
export const RECEIPT_STORAGE = Symbol("RECEIPT_STORAGE");
export type { ReceiptStorage };

@Global()
@Module({
  providers: [{ provide: RECEIPT_STORAGE, useFactory: () => createStorageFromEnv(process.env) }],
  exports: [RECEIPT_STORAGE],
})
export class StorageModule {}
