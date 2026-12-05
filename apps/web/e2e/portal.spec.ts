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

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("portal: el cliente reporta un pago en Bs con comprobante y la factura pasa a en revisión", async ({
  page,
}) => {
  const number = `PAY-${Date.now()}`;
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/facturas/nuevo");
  await page.getByLabel("Deudor").selectOption({ label: "Abastos El Sol C.A." });
  await page.getByLabel("Número de factura").fill(number);
  await page.getByLabel("Monto (USD)").fill("200");
  await page.getByLabel("Fecha de vencimiento").fill("2030-01-15");
  await page.getByRole("button", { name: "Guardar factura" }).click();
  await expect(page).toHaveURL(/\/dashboard\/facturas$/);
  await page.getByRole("link", { name: number }).click();
  const path = new URL((await page.locator("p.break-all").first().innerText()).trim()).pathname;
  await page.context().clearCookies();

  await page.goto(path);
  await expect(page.getByTestId("balance-usd")).toHaveText("$200.00");
  const form = page.getByRole("form", { name: "Reportar pago" });

  // Validaciones del lado del cliente: archivo de tipo no permitido
  await form.getByLabel("Método de pago").selectOption("pago_movil");
  await form.getByLabel("Número de referencia").fill("00998877");
  await form.getByLabel(/Comprobante/).setInputFiles({
    name: "virus.exe",
    mimeType: "application/x-msdownload",
    buffer: Buffer.from("MZ"),
  });
  await form.getByRole("button", { name: /enviar reporte/ }).click();
  await expect(page.getByText("El comprobante debe ser JPG, PNG, WebP o PDF.")).toBeVisible();

  // Monto sugerido en Bs = 200 × 48,5 = 9700,00; pago parcial de 4.850,00 Bs = 100 USD
  await expect(form.getByLabel(/Monto pagado/)).toHaveValue("9700.00");
  await form.getByLabel(/Monto pagado/).fill("4.850,00");
  await form.getByLabel(/Comprobante/).setInputFiles({
    name: "pago.png",
    mimeType: "image/png",
    buffer: PNG_1PX,
  });
  await form.getByRole("button", { name: /enviar reporte/ }).click();
  await expect(page.getByText("Recibimos tu reporte de pago")).toBeVisible();

  // El portal ahora muestra "en revisión"
  await page.reload();
  await expect(page.getByText("Recibimos un reporte de pago y está en revisión")).toBeVisible();

  // Mismo número de referencia → rechazado
  await page
    .getByRole("form", { name: "Reportar pago" })
    .getByLabel("Método de pago")
    .selectOption("zelle");
  await page.getByLabel("Número de referencia").fill("00998877");
  await page.getByLabel(/Monto pagado/).fill("1");
  await page.getByRole("button", { name: /enviar reporte/ }).click();
  await expect(page.getByText("Ya recibimos un reporte con esa referencia")).toBeVisible();

  // En el panel la factura aparece "En revisión"
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/facturas");
  await expect(page.getByRole("row", { name: new RegExp(number) })).toContainText("En revisión");

  // En la bandeja: el reporte pendiente con comprobante abre por URL firmada (bucket privado)
  await page.goto("/dashboard/pagos");
  const report = page.getByRole("row", { name: new RegExp(number) });
  await expect(report).toContainText("00998877");
  await expect(report).toContainText("Bs 4.850,00");
  const href = await report.getByRole("link", { name: "Ver comprobante" }).getAttribute("href");
  const receipt = await page.request.get(href!);
  expect(receipt.status()).toBe(200);
  expect(receipt.headers()["content-type"]).toContain("image/png");
});
