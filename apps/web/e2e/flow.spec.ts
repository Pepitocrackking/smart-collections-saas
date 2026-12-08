import { expect, test } from "./fixtures";
import { acceptConfirm } from "./helpers";

test("registro → organización → deudor → factura → pagada", async ({ page }) => {
  const email = `e2e-${Date.now()}@smartcollections.test`;

  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill("Prueba1234!");
  await page.getByRole("button", { name: "Crear cuenta" }).click();

  // Onboarding
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Nombre de la empresa").fill("Empresa E2E");
  await page.getByLabel("Correo Zelle").fill("pagos@e2e.test");
  await page.getByRole("button", { name: "Crear organización" }).click();

  // Panel vacío
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Aún no tienes facturas")).toBeVisible();

  // Deudor (con validación)
  await page.goto("/dashboard/deudores/nuevo");
  await page.getByLabel("Nombre o razón social").fill("Cliente Uno");
  await page.getByLabel("WhatsApp").fill("12");
  await page.getByRole("button", { name: "Guardar deudor" }).click();
  await expect(page.getByText("Teléfono inválido")).toBeVisible();
  await page.getByLabel("WhatsApp").fill("0412-5550123");
  await page.getByRole("button", { name: "Guardar deudor" }).click();
  await expect(page).toHaveURL(/\/dashboard\/deudores$/);
  await expect(page.getByRole("link", { name: "Cliente Uno" })).toBeVisible();
  await expect(page.getByText("+584125550123")).toBeVisible();

  // Factura
  await page.goto("/dashboard/facturas/nuevo");
  await page.getByLabel("Deudor").selectOption({ label: "Cliente Uno" });
  await page.getByLabel("Número de factura").fill("E2E-001");
  await page.getByLabel("Monto (USD)").fill("250.75");
  await page.getByLabel("Fecha de vencimiento").fill("2020-01-15");
  await page.getByRole("button", { name: "Guardar factura" }).click();
  await expect(page).toHaveURL(/\/dashboard\/facturas$/);

  // Fecha pasada → se muestra vencida aunque se guardó pendiente
  const row = page.getByRole("row", { name: /E2E-001/ });
  await expect(row).toContainText("$250.75");
  await expect(row).toContainText("Vencida");

  // Número duplicado
  await page.goto("/dashboard/facturas/nuevo");
  await page.getByLabel("Deudor").selectOption({ label: "Cliente Uno" });
  await page.getByLabel("Número de factura").fill("E2E-001");
  await page.getByLabel("Monto (USD)").fill("10");
  await page.getByLabel("Fecha de vencimiento").fill("2030-01-01");
  await page.getByRole("button", { name: "Guardar factura" }).click();
  await expect(page.getByText("Ya existe una factura con ese número.")).toBeVisible();

  // Resumen con cifras reales
  await page.goto("/dashboard");
  await expect(page.getByText("$250.75").first()).toBeVisible();

  // Marcar como pagada
  await page.goto("/dashboard/facturas");
  await page.getByRole("link", { name: "E2E-001" }).click();
  await page.getByRole("button", { name: "Marcar como pagada" }).click();
  await acceptConfirm(page);
  // esperar a que la acción termine (el botón desaparece al revalidar) antes de navegar
  await expect(page.getByRole("button", { name: "Marcar como pagada" })).toHaveCount(0);
  await page.goto("/dashboard/facturas?estado=paid");
  await expect(page.getByRole("row", { name: /E2E-001/ })).toContainText("Pagada");

  // Configuración
  await page.goto("/dashboard/configuracion");
  await page.getByLabel("Nombre de la empresa").fill("Empresa E2E SA");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Configuración guardada.")).toBeVisible();
  await expect(page.getByText("Empresa E2E SA").first()).toBeVisible();
});
