// Carga los datos de demostración (supabase/demo/seed-demo.sql) en el Supabase local.
// Uso: pnpm db:demo   (requiere `pnpm db:start`). Re-ejecutable.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const CONTAINER = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_smart-collections";
const sql = readFileSync(
  fileURLToPath(new URL("../supabase/demo/seed-demo.sql", import.meta.url)),
  "utf8",
);

const r = spawnSync(
  "docker",
  ["exec", "-i", CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q"],
  { input: sql, encoding: "utf8" },
);
if (r.error || r.status !== 0) {
  console.error(r.stderr || r.error?.message || "Falló la carga de datos demo.");
  console.error(`¿Está corriendo Supabase local (pnpm db:start) y el contenedor ${CONTAINER}?`);
  process.exit(1);
}
console.log(
  "Datos demo cargados.\n  Usuario: presentacion@smartcollections.test\n  Contraseña: Demo1234!",
);
