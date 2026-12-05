import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("cada organización ve solo sus datos", async ({ page }) => {
  await login(page, "otro@smartcollections.test");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Agencia Delta").first()).toBeVisible();

  await page.goto("/dashboard/facturas");
  await expect(page.getByRole("row", { name: /F-0001/ })).toHaveCount(1);
  await expect(page.getByRole("row", { name: /F-0002/ })).toHaveCount(0);

  await page.goto("/dashboard/deudores");
  await expect(page.getByRole("link", { name: "Estudio Norte" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Abastos El Sol C.A." })).toHaveCount(0);

  // Acceder por URL a una factura de otra organización → 404
  const res = await page.goto("/dashboard/facturas/a1000001-0000-0000-0000-00000000000a");
  expect(res?.status()).toBe(404);
});

test("el usuario demo ve sus facturas de Distribuidora Andina", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/facturas");
  // las 8 del seed (otros tests pueden haber creado más en esta organización)
  for (let n = 1; n <= 8; n++) {
    await expect(page.getByRole("row", { name: new RegExp(`F-000${n}`) })).toHaveCount(1);
  }
  await page.goto("/dashboard/facturas?estado=overdue");
  await expect(page.getByRole("row", { name: /F-0005/ })).toContainText("Vencida");
});

test("el rol viewer es de solo lectura", async ({ page }) => {
  await login(page, "viewer@smartcollections.test");
  await page.goto("/dashboard/deudores");
  await expect(page.getByRole("link", { name: "Abastos El Sol C.A." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nuevo deudor" })).toHaveCount(0);
  const res = await page.goto("/dashboard/deudores/nuevo");
  expect(res?.status()).toBe(404);
  await page.goto("/dashboard/configuracion");
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
});
