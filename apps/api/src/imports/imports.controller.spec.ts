import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { SupabaseService } from "../supabase/supabase.service";
import { ImportsModule } from "./imports.module";

const rpcMock = jest.fn();

function fakeSupabase(role: "owner" | "admin" | "viewer" | null, existing: string[] = []) {
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    in: (_col: string, values: string[]) =>
      Promise.resolve({
        data: values
          .filter((v) => existing.includes(v))
          .map((invoice_number) => ({ invoice_number })),
        error: null,
      }),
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
      rpc: rpcMock,
    },
  };
}

async function makeApp(
  role: "owner" | "admin" | "viewer" | null,
  existing: string[] = [],
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [ImportsModule] })
    .useMocker((token) => (token === SupabaseService ? fakeSupabase(role, existing) : undefined))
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

describe("POST /imports/validate", () => {
  let app: INestApplication;
  afterEach(async () => app.close());

  const file = Buffer.from(
    [
      "Cliente,Teléfono,Factura,Monto,Vence",
      "Acme,0412-5550101,F-1,100,31/12/2026",
      "Beta,0414-5550102,F-2,xx,31/12/2026",
      "Gamma,0416-5550103,F-3,50,31/12/2026",
    ].join("\n"),
  );
  const mapping = {
    debtor_name: 0,
    whatsapp_phone: 1,
    tax_id: null,
    email: null,
    invoice_number: 2,
    amount_usd: 3,
    due_date: 4,
    notes: null,
  };

  const send = (a: INestApplication, m: unknown, token = "valido") =>
    request(a.getHttpServer())
      .post("/imports/validate")
      .set("Authorization", `Bearer ${token}`)
      .field("mapping", typeof m === "string" ? m : JSON.stringify(m))
      .attach("file", file, "f.csv");

  it("devuelve el resumen y las filas con problemas", async () => {
    app = await makeApp("admin", ["F-3"]);
    const res = await send(app, mapping).expect(201);
    expect(res.body.summary).toEqual({
      total: 3,
      valid: 1,
      errors: 1,
      duplicatesInFile: 0,
      alreadyExist: 1,
    });
    expect(res.body.issues.map((i: { row: number; status: string }) => [i.row, i.status])).toEqual([
      [3, "error"],
      [4, "already_exists"],
    ]);
  });

  it("400 con mapeo inválido, incompleto o fuera de rango", async () => {
    app = await makeApp("admin");
    await send(app, "no-json").expect(400);
    await send(app, { ...mapping, amount_usd: null }).expect(400);
    await send(app, { ...mapping, notes: 99 }).expect(400);
    await send(app, { ...mapping, tax_id: 0 }).expect(400);
  });

  it("401 sin sesión y 403 para viewer", async () => {
    app = await makeApp("viewer");
    await send(app, mapping, "malo").expect(401);
    await send(app, mapping).expect(403);
  });
});

describe("POST /imports/run", () => {
  let app: INestApplication;
  beforeEach(() => rpcMock.mockReset());
  afterEach(async () => app.close());

  const csv = Buffer.from(
    [
      "Cliente,Teléfono,Factura,Monto,Vence",
      "Acme,0412-5550101,F-1,100,31/12/2026",
      "Beta,0414-5550102,F-2,xx,31/12/2026",
      "Gamma,0416-5550103,F-3,50,31/12/2026",
      "Gamma,0416-5550103,F-3,50,31/12/2026",
    ].join("\n"),
  );
  const mapping = {
    debtor_name: 0,
    whatsapp_phone: 1,
    tax_id: null,
    email: null,
    invoice_number: 2,
    amount_usd: 3,
    due_date: 4,
    notes: null,
  };
  const send = (a: INestApplication, extra?: Record<string, string>) => {
    const req = request(a.getHttpServer())
      .post("/imports/run")
      .set("Authorization", "Bearer valido")
      .field("mapping", JSON.stringify(mapping));
    for (const [k, v] of Object.entries(extra ?? {})) req.field(k, v);
    return req.attach("file", csv, "f.csv");
  };

  it("importa solo las filas válidas, con la org del guard, y resume lo omitido", async () => {
    rpcMock.mockResolvedValue({
      data: { invoices_created: 1, invoices_skipped: 0, debtors_created: 1, debtors_reused: 0 },
      error: null,
    });
    app = await makeApp("owner", ["F-3"]);
    // un cliente malicioso intenta fijar la organización: se ignora
    const res = await send(app, { org_id: "otra-org" }).expect(201);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith("import_invoices", {
      p_org: "org-1",
      p_rows: [
        {
          debtor_name: "Acme",
          whatsapp_phone: "+584125550101",
          invoice_number: "F-1",
          amount_usd: 100,
          due_date: "2026-12-31",
        },
      ],
    });
    expect(res.body.created).toEqual({ invoices: 1, debtorsCreated: 1, debtorsReused: 0 });
    expect(res.body.skipped).toEqual({ errors: 1, duplicatesInFile: 1, alreadyExist: 1 });
  });

  it("no llama a la BD si no hay filas válidas", async () => {
    app = await makeApp("admin", ["F-1", "F-3"]);
    const res = await send(app).expect(201);
    expect(rpcMock).not.toHaveBeenCalled();
    expect(res.body.created.invoices).toBe(0);
  });

  it("500 sin guardar nada si falla la transacción", async () => {
    rpcMock.mockResolvedValue({ data: null, error: { message: "boom" } });
    app = await makeApp("owner");
    const res = await send(app).expect(500);
    expect(res.body.message).toContain("no se guardó nada");
  });

  it("403 para viewer y sin llamar a la BD", async () => {
    app = await makeApp("viewer");
    await send(app).expect(403);
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
