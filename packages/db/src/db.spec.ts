import { sql } from "drizzle-orm";
import {
  createDb,
  createPgRateLimitStore,
  debtors,
  invoices,
  organizations,
  pgError,
  type Db,
} from "./index";

// Requiere el Postgres local sembrado: `pnpm pg:start && pnpm pg:reset`
const URL = process.env.DATABASE_URL ?? "postgresql://app:app@127.0.0.1:55432/smartcollections";
const OWNER_A = "11111111-1111-1111-1111-111111111111";
const VIEWER_A = "22222222-2222-2222-2222-222222222222";
const OWNER_B = "33333333-3333-3333-3333-333333333333";
const ORG_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

let db: Db;
beforeAll(() => {
  db = createDb({ url: URL, max: 3 });
});
afterAll(() => db.close());

describe("withUser (RLS)", () => {
  it("cada usuario ve solo las facturas de su organización", async () => {
    const a = await db.withUser(OWNER_A, (tx) => tx.select().from(invoices));
    const b = await db.withUser(OWNER_B, (tx) => tx.select().from(invoices));
    expect(a).toHaveLength(8);
    expect(new Set(a.map((i) => i.org_id))).toEqual(new Set([ORG_A]));
    expect(b).toHaveLength(1);
  });

  it("admin (propietario) se salta RLS y ve todo", async () => {
    const all = await db.admin.select().from(invoices);
    expect(all).toHaveLength(9);
  });

  it("el rol vuelve a la normalidad al terminar la transacción (el pool reutiliza conexiones)", async () => {
    await db.withUser(OWNER_A, async (tx) => {
      const r = await tx.execute(sql`select current_user as u, auth.uid() as uid`);
      expect(r.rows[0]).toEqual({ u: "authenticated", uid: OWNER_A });
    });
    // El propietario depende del entorno ("app" en local, "neondb_owner" en Neon): lo que
    // importa es que NO quede como "authenticated" ni arrastre las claims del usuario.
    const owner = decodeURIComponent(new globalThis.URL(URL).username);
    for (let i = 0; i < 5; i++) {
      const r = await db.admin.execute(sql`select current_user as u, auth.uid() as uid`);
      expect(r.rows[0]).toEqual({ u: owner, uid: null });
    }
  });

  it("un viewer lee pero no escribe; otra organización no puede escribir en la mía", async () => {
    const read = await db.withUser(VIEWER_A, (tx) => tx.select().from(debtors));
    expect(read.length).toBeGreaterThan(0);
    await expect(
      db.withUser(VIEWER_A, (tx) =>
        tx
          .insert(debtors)
          .values({ org_id: ORG_A, name: "No debería", whatsapp_phone: "+584120000000" }),
      ),
    ).rejects.toThrow();
    await expect(
      db.withUser(OWNER_B, (tx) =>
        tx
          .insert(debtors)
          .values({ org_id: ORG_A, name: "Intruso", whatsapp_phone: "+584120000001" }),
      ),
    ).rejects.toThrow();
  });

  it("revierte todo si la función lanza", async () => {
    await expect(
      db.withUser(OWNER_A, async (tx) => {
        await tx
          .insert(debtors)
          .values({ org_id: ORG_A, name: "Temporal", whatsapp_phone: "+584120000002" });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    const left = await db.admin.execute(
      sql`select count(*)::int as n from public.debtors where name = 'Temporal'`,
    );
    expect(left.rows[0]).toEqual({ n: 0 });
  });

  it("rechaza ids que no son uuid (nada de inyectar claims)", async () => {
    await expect(db.withUser("x'); drop table invoices;--", async () => 1)).rejects.toThrow("uuid");
  });

  it("webhook_secret no es legible por un usuario (privilegio por columna) pero sí el resto", async () => {
    const err = await db.withUser(OWNER_A, (tx) => tx.select().from(organizations)).catch((e) => e);
    expect(pgError(err)).toMatchObject({ code: "42501" });
    const ok = await db.withUser(OWNER_A, (tx) =>
      tx.select({ id: organizations.id, name: organizations.name }).from(organizations),
    );
    expect(ok).toEqual([{ id: ORG_A, name: "Distribuidora Andina" }]);
  });
});

describe("pgError", () => {
  it("desenvuelve el error de Postgres que Drizzle esconde en cause (código y mensaje de las funciones SQL)", async () => {
    const dup = await db.admin
      .insert(invoices)
      .values({
        org_id: ORG_A,
        debtor_id: "d0000001-0000-0000-0000-00000000000a",
        invoice_number: "F-0001",
        amount_usd: 1,
        due_date: "2030-01-01",
        public_token: "t",
      })
      .catch((e) => e);
    expect(pgError(dup)).toMatchObject({ code: "23505" });
    const forbidden = await db
      .withUser(OWNER_B, (tx) =>
        tx.execute(
          sql`select public.review_payment_report('c1000001-0000-0000-0000-00000000000a', true)`,
        ),
      )
      .catch((e) => e);
    expect(pgError(forbidden)).toMatchObject({ code: "42501", message: "forbidden" });
    expect(pgError(new Error("otra cosa"))).toBeNull();
  });
});

describe("tipos", () => {
  it("numeric llega como number y las fechas como string ISO", async () => {
    const [inv] = await db.admin.select().from(invoices).limit(1);
    expect(typeof inv!.amount_usd).toBe("number");
    expect(typeof inv!.due_date).toBe("string");
    expect(inv!.due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof inv!.created_at).toBe("string");
  });

  it("las funciones SQL del dashboard se llaman con el usuario y respetan su organización", async () => {
    const r = await db.withUser(OWNER_A, (tx) =>
      tx.execute(sql`select * from public.dashboard_summary(${ORG_A}::uuid)`),
    );
    expect(Number(r.rows[0]!.total_open_usd)).toBeCloseTo(5970.5, 2);
  });
});

describe("límite de intentos (auth.rate_limit_hit)", () => {
  const store = () => createPgRateLimitStore(db);
  const key = () => `test:${Math.random().toString(36).slice(2)}`;

  it("cuenta intentos en la ventana y reporta el tiempo restante", async () => {
    const k = key();
    expect(await store().hit(k, 60)).toMatchObject({ hits: 1 });
    expect(await store().hit(k, 60)).toMatchObject({ hits: 2 });
    const third = await store().hit(k, 60);
    expect(third.hits).toBe(3);
    expect(third.resetInSec).toBeGreaterThan(0);
    expect(third.resetInSec).toBeLessThanOrEqual(60);
  });

  it("es atómico: 20 intentos simultáneos suman exactamente 20", async () => {
    const k = key();
    const results = await Promise.all(Array.from({ length: 20 }, () => store().hit(k, 60)));
    expect(results.map((r) => r.hits).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 20 }, (_, i) => i + 1),
    );
  });

  it("la ventana vencida reinicia el contador", async () => {
    const k = key();
    await store().hit(k, 60);
    await db.admin.execute(
      sql`update auth.rate_limits set window_start = now() - interval '2 minutes' where key = ${k}`,
    );
    expect(await store().hit(k, 60)).toMatchObject({ hits: 1 });
  });

  it("reset y prune", async () => {
    const k = key();
    await store().hit(k, 60);
    await store().reset(k);
    expect(await store().hit(k, 60)).toMatchObject({ hits: 1 });
    await db.admin.execute(
      sql`update auth.rate_limits set window_start = now() - interval '2 days' where key = ${k}`,
    );
    expect(await store().prune(86_400)).toBeGreaterThanOrEqual(1);
    const left = await db.admin.execute(sql`select 1 from auth.rate_limits where key = ${k}`);
    expect(left.rows).toHaveLength(0);
  });

  it("los roles de la app no pueden leer ni llamar al límite", async () => {
    await expect(
      db.withUser(OWNER_A, (tx) => tx.execute(sql`select * from auth.rate_limits`)),
    ).rejects.toBeDefined();
    await expect(
      db.withUser(OWNER_A, (tx) => tx.execute(sql`select * from auth.rate_limit_hit('x', 10)`)),
    ).rejects.toBeDefined();
  });
});

describe("secretos del segundo factor (auth.two_factors)", () => {
  it("los roles de la app no pueden leer secretos ni códigos de respaldo", async () => {
    await expect(
      db.withUser(OWNER_A, (tx) =>
        tx.execute(sql`select secret, backup_codes from auth.two_factors`),
      ),
    ).rejects.toBeDefined();
    await expect(
      db.withUser(OWNER_A, (tx) => tx.execute(sql`select two_factor_enabled from auth.users`)),
    ).rejects.toBeDefined();
  });
});
