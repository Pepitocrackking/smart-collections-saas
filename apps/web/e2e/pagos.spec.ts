import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("pagos: la bandeja lista los reportes pendientes de mi organización", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await page.getByRole("link", { name: "Pagos" }).click();
  await expect(page.getByRole("heading", { name: "Pagos reportados" })).toBeVisible();

  const row = page.getByRole("row", { name: /F-0006/ });
  await expect(row).toContainText("Pago Móvil");
  await expect(row).toContainText("00123456");
  await expect(row).toContainText("$150.00");
  await expect(row).toContainText("Pendiente");
  await expect(row).toContainText("Sin comprobante");

  await page.getByRole("link", { name: "Aprobados" }).click();
  await expect(page.getByText("Sin resultados")).toBeVisible();
});

test("pagos: otra organización no ve los reportes ni el comprobante ajeno", async ({ page }) => {
  await login(page, "otro@smartcollections.test");
  await page.goto("/dashboard/pagos");
  await expect(page.getByText("No hay pagos por revisar")).toBeVisible();
  await expect(page.getByText("00123456")).toHaveCount(0);

  const res = await page.request.get(
    "/dashboard/pagos/c1000001-0000-0000-0000-00000000000a/comprobante",
    { maxRedirects: 0 },
  );
  expect(res.status()).toBe(404); // RLS: ni siquiera sabe que existe
});

test("pagos: sin sesión no se abre ningún comprobante", async ({ page }) => {
  const res = await page.request.get(
    "/dashboard/pagos/c1000001-0000-0000-0000-00000000000a/comprobante",
    { maxRedirects: 0 },
  );
  // el proxy redirige a /login
  expect([307, 308, 401]).toContain(res.status());
});
