// Genera apps/web/.env.local, apps/api/.env y .env (para docker compose) a partir de `supabase status`.
// Uso: pnpm setup:env   (requiere `pnpm db:start` corriendo)
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const raw = execSync("npx supabase status -o json", { cwd: root, encoding: "utf8" });
const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
const s = JSON.parse(json);

const web = [
  `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${s.ANON_KEY}`,
  "NEXT_PUBLIC_API_URL=http://localhost:4000",
  "NEXT_PUBLIC_APP_URL=http://localhost:3000",
  "",
].join("\n");

const api = [
  `SUPABASE_URL=${s.API_URL}`,
  `SUPABASE_SERVICE_ROLE_KEY=${s.SERVICE_ROLE_KEY}`,
  "API_PORT=4000",
  "WEB_ORIGIN=http://localhost:3000",
  "",
].join("\n");

// Docker Compose lee este .env de la raíz (el contenedor llega a Supabase por host.docker.internal)
const compose = [
  `SUPABASE_SERVICE_ROLE_KEY=${s.SERVICE_ROLE_KEY}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${s.ANON_KEY}`,
  `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}`,
  "",
].join("\n");

writeFileSync(resolve(root, "apps/web/.env.local"), web);
writeFileSync(resolve(root, ".env"), compose);
writeFileSync(resolve(root, "apps/api/.env"), api);
console.log("Escritos apps/web/.env.local, apps/api/.env y .env (no se commitean).");
