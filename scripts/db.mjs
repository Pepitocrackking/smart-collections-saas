// Runner de base de datos (Postgres plano: Docker local o Neon). Uso: node scripts/db.mjs <comando>
//
//   migrate   aplica las migraciones pendientes de db/migrations (tabla public.schema_migrations)
//   seed      carga db/seed.sql           (SOLO desarrollo/tests: crea usuarios con clave conocida)
//   demo      carga db/demo/seed-demo.sql (datos de demostración; re-ejecutable)
//   reset     (solo local) recrea la base desde cero + migrate + seed
//   test      (solo local) corre los tests pgTAP de db/tests dentro del contenedor
//
// Variables (valores por defecto = el contenedor de `pnpm db:start`):
//   DATABASE_URL        conexión del rol propietario, la misma que usa la app (en Neon: la de neondb_owner)
//   ADMIN_DATABASE_URL  superusuario local, solo para reset/test
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://app:app@127.0.0.1:55432/smartcollections";
const ADMIN_URL =
  process.env.ADMIN_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:55432/postgres";
const CONTAINER = process.env.DB_CONTAINER ?? "smart-collections-db";

const file = (...p) => resolve(root, ...p);

async function withClient(url, fn) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/** Ejecuta un archivo SQL entero en una transacción (protocolo simple: admite varias sentencias). */
async function runFile(client, path) {
  const sql = readFileSync(path, "utf8");
  try {
    await client.query("begin");
    await client.query(sql);
    await client.query("commit");
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw new Error(`${path}: ${e.message}`);
  }
}

function assertLocal(cmd) {
  const host = new URL(DATABASE_URL).hostname;
  if (!["127.0.0.1", "localhost", "db"].includes(host)) {
    throw new Error(`«${cmd}» solo se permite contra una base local (host actual: ${host}).`);
  }
}

async function migrate() {
  const dir = file("db/migrations");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  let applied = 0;
  await withClient(DATABASE_URL, async (c) => {
    await c.query(
      "create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    // RLS sin políticas: ningún rol de la app la ve (el propietario sí, por ser dueño)
    await c.query("alter table public.schema_migrations enable row level security");
    const done = new Set(
      (await c.query("select name from public.schema_migrations")).rows.map((r) => r.name),
    );
    for (const f of files) {
      if (done.has(f)) continue;
      process.stdout.write(`  aplicando ${f}\n`);
      await c.query("begin");
      try {
        await c.query(readFileSync(resolve(dir, f), "utf8"));
        await c.query("insert into public.schema_migrations (name) values ($1)", [f]);
        await c.query("commit");
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw new Error(`${f}: ${e.message}`);
      }
      applied++;
    }
  });
  console.log(applied ? `Migraciones aplicadas: ${applied}.` : "Base al día: nada que migrar.");
}

async function loadSql(path, label) {
  await withClient(DATABASE_URL, (c) => runFile(c, path));
  console.log(`${label} cargado.`);
}

async function reset() {
  assertLocal("reset");
  const dbName = new URL(DATABASE_URL).pathname.slice(1);
  await withClient(ADMIN_URL, async (c) => {
    await c.query(`drop database if exists ${dbName} with (force)`);
    await c.query(`create database ${dbName} owner app`);
  });
  const adminDb = new URL(ADMIN_URL);
  adminDb.pathname = `/${dbName}`;
  // pgTAP en su propio esquema: así sus ~1000 funciones no ensucian `public` (que auditan los tests)
  await withClient(adminDb.toString(), async (c) => {
    await c.query("create schema if not exists tap");
    await c.query("create extension if not exists pgtap with schema tap");
    await c.query("grant usage on schema tap to public");
  });
  await migrate();
  await loadSql(file("db/seed.sql"), "Seed");
}

function test() {
  assertLocal("test");
  const r = spawnSync(
    "docker",
    [
      "exec",
      "-e",
      "PGOPTIONS=-c search_path=public,tap",
      CONTAINER,
      "sh",
      "-c",
      "pg_prove -U postgres -d smartcollections /db/tests/*.test.sql",
    ],
    { stdio: "inherit" },
  );
  process.exit(r.status ?? 1);
}

const commands = {
  migrate,
  seed: () => loadSql(file("db/seed.sql"), "Seed"),
  demo: async () => {
    await loadSql(file("db/demo/seed-demo.sql"), "Datos demo");
    console.log("  Usuario: presentacion@smartcollections.test\n  Contraseña: Demo1234!");
  },
  reset,
  test,
};

const cmd = process.argv[2];
if (!commands[cmd]) {
  console.error(`Uso: node scripts/db.mjs <${Object.keys(commands).join("|")}>`);
  process.exit(2);
}
try {
  await commands[cmd]();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
