import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Requiere `pnpm build` (shared, api y web) y Supabase local con el seed aplicado
  webServer: [
    {
      command: `pnpm exec next start -p ${PORT}`,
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
