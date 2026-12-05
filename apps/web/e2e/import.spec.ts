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

  await page.getByLabel(/Archivo \(\.csv o \.xlsx/).setInputFiles({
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

test("importar: valida filas y reporta errores, duplicados y facturas existentes", async ({
  page,
}) => {
  const csv = [
    "Cliente;Teléfono;Nº Factura;Monto;Fecha de vencimiento",
    "Acme C.A.;0412-5550101;N-5001;1.250,50;31/12/2026", // válida
    "Beta S.A.;0414-5550102;N-5002;abc;2027-01-15", // monto inválido
    "Acme C.A.;0412-5550101;N-5001;10;31/12/2026", // duplicada de la fila 2
    "Gamma;0416-5550103;F-0001;50;2027-01-15", // ya existe en el seed del demo
    "Delta;12;N-5005;30;2027-02-30", // teléfono y fecha inválidos
  ].join("\n");

  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/importar");
  await page.getByLabel(/Archivo \(\.csv o \.xlsx/).setInputFiles({
    name: "facturas.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  });
  await page.getByRole("button", { name: "Validar datos" }).click();

  const result = page.getByTestId("validation-result");
  await expect(result.getByText("5 filas leídas")).toBeVisible();
  await expect(result.locator("dt", { hasText: "Listas para importar" })).toBeVisible();
  await expect(result.locator("dd").nth(0)).toHaveText("1");
  await expect(result.locator("dd").nth(1)).toHaveText("2");
  await expect(result.locator("dd").nth(2)).toHaveText("1");
  await expect(result.locator("dd").nth(3)).toHaveText("1");
  await expect(result.getByText("Monto (USD): Monto inválido")).toBeVisible();
  await expect(result.getByText("igual que la fila 2")).toBeVisible();
  await expect(result.getByText("Ya existe (se omite)")).toBeVisible();
  await expect(result.getByText("Teléfono / WhatsApp: Teléfono inválido")).toBeVisible();
  await expect(result.getByText("Fecha de vencimiento: Fecha inválida")).toBeVisible();

  // Cambiar el mapeo invalida el resultado anterior
  await page.getByLabel("Notas").selectOption("0");
  await expect(page.getByTestId("validation-result")).toHaveCount(0);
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

test("importar: crea deudores y facturas en una organización nueva y evita duplicados al repetir", async ({
  page,
}) => {
  const email = `e2e-import-${Date.now()}@smartcollections.test`;
  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill("Prueba1234!");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Nombre de la empresa").fill("Empresa Import E2E");
  await page.getByRole("button", { name: "Crear organización" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const csv = [
    "Cliente,RIF,Teléfono,Factura,Monto,Vence",
    "Acme C.A.,J-11111111-1,0412-5550101,I-6001,100,31/12/2030",
    'Acme C.A.,J-11111111-1,0412-5550101,I-6002,"1.234,50",2031-01-31',
    "Beta S.A.,,0414-5550102,I-6003,80,31/12/2030",
    "Mala,,12,I-6004,5,31/12/2030",
  ].join("\n");
  const upload = async () => {
    await page.goto("/dashboard/importar");
    await page.getByLabel(/Archivo \(\.csv o \.xlsx/).setInputFiles({
      name: "facturas.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv, "utf8"),
    });
    await page.getByRole("button", { name: "Validar datos" }).click();
  };

  await upload();
  await page.getByRole("button", { name: "Importar 3 facturas" }).click();
  const done = page.getByTestId("run-result");
  await expect(done.getByText("Importación completada")).toBeVisible();
  await expect(done.locator("dd").nth(0)).toHaveText("3"); // facturas
  await expect(done.locator("dd").nth(1)).toHaveText("2"); // deudores nuevos
  await expect(done.locator("dd").nth(3)).toHaveText("1"); // omitida (teléfono inválido)

  await done.getByRole("link", { name: "Ver facturas" }).click();
  await expect(page).toHaveURL(/\/dashboard\/facturas$/);
  for (const n of ["I-6001", "I-6002", "I-6003"]) {
    await expect(page.getByText(n, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("I-6004")).toHaveCount(0);

  // Repetir el mismo archivo: ya existen, no se crea nada nuevo
  await upload();
  await expect(page.getByTestId("validation-result").locator("dd").nth(0)).toHaveText("0");
  await expect(page.getByTestId("validation-result").locator("dd").nth(3)).toHaveText("3");
  await expect(page.getByRole("button", { name: /^Importar \d+ facturas/ })).toHaveCount(0);
  await expect(page.getByText("No hay filas válidas para importar")).toBeVisible();
});

test("importar: los archivos de ejemplo (Saint, Odoo y Excel) se leen y validan", async ({
  page,
}) => {
  await login(page, "demo@smartcollections.test");
  const cases = [
    { file: "saint-cuentas-por-cobrar.csv", rows: "11", valid: "7", errors: "3", dups: "1" },
    { file: "odoo-invoices.csv", rows: "8", valid: "5", errors: "2", dups: "1" },
    { file: "facturas-excel.xlsx", rows: "8", valid: "5", errors: "2", dups: "1" },
  ];
  for (const c of cases) {
    await page.goto("/dashboard/importar");
    await page.getByLabel(/Archivo \(\.csv o \.xlsx/).setInputFiles(`../../examples/${c.file}`);
    await expect(page.getByText(`Detectamos ${c.rows} filas`)).toBeVisible();
    await expect(page.getByText("Mapeo completo.")).toBeVisible();
    await page.getByRole("button", { name: "Validar datos" }).click();
    const result = page.getByTestId("validation-result");
    await expect(result.locator("dd").nth(0)).toHaveText(c.valid);
    await expect(result.locator("dd").nth(1)).toHaveText(c.errors);
    await expect(result.locator("dd").nth(2)).toHaveText(c.dups);
  }
});
