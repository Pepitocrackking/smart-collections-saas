import { expect, test } from "@playwright/test";
import { login, logout } from "./helpers";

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

const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test("pagos: aprobar abonos parciales y rechazar con motivo actualiza la factura", async ({
  page,
}) => {
  const ts = Date.now();
  const number = `CONC-${ts}`;

  // Factura de $100 y su enlace público
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/facturas/nuevo");
  await page.getByLabel("Deudor").selectOption({ label: "Abastos El Sol C.A." });
  await page.getByLabel("Número de factura").fill(number);
  await page.getByLabel("Monto (USD)").fill("100");
  await page.getByLabel("Fecha de vencimiento").fill("2030-01-15");
  await page.getByRole("button", { name: "Guardar factura" }).click();
  await expect(page).toHaveURL(/\/dashboard\/facturas$/);
  await page.getByRole("link", { name: number }).click();
  const path = new URL((await page.locator("p.break-all").first().innerText()).trim()).pathname;
  await page.context().clearCookies();

  // El cliente reporta tres pagos: 40 (con comprobante), 30 y 60
  const report = async (ref: string, amount: string, file = false) => {
    await page.goto(path);
    const form = page.getByRole("form", { name: "Reportar pago" });
    await form.getByLabel("Método de pago").selectOption("zelle");
    await form.getByLabel("Dólares (USD)").check();
    await form.getByLabel(/Monto pagado/).fill(amount);
    await form.getByLabel("Número de referencia").fill(ref);
    if (file) {
      await form
        .getByLabel(/Comprobante/)
        .setInputFiles({ name: "p.png", mimeType: "image/png", buffer: PNG_1PX });
    }
    await form.getByRole("button", { name: /enviar reporte/ }).click();
    await expect(page.getByText("Recibimos tu reporte de pago")).toBeVisible();
  };
  await report(`A-${ts}`, "40", true);
  await report(`B-${ts}`, "30");
  await report(`C-${ts}`, "60");

  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/pagos");

  // Rechazar sin motivo no se permite
  const rowB = page.getByRole("row", { name: new RegExp(`B-${ts}`) });
  await rowB.getByRole("button", { name: "Rechazar" }).click();
  await expect(rowB.getByText("Indica el motivo del rechazo.")).toBeVisible();
  await rowB.getByLabel(/^Nota del reporte/).fill("No llegó al banco");
  await rowB.getByRole("button", { name: "Rechazar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(`B-${ts}`) })).toHaveCount(0);

  // Aprobar A (40): la factura sigue en revisión porque C está pendiente
  const rowA = page.getByRole("row", { name: new RegExp(`A-${ts}`) });
  await rowA.getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(`A-${ts}`) })).toHaveCount(0);
  await page.goto("/dashboard/facturas");
  await expect(page.getByRole("row", { name: new RegExp(number) })).toContainText("En revisión");

  // Aprobar C (60): cubre el saldo → pagada
  await page.goto("/dashboard/pagos");
  const rowC = page.getByRole("row", { name: new RegExp(`C-${ts}`) });
  await expect(rowC).toContainText("Saldo $60.00");
  await rowC.getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(`C-${ts}`) })).toHaveCount(0);
  await page.goto("/dashboard/facturas");
  await expect(page.getByRole("row", { name: new RegExp(number) })).toContainText("Pagada");

  // Historial de la factura (auditoría)
  await page.goto("/dashboard/facturas");
  await page.getByRole("link", { name: number }).click();
  const history = page.getByLabel("Historial de la factura");
  await expect(history).toContainText("demo@smartcollections.test creó la factura");
  await expect(history).toContainText("El cliente reportó un pago de $40.00");
  await expect(history).toContainText("Zelle · ref. A-" + ts + " · con comprobante");
  await expect(history).toContainText(`aprobó el pago ref. A-${ts}`);
  await expect(history).toContainText(`rechazó el pago ref. B-${ts}`);
  await expect(history).toContainText("Motivo: No llegó al banco");
  await expect(history).toContainText("Estado: En revisión → Pagada");
  // lo más reciente arriba
  await expect(history.locator("li").first()).toContainText("Estado: En revisión → Pagada");

  // Historial en la bandeja
  await page.goto("/dashboard/pagos?estado=approved");
  await expect(page.getByRole("row", { name: new RegExp(`A-${ts}`) })).toContainText("Aprobado");
  await page.goto("/dashboard/pagos?estado=rejected");
  await expect(page.getByRole("row", { name: new RegExp(`B-${ts}`) })).toContainText(
    "No llegó al banco",
  );

  // El viewer no ve los controles de revisión
  await logout(page);
  await login(page, "viewer@smartcollections.test");
  await page.goto("/dashboard/pagos?estado=todos");
  await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
});
