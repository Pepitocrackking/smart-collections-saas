import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { SupabaseService } from "../supabase/supabase.service";
import { ImportsModule } from "./imports.module";

function fakeSupabase(role: "owner" | "admin" | "viewer" | null) {
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: () =>
      Promise.resolve({ data: role ? { org_id: "org-1", role } : null, error: null }),
  };
  return {
    admin: {
      auth: {
        getUser: (token: string) =>
          Promise.resolve(
            token === "valido"
              ? { data: { user: { id: "user-1" } }, error: null }
              : { data: { user: null }, error: { message: "bad jwt" } },
          ),
      },
      from: () => query,
    },
  };
}

async function makeApp(role: "owner" | "admin" | "viewer" | null): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [ImportsModule] })
    .useMocker((token) => (token === SupabaseService ? fakeSupabase(role) : undefined))
    .compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

const csv = Buffer.from("Cliente,Factura,Monto\nAcme,F-1,100\nBeta,F-2,50\n");

describe("POST /imports/preview", () => {
  let app: INestApplication;
  afterEach(async () => app.close());

  it("401 sin token o con token inválido", async () => {
    app = await makeApp("owner");
    await request(app.getHttpServer()).post("/imports/preview").expect(401);
    await request(app.getHttpServer())
      .post("/imports/preview")
      .set("Authorization", "Bearer malo")
      .expect(401);
  });

  it("401 si el usuario no pertenece a ninguna organización", async () => {
    app = await makeApp(null);
    await request(app.getHttpServer())
      .post("/imports/preview")
      .set("Authorization", "Bearer valido")
      .attach("file", csv, "f.csv")
      .expect(401);
  });

  it("403 para viewer", async () => {
    app = await makeApp("viewer");
    await request(app.getHttpServer())
      .post("/imports/preview")
      .set("Authorization", "Bearer valido")
      .attach("file", csv, "f.csv")
      .expect(403);
  });

  it("400 sin archivo o con formato no soportado", async () => {
    app = await makeApp("admin");
    await request(app.getHttpServer())
      .post("/imports/preview")
      .set("Authorization", "Bearer valido")
      .expect(400);
    await request(app.getHttpServer())
      .post("/imports/preview")
      .set("Authorization", "Bearer valido")
      .attach("file", csv, "f.txt")
      .expect(400);
  });

  it("413 si el archivo supera 5 MB", async () => {
    app = await makeApp("owner");
    await request(app.getHttpServer())
      .post("/imports/preview")
      .set("Authorization", "Bearer valido")
      .attach("file", Buffer.alloc(5 * 1024 * 1024 + 10, "a"), "grande.csv")
      .expect(413);
  });

  it("200 devuelve cabeceras, total y muestra", async () => {
    app = await makeApp("owner");
    const res = await request(app.getHttpServer())
      .post("/imports/preview")
      .set("Authorization", "Bearer valido")
      .attach("file", csv, "facturas.csv")
      .expect(201);
    expect(res.body).toEqual({
      fileName: "facturas.csv",
      format: "csv",
      headers: ["Cliente", "Factura", "Monto"],
      totalRows: 2,
      sampleRows: [
        ["Acme", "F-1", "100"],
        ["Beta", "F-2", "50"],
      ],
    });
  });
});
