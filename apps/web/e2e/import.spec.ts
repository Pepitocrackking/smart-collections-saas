import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const CSV = [
  "Cliente;RIF;Teléfono;Nº Factura;Monto;Fecha de vencimiento;Observaciones",
  "Acme C.A.;J-12345678-9;0412-5550101;F-1001;150.50;2026-12-31;",
  "Beta S.A.;J-98765432-1;0414-5550102;F-1002;80;2027-01-15;Cliente VIP",
].join("\n");

test("importar: sube CSV, autodetecta el mapeo y permite corregirlo", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await page.getByRole("link", { name: "Importar" }).click();
  await expect(page.getByRole("heading", { name: "Importar facturas" })).toBeVisible();

  await page
    .getByLabel(/Archivo \(\.csv o \.xlsx/)
    .setInputFiles({
      name: "facturas.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(CSV, "utf8"),
    });

  await expect(page.getByText("Detectamos 2 filas")).toBeVisible();
  await expect(page.getByText("Acme C.A.")).toBeVisible();
  await expect(page.getByLabel(/Nombre del deudor/)).toHaveValue("0");
  await expect(page.getByLabel(/Nº de factura/)).toHaveValue("3");
  await expect(page.getByLabel(/Monto \(USD\)/)).toHaveValue("4");
  await expect(page.getByLabel("Notas")).toHaveValue("6");
  await expect(page.getByText("Mapeo completo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Validar datos" })).toBeEnabled();

  // Quitar un campo obligatorio deshabilita el avance y explica qué falta
  await page.getByLabel(/Monto \(USD\)/).selectOption("");
  await expect(page.getByText("Falta asignar: Monto (USD).")).toBeVisible();
  await expect(page.getByRole("button", { name: "Validar datos" })).toBeDisabled();

  // Dos campos en la misma columna se detecta
  await page.getByLabel(/Monto \(USD\)/).selectOption("0");
  await expect(page.getByText("Una misma columna está asignada")).toBeVisible();
});

test("importar: rechaza formatos no soportados y archivos vacíos", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/importar");
  const input = page.getByLabel(/Archivo \(\.csv o \.xlsx/);

  await input.setInputFiles({
    name: "datos.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("x"),
  });
  await expect(page.getByText("Formato no soportado")).toBeVisible();

  await input.setInputFiles({
    name: "vacio.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("\n\n"),
  });
  await expect(page.getByText("El archivo está vacío.")).toBeVisible();
});

test("importar: el rol de solo lectura no ve la página", async ({ page }) => {
  await login(page, "viewer@smartcollections.test");
  const res = await page.goto("/dashboard/importar");
  expect(res?.status()).toBe(404);
});
