// Genera apps/web/.env.local, apps/api/.env y .env (para docker compose) para desarrollo local.
// Uso: pnpm setup:env [--force]
//
// Apunta a la base de `pnpm pg:start` (Postgres en Docker). Para Neon, edita DATABASE_URL en los tres
// archivos con la cadena «pooled» de tu proyecto. No pisa archivos existentes salvo con --force
// (los secretos de sesión ya emitidos dejarían de valer).
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const force = process.argv.includes("--force");

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgresql://app:app@127.0.0.1:55432/smartcollections";
const secret = process.env.BETTER_AUTH_SECRET ?? randomBytes(32).toString("base64");

const web = [
  `DATABASE_URL=${DATABASE_URL}`,
  `BETTER_AUTH_SECRET=${secret}`,
  "BETTER_AUTH_URL=http://localhost:3000",
  "NEXT_PUBLIC_API_URL=http://localhost:4000",
  "NEXT_PUBLIC_APP_URL=http://localhost:3000",
  "",
].join("\n");

const api = [
  `DATABASE_URL=${DATABASE_URL}`,
  "API_PORT=4000",
  "WEB_ORIGIN=http://localhost:3000",
  "",
].join("\n");

// Docker Compose lee este .env de la raíz. Desde un contenedor, la base local está en el host.
const composeDb = DATABASE_URL.replace(/@(127\.0\.0\.1|localhost)/, "@host.docker.internal");
const compose = [`DATABASE_URL=${composeDb}`, `BETTER_AUTH_SECRET=${secret}`, ""].join("\n");

for (const [file, content] of [
  ["apps/web/.env.local", web],
  ["apps/api/.env", api],
  [".env", compose],
]) {
  const path = resolve(root, file);
  if (existsSync(path) && !force) {
    console.log(`= ${file} ya existe (usa --force para sobrescribirlo)`);
    continue;
  }
  writeFileSync(path, content);
  console.log(`+ ${file}`);
}
console.log("Listo. Estos archivos no se commitean.");
