import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, extname, relative, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { del, get, put } from "@vercel/blob";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Almacenamiento de comprobantes de pago (privado). Dos drivers:
 *   · `local`: carpeta en disco (desarrollo, tests y despliegues de un solo servidor)
 *   · `s3`: cualquier servicio compatible con S3 (Cloudflare R2, AWS S3, MinIO…)
 *   · `blob`: Vercel Blob privado (gratis en el plan Hobby, sin cuenta aparte)
 *
 * Las claves son rutas `org/factura/uuid.ext` que genera el servidor; nunca vienen del cliente.
 */
export interface ReceiptStorage {
  readonly driver: "local" | "s3" | "blob";
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
  /**
   * Cómo entregar el archivo al navegador: `redirect` = URL firmada de corta vida (S3); `file` = el
   * propio servidor lo transmite (disco local). null si el archivo no existe.
   */
  open(key: string, ttlSeconds?: number): Promise<ReceiptAccess | null>;
}

export type ReceiptAccess =
  | { kind: "redirect"; url: string }
  | { kind: "file"; contentType: string; size: number; body: NodeJS.ReadableStream };

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
};

// ============ disco local ============
export function createLocalStorage(dir: string): ReceiptStorage {
  const root = resolve(dir);
  /** Resuelve la clave dentro de `root`; rechaza `..` y rutas absolutas. */
  const pathOf = (key: string) => {
    const full = resolve(root, key);
    const rel = relative(root, full);
    if (!rel || rel.startsWith("..") || rel.split(sep).includes("..") || resolve(rel) === rel) {
      throw new Error("Clave de almacenamiento no válida.");
    }
    return full;
  };
  return {
    driver: "local",
    async put(key, body) {
      const file = pathOf(key);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, body, { flag: "wx" }); // nunca sobrescribe
    },
    async remove(key) {
      await rm(pathOf(key), { force: true });
    },
    async open(key) {
      const file = pathOf(key);
      const info = await stat(file).catch(() => null);
      if (!info?.isFile()) return null;
      return {
        kind: "file",
        contentType: MIME[extname(file).toLowerCase()] ?? "application/octet-stream",
        size: info.size,
        body: createReadStream(file),
      };
    },
  };
}

/** Lee un archivo entero (para tests o archivos pequeños). */
export async function readLocal(dir: string, key: string): Promise<Buffer> {
  return readFile(resolve(dir, key));
}

// ============ S3 / R2 ============
export interface S3Options {
  bucket: string;
  region?: string;
  /** R2: https://<cuenta>.r2.cloudflarestorage.com · MinIO: http://localhost:9000 */
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
}

export function createS3Storage(opts: S3Options, client?: S3Client): ReceiptStorage {
  const s3 =
    client ??
    new S3Client({
      region: opts.region ?? "auto",
      endpoint: opts.endpoint,
      forcePathStyle: opts.forcePathStyle ?? Boolean(opts.endpoint),
      credentials: { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey },
    });
  return {
    driver: "s3",
    async put(key, body, contentType) {
      await s3.send(
        new PutObjectCommand({
          Bucket: opts.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    },
    async remove(key) {
      await s3.send(new DeleteObjectCommand({ Bucket: opts.bucket, Key: key }));
    },
    async open(key, ttlSeconds = 60) {
      const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: opts.bucket, Key: key }), {
        expiresIn: ttlSeconds,
      });
      return { kind: "redirect", url };
    },
  };
}

// ============ Vercel Blob (privado) ============
export interface BlobOptions {
  /** Token de lectura/escritura de la tienda (`BLOB_READ_WRITE_TOKEN`). */
  token: string;
}

/**
 * Blobs privados: ni siquiera con la URL se puede leer sin el token, así que no hay URL firmada;
 * el servidor (que ya comprobó la pertenencia a la organización) transmite el archivo (`file`).
 */
export function createBlobStorage(opts: BlobOptions): ReceiptStorage {
  const { token } = opts;
  return {
    driver: "blob",
    async put(key, body, contentType) {
      await put(key, body, {
        access: "private",
        contentType,
        addRandomSuffix: false, // la clave ya es única (uuid)
        allowOverwrite: false, // nunca sobrescribe
        token,
      });
    },
    async remove(key) {
      await del(key, { token });
    },
    async open(key) {
      const res = await get(key, { access: "private", token, useCache: false });
      if (!res || res.statusCode !== 200) return null;
      return {
        kind: "file",
        contentType:
          res.blob.contentType || MIME[extname(key).toLowerCase()] || "application/octet-stream",
        size: res.blob.size,
        body: Readable.fromWeb(res.stream as unknown as WebReadableStream),
      };
    },
  };
}

// ============ configuración por entorno ============
type Env = Record<string, string | undefined>;

/**
 * `STORAGE_DRIVER=local|s3|blob` (por defecto `local`).
 *   local → `STORAGE_LOCAL_DIR` (por defecto `<raíz del repo>/.storage`, que comparten api y web)
 *   s3    → `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `S3_REGION`
 *   blob  → `BLOB_READ_WRITE_TOKEN`
 */
export function createStorageFromEnv(env: Env = process.env): ReceiptStorage {
  const driver = (env.STORAGE_DRIVER ?? "local").toLowerCase();
  if (driver === "local") {
    return createLocalStorage(env.STORAGE_LOCAL_DIR || resolve(process.cwd(), "../../.storage"));
  }
  if (driver === "s3") {
    const missing = ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"].filter(
      (k) => !env[k],
    );
    if (missing.length) {
      throw new Error(`STORAGE_DRIVER=s3 requiere ${missing.join(", ")}.`);
    }
    return createS3Storage({
      bucket: env.S3_BUCKET!,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
      endpoint: env.S3_ENDPOINT || undefined,
      region: env.S3_REGION || undefined,
      forcePathStyle: env.S3_FORCE_PATH_STYLE ? env.S3_FORCE_PATH_STYLE === "true" : undefined,
    });
  }
  if (driver === "blob") {
    if (!env.BLOB_READ_WRITE_TOKEN)
      throw new Error("STORAGE_DRIVER=blob requiere BLOB_READ_WRITE_TOKEN.");
    return createBlobStorage({ token: env.BLOB_READ_WRITE_TOKEN });
  }
  throw new Error(`STORAGE_DRIVER desconocido: «${driver}» (usa local, s3 o blob).`);
}
