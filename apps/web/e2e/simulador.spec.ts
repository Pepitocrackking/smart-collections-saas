import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test("simulador: muestra los mensajes del día sin enviar ni guardar nada y abre el portal del cliente", async ({
  page,
}) => {
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/cobranza");
  const history = page.getByRole("table", { name: "Historial de envíos" }).locator("tbody tr");
  const before = await history.count();

  const sim = page.getByTestId("simulator");
  await expect(sim).toContainText("No envía ni guarda nada");
  // 10 días adelante: F-0004 (vence en +12) entra en la regla «3 días antes» y F-0001 dispara la alerta
  await sim.getByLabel("Simular para el día").fill(inDays(10));
  await sim.getByRole("button", { name: "Simular ejecución diaria" }).click();

  const result = page.getByTestId("simulation-result");
  await expect(result.getByRole("status")).toContainText("saldrían");
  const messages = page.getByTestId("simulated-message");
  await expect(messages.first()).toBeVisible();
  const first = messages.filter({ hasText: "Farmacia Santa Rosa" }).first();
  await expect(first).toContainText("F-0004");
  await expect(first).toContainText("WhatsApp");
  await expect(first).toContainText("+58414");
  await expect(first).toContainText("vence en 2 días");
  // variables ya sustituidas: ninguna llave sin resolver y con el enlace real del portal
  await expect(first).not.toContainText("{{");
  await expect(first).toContainText("/pay/");

  // vista previa del portal tal como la ve el cliente
  await first.getByRole("button", { name: "Ver portal del cliente" }).click();
  const frame = page.frameLocator('iframe[title^="Portal de pago de la factura F-0004"]');
  await expect(frame.getByRole("heading", { name: "Factura F-0004" })).toBeVisible();
  await first.getByRole("button", { name: "Ocultar portal del cliente" }).click();
  await expect(page.getByTestId("portal-preview")).toHaveCount(0);

  // dry-run de verdad: el historial y la cola no cambian
  await page.reload();
  await expect(history).toHaveCount(before);
});

test("simulador: una fecha fuera de rango se rechaza con un mensaje claro", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/cobranza");
  const sim = page.getByTestId("simulator");
  await sim.getByLabel("Simular para el día").fill(inDays(800));
  await sim.getByRole("button", { name: "Simular ejecución diaria" }).click();
  await expect(sim.getByRole("alert")).toContainText("menos de un año");
});

test("simulador: un viewer no lo ve y la API se lo niega", async ({ page }) => {
  await login(page, "viewer@smartcollections.test");
  await page.goto("/dashboard/cobranza");
  await expect(page.getByTestId("simulator")).toHaveCount(0);
  const res = await page.request.post("/api/dunning/simulate", { data: {} });
  expect(res.status()).toBe(403);
});
