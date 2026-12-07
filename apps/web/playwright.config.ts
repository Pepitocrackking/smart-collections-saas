import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
/** Bandeja del correo simulado (la lee `e2e/helpers.ts`); .storage/ está en .gitignore. */
export const MAIL_OUTBOX_DIR = resolve(__dirname, "../../.storage/outbox-e2e");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // Contra una base remota (Neon, ~100 ms por consulta) los flujos largos pasan de 30 s: E2E_TIMEOUT_MS=120000
  timeout: Number(process.env.E2E_TIMEOUT_MS ?? 30_000),
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Requiere `pnpm build` (shared, db, storage, api y web) y Postgres local con el seed aplicado (`pnpm pg:reset`)
  webServer: [
    {
      command: `pnpm exec next start -p ${PORT}`,
      // la app corre en :3100 (no en el :3000 por defecto): Better Auth debe confiar en ese origen
      env: {
        BETTER_AUTH_URL: `http://localhost:${PORT}`,
        BETTER_AUTH_TRUSTED_ORIGINS: `http://localhost:${PORT}`,
        MAIL_OUTBOX_DIR,
        // regla HTTP de Better Auth para /two-factor/* (3 por 10 s y IP): los e2e comparten IP
        AUTH_HTTP_RATE_LIMIT_FACTOR: "1000",
      },
      url: `http://localhost:${PORT}/login`,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: "pnpm --filter @smart-collections/api start",
      // los e2e hacen muchas llamadas desde una sola IP: se relajan los límites del portal
      env: { RATE_LIMIT_FACTOR: "1000" },
      url: "http://localhost:4000/health",
      reuseExistingServer: true,
      timeout: 60_000,
    },
  ],
});
