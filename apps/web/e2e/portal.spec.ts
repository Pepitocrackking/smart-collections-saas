import { expect, test, type Page } from "@playwright/test";
import { login } from "./helpers";

const INVOICE_F0001 = "a1000001-0000-0000-0000-00000000000a";

/** Lee el enlace público desde el panel y cierra la sesión: lo que sigue lo ve un cliente anónimo. */
async function publicPath(page: Page, invoiceId: string) {
  await login(page, "demo@smartcollections.test");
  await page.goto(`/dashboard/facturas/${invoiceId}`);
  const link = (await page.locator("p.break-all").first().innerText()).trim();
  await page.context().clearCookies();
  return new URL(link).pathname;
}

test("portal: el cliente ve el desglose USD/Bs y los datos de pago sin cuenta", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const path = await publicPath(page, INVOICE_F0001);

  await page.goto(path);
  await expect(page.getByRole("heading", { name: "Factura F-0001" })).toBeVisible();
  await expect(page.getByText("Distribuidora Andina").first()).toBeVisible();
  await expect(page.getByTestId("balance-usd")).toHaveText("$1,250.00");
  // Seed: tasa BCV de hoy = 48,5 → 1250 × 48,5 = 60.625,00
  await expect(page.getByTestId("balance-bs")).toContainText("60.625,00");
  await expect(page.getByText(/Tasa BCV: 48,5 Bs\/USD/)).toBeVisible();

  await expect(page.getByRole("heading", { name: "Pago Móvil" })).toBeVisible();
  await expect(page.getByText("Banesco (0134)")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Zelle (USD)" })).toBeVisible();
  await expect(page.getByText("pagos@andina.example")).toBeVisible();

  // Botón copiar: deja el dato en el portapapeles
  await page
    .getByRole("heading", { name: "Zelle (USD)" })
    .locator("xpath=ancestor::section[1]")
    .getByRole("button", { name: "Copiar", exact: true })
    .first()
    .click();
  await expect(page.getByText("¡Copiado!")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("pagos@andina.example");

  // No filtra datos internos (teléfono/correo del deudor)
  const html = await page.content();
  expect(html).not.toContain("compras@elsol.example");
  expect(html).not.toContain("+584125550001");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("portal: enlace inexistente o mal formado muestra 'Enlace no válido'", async ({ page }) => {
  for (const token of ["abc", "f".repeat(64)]) {
    const res = await page.goto(`/pay/${token}`);
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Enlace no válido" })).toBeVisible();
  }
});
