import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const API = "http://localhost:4000";
const INVOICE_F0005 = "a1000005-0000-0000-0000-00000000000a";

test("regenerar el enlace de pago invalida el anterior y queda en el historial", async ({
  page,
}) => {
  await login(page, "demo@smartcollections.test");
  await page.goto(`/dashboard/facturas/${INVOICE_F0005}`);
  const oldLink = (await page.locator("p.break-all").first().innerText()).trim();
  const oldPath = new URL(oldLink).pathname;

  // el enlace viejo funciona
  const before = await page.request.get(`${API}/public/invoices/${oldPath.split("/").pop()}`);
  expect(before.ok()).toBe(true);

  page.once("dialog", (d) => {
    expect(d.message()).toContain("dejarán de funcionar");
    return d.accept();
  });
  await page.getByRole("button", { name: "Regenerar enlace" }).click();

  await expect(async () => {
    const now = (await page.locator("p.break-all").first().innerText()).trim();
    expect(now).not.toBe(oldLink);
    expect(now).toMatch(/\/pay\/[0-9a-f]{64}$/);
  }).toPass();
  await expect(page.getByText(/regeneró el enlace de pago/)).toBeVisible();

  // el anterior ya no existe, ni en la API ni en la página; el nuevo sí
  const after = await page.request.get(`${API}/public/invoices/${oldPath.split("/").pop()}`);
  expect(after.status()).toBe(404);
  const newPath = new URL((await page.locator("p.break-all").first().innerText()).trim()).pathname;
  await page.context().clearCookies();
  await page.goto(oldPath);
  await expect(page.getByText("Enlace no válido")).toBeVisible();
  await page.goto(newPath);
  await expect(page.getByRole("heading", { name: "Factura F-0005" })).toBeVisible();
});

test("un viewer no ve el botón de regenerar", async ({ page }) => {
  await login(page, "viewer@smartcollections.test");
  await page.goto(`/dashboard/facturas/${INVOICE_F0005}`);
  await expect(page.getByRole("heading", { name: "Enlace de pago" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Regenerar enlace" })).toHaveCount(0);
});
