import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { del, get, put } from "@vercel/blob";
import {
  createBlobStorage,
  createLocalStorage,
  createS3Storage,
  createStorageFromEnv,
  readLocal,
  type ReceiptAccess,
} from "./index";

jest.mock("@vercel/blob", () => ({ put: jest.fn(), get: jest.fn(), del: jest.fn() }));
const putMock = put as unknown as jest.Mock;
const getMock = get as unknown as jest.Mock;
const delMock = del as unknown as jest.Mock;

const collect = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c as Buffer));
  return Buffer.concat(chunks);
};

describe("almacenamiento local", () => {
  let dir: string;
  beforeEach(async () => (dir = await mkdtemp(join(tmpdir(), "sc-storage-"))));
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it("guarda, abre (con su tipo) y borra un comprobante", async () => {
    const s = createLocalStorage(dir);
    await s.put("org/inv/a.png", Buffer.from("PNGDATA"), "image/png");
    expect((await readLocal(dir, "org/inv/a.png")).toString()).toBe("PNGDATA");

    const access = (await s.open("org/inv/a.png")) as Extract<ReceiptAccess, { kind: "file" }>;
    expect(access.kind).toBe("file");
    expect(access.contentType).toBe("image/png");
    expect(access.size).toBe(7);
    expect((await collect(access.body)).toString()).toBe("PNGDATA");

    await s.remove("org/inv/a.png");
    expect(await s.open("org/inv/a.png")).toBeNull();
    await expect(s.remove("org/inv/a.png")).resolves.toBeUndefined(); // borrar dos veces no falla
  });

  it("no sobrescribe un archivo existente", async () => {
    const s = createLocalStorage(dir);
    await s.put("o/i/a.pdf", Buffer.from("1"), "application/pdf");
    await expect(s.put("o/i/a.pdf", Buffer.from("2"), "application/pdf")).rejects.toThrow();
    expect((await readLocal(dir, "o/i/a.pdf")).toString()).toBe("1");
  });

  it("rechaza claves que se salen de la carpeta", async () => {
    const s = createLocalStorage(dir);
    for (const key of ["../fuera.png", "a/../../fuera.png", "/etc/passwd", "", "."]) {
      await expect(s.put(key, Buffer.from("x"), "image/png")).rejects.toThrow("no válida");
      await expect(s.open(key)).rejects.toThrow("no válida");
    }
  });
});

describe("almacenamiento S3 / R2", () => {
  const opts = {
    bucket: "comprobantes",
    endpoint: "https://cuenta.r2.cloudflarestorage.com",
    accessKeyId: "AKIATEST",
    secretAccessKey: "secreto",
  };

  it("genera una URL firmada de corta vida sin tocar la red", async () => {
    const access = await createS3Storage(opts).open("org/inv/a.png", 60);
    expect(access?.kind).toBe("redirect");
    const url = new URL((access as { url: string }).url);
    expect(url.host).toBe("cuenta.r2.cloudflarestorage.com");
    expect(url.pathname).toBe("/comprobantes/org/inv/a.png");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("60");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });

  it("put y remove mandan el comando correcto al bucket", async () => {
    const send = jest.fn().mockResolvedValue({});
    const s = createS3Storage(opts, { send } as never);
    await s.put("o/i/a.png", Buffer.from("x"), "image/png");
    await s.remove("o/i/a.png");
    const [put, del] = send.mock.calls.map((c) => c[0].input);
    expect(put).toMatchObject({
      Bucket: "comprobantes",
      Key: "o/i/a.png",
      ContentType: "image/png",
    });
    expect(del).toEqual({ Bucket: "comprobantes", Key: "o/i/a.png" });
  });
});

describe("almacenamiento Vercel Blob (privado)", () => {
  beforeEach(() => jest.clearAllMocks());
  const storage = () => createBlobStorage({ token: "tok" });

  it("put sube en privado, sin sufijo aleatorio y sin sobrescribir", async () => {
    await storage().put("org/inv/a.png", Buffer.from("x"), "image/png");
    expect(putMock).toHaveBeenCalledWith("org/inv/a.png", Buffer.from("x"), {
      access: "private",
      contentType: "image/png",
      addRandomSuffix: false,
      allowOverwrite: false,
      token: "tok",
    });
  });

  it("open transmite el archivo (nunca una URL pública) con su tipo y tamaño", async () => {
    const web = new Response(Buffer.from("hola")).body;
    getMock.mockResolvedValue({
      statusCode: 200,
      stream: web,
      blob: { contentType: "image/png", size: 4 },
    });
    const access = (await storage().open("org/inv/a.png")) as Extract<
      ReceiptAccess,
      { kind: "file" }
    >;
    expect(getMock).toHaveBeenCalledWith("org/inv/a.png", {
      access: "private",
      token: "tok",
      useCache: false,
    });
    expect(access.kind).toBe("file");
    expect(access.contentType).toBe("image/png");
    expect(access.size).toBe(4);
    expect((await collect(access.body)).toString()).toBe("hola");
  });

  it("open devuelve null si el archivo no existe", async () => {
    getMock.mockResolvedValue(null);
    expect(await storage().open("org/inv/no.png")).toBeNull();
  });

  it("remove borra por clave con el token", async () => {
    await storage().remove("org/inv/a.png");
    expect(delMock).toHaveBeenCalledWith("org/inv/a.png", { token: "tok" });
  });
});

describe("createStorageFromEnv", () => {
  it("usa disco local por defecto", () => {
    expect(createStorageFromEnv({}).driver).toBe("local");
  });
  it("s3 exige sus variables", () => {
    expect(() => createStorageFromEnv({ STORAGE_DRIVER: "s3" })).toThrow(/S3_BUCKET/);
    expect(
      createStorageFromEnv({
        STORAGE_DRIVER: "s3",
        S3_BUCKET: "b",
        S3_ACCESS_KEY_ID: "k",
        S3_SECRET_ACCESS_KEY: "s",
      }).driver,
    ).toBe("s3");
  });
  it("blob exige su token", () => {
    expect(() => createStorageFromEnv({ STORAGE_DRIVER: "blob" })).toThrow(/BLOB_READ_WRITE_TOKEN/);
    expect(
      createStorageFromEnv({ STORAGE_DRIVER: "blob", BLOB_READ_WRITE_TOKEN: "t" }).driver,
    ).toBe("blob");
  });
  it("rechaza un driver desconocido", () => {
    expect(() => createStorageFromEnv({ STORAGE_DRIVER: "ftp" })).toThrow("desconocido");
  });
});
