import { RECEIPT_LIMITS } from "@smart-collections/shared";

export interface DetectedReceipt {
  mime: (typeof RECEIPT_LIMITS.mimeTypes)[number];
  ext: "jpg" | "png" | "webp" | "pdf";
}

/**
 * Detecta el tipo REAL del archivo por sus primeros bytes (no confía en el nombre ni en el
 * Content-Type que declara el cliente). Devuelve null si no es jpeg/png/webp/pdf.
 */
export function detectReceipt(buf: Buffer): DetectedReceipt | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return { mime: "image/jpeg", ext: "jpg" };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    buf.subarray(0, 4).toString("latin1") === "RIFF" &&
    buf.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-")
    return { mime: "application/pdf", ext: "pdf" };
  return null;
}
