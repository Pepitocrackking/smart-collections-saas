import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const API = "http://localhost:4000";

test("realtime: un pago reportado aparece al instante (aviso + contador) y baja al aprobarlo", async ({
  page,
  request,
}) => {
  const ts = Date.now();
  const number = `RT-${ts}`;

  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/facturas/nuevo");
  await page.getByLabel("Deudor").selectOption({ label: "Abastos El Sol C.A." });
  await page.getByLabel("Número de factura").fill(number);
  await page.getByLabel("Monto (USD)").fill("80");
  await page.getByLabel("Fecha de vencimiento").fill("2030-01-15");
  await page.getByRole("button", { name: "Guardar factura" }).click();
  await expect(page).toHaveURL(/\/dashboard\/facturas$/);
  await page.getByRole("link", { name: number }).click();
  const link = (await page.locator("p.break-all").first().innerText()).trim();
  const token = new URL(link).pathname.split("/").pop()!;

  // Panel abierto en el resumen: el contador actual (el seed trae 1 pendiente)
  await page.goto("/dashboard");
  const badge = page.getByTestId("pending-badge");
  await expect(badge).toBeVisible();
  const before = Number(await badge.innerText());

  // Un cliente anónimo reporta el pago (sin sesión, directo al portal)
  const res = await request.post(`${API}/public/invoices/${token}/reports`, {
    multipart: { method: "zelle", referenceNumber: `RT-REF-${ts}`, amountReported: "80" },
  });
  expect(res.status()).toBe(201);

  // Sin recargar: aviso, contador y la factura pasa a "en revisión"
  const toast = page.getByRole("status").filter({ hasText: "Nuevo pago reportado" });
  await expect(toast).toBeVisible({ timeout: 15_000 });
  await expect(toast).toContainText("$80.00");
  await expect(toast).toContainText(`RT-REF-${ts}`);
  await expect(toast).toContainText(number);
  await expect(badge).toHaveText(String(before + 1));

  // Desde el aviso se llega a la bandeja, donde ya está la fila (sin recargar manualmente)
  await toast.getByRole("link", { name: "Revisar pagos" }).click();
  await expect(page).toHaveURL(/\/dashboard\/pagos$/);
  const row = page.getByRole("row", { name: new RegExp(`RT-REF-${ts}`) });
  await expect(row).toBeVisible();

  // Aprobar: el contador baja
  await row.getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(`RT-REF-${ts}`) })).toHaveCount(0);
  await expect(badge).toHaveText(String(before));
});

test("realtime: una pantalla ya abierta en la bandeja muestra la fila nueva sin recargar", async ({
  page,
  request,
}) => {
  const ts = Date.now();
  const number = `RT2-${ts}`;
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/facturas/nuevo");
  await page.getByLabel("Deudor").selectOption({ label: "Abastos El Sol C.A." });
  await page.getByLabel("Número de factura").fill(number);
  await page.getByLabel("Monto (USD)").fill("55");
  await page.getByLabel("Fecha de vencimiento").fill("2030-01-15");
  await page.getByRole("button", { name: "Guardar factura" }).click();
  await page.getByRole("link", { name: number }).click();
  const token = new URL((await page.locator("p.break-all").first().innerText()).trim()).pathname
    .split("/")
    .pop()!;

  await page.goto("/dashboard/pagos");
  await expect(page.getByRole("heading", { name: "Pagos reportados" })).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(`RT2-REF-${ts}`) })).toHaveCount(0);

  await request.post(`${API}/public/invoices/${token}/reports`, {
    multipart: { method: "pago_movil", referenceNumber: `RT2-REF-${ts}`, amountReported: "55" },
  });
  await expect(page.getByRole("row", { name: new RegExp(`RT2-REF-${ts}`) })).toBeVisible({
    timeout: 15_000,
  });
});
