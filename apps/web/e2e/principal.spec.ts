import { expect, test } from "@playwright/test";
import { login } from "./helpers";

const caracasDate = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas" }).format(
    new Date(Date.now() + days * 86_400_000),
  );

/**
 * Flujo principal del producto de punta a punta, con una organización recién creada:
 * registro → regla de cobranza → importar facturas → simular y ejecutar la cobranza →
 * el cliente paga desde el portal (sin cuenta) → el dueño concilia → el dashboard lo refleja.
 */
test("flujo principal: importar → recordar → pagar → conciliar", async ({ page }) => {
  const email = `e2e-principal-${Date.now()}@smartcollections.test`;
  const password = "Prueba1234!";
  const ref = `FLUJO-${Date.now()}`;

  // 1) Cuenta y organización
  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Nombre de la empresa").fill("Flujo Principal C.A.");
  await page.getByLabel("Correo Zelle").fill("cobros@flujo.test");
  await page.getByRole("button", { name: "Crear organización" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // 2) Regla: aviso el día del vencimiento por WhatsApp
  await page.goto("/dashboard/cobranza/nuevo");
  await page.getByLabel("Nombre de la regla").fill("Aviso de vencimiento");
  await page.getByLabel("Días respecto al vencimiento").fill("0");
  await page.getByLabel("Canal").selectOption("whatsapp");
  await page
    .getByLabel("Mensaje", { exact: true })
    .fill("Hola {{deudor}}, hoy vence tu factura {{factura}} por {{monto}}. Paga aquí: {{link}}");
  await page.getByRole("button", { name: "Guardar regla" }).click();
  await expect(page).toHaveURL(/\/dashboard\/cobranza$/);

  // 3) Importar: una factura que vence hoy y otra dentro de 30 días
  const csv = [
    "Cliente,RIF,Teléfono,Factura,Monto,Vence",
    `Cliente Flujo,J-55555555-5,0412-5550777,${ref}-A,300,${caracasDate(0)}`,
    `Otro Cliente,,0414-5550778,${ref}-B,150,${caracasDate(30)}`,
  ].join("\n");
  await page.goto("/dashboard/importar");
  await page.getByLabel(/Archivo \(\.csv o \.xlsx/).setInputFiles({
    name: "facturas.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv, "utf8"),
  });
  await page.getByRole("button", { name: "Validar datos" }).click();
  await page.getByRole("button", { name: "Importar 2 facturas" }).click();
  await expect(page.getByTestId("run-result").getByText("Importación completada")).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByTestId("kpi-total")).toContainText("$450.00");
  await expect(page.getByTestId("kpi-recuperacion")).toContainText("0 %");

  // 4) Simular (no envía) y luego ejecutar de verdad (una sola vez)
  await page.goto("/dashboard/cobranza");
  await expect(page.getByText("Aún no se ha enviado ningún recordatorio")).toBeVisible();
  await page.getByRole("button", { name: "Simular ejecución diaria" }).click();
  const simulated = page.getByTestId("simulated-message");
  await expect(simulated).toHaveCount(1);
  await expect(simulated).toContainText("Hola Cliente Flujo, hoy vence tu factura");
  await page.reload();
  await expect(page.getByText("Aún no se ha enviado ningún recordatorio")).toBeVisible();

  await page.getByRole("button", { name: "Ejecutar ahora" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Listo:/ })).toContainText(
    "1 mensajes nuevos",
  );
  const sent = page.getByRole("row", { name: new RegExp(`${ref}-A`) });
  await expect(sent).toContainText("+584125550777");
  await expect(sent).toContainText("Simulado");

  // 5) El cliente abre el enlace del recordatorio y reporta el pago (sin cuenta)
  await page.goto("/dashboard/facturas");
  await page.getByRole("link", { name: `${ref}-A` }).click();
  const portal = new URL((await page.locator("p.break-all").first().innerText()).trim()).pathname;
  await page.context().clearCookies();

  await page.goto(portal);
  await expect(page.getByRole("heading", { name: `Factura ${ref}-A` })).toBeVisible();
  await expect(page.getByTestId("balance-usd")).toHaveText("$300.00");
  const form = page.getByRole("form", { name: "Reportar pago" });
  await form.getByLabel("Método de pago").selectOption("zelle");
  await form.getByLabel("Dólares (USD)").check();
  await form.getByLabel(/Monto pagado/).fill("300");
  await form.getByLabel("Número de referencia").fill(`${ref}-ZELLE`);
  await form.getByRole("button", { name: /enviar reporte/ }).click();
  await expect(page.getByText("Recibimos tu reporte de pago")).toBeVisible();

  // 6) El dueño concilia: la factura queda pagada y el dashboard lo refleja
  await login(page, email, password);
  await page.goto("/dashboard/pagos");
  const report = page.getByRole("row", { name: new RegExp(`${ref}-ZELLE`) });
  await expect(report).toContainText("$300.00");
  await report.getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByRole("row", { name: new RegExp(`${ref}-ZELLE`) })).toHaveCount(0);

  await page.goto("/dashboard/facturas?estado=paid");
  await expect(page.getByRole("row", { name: new RegExp(`${ref}-A`) })).toContainText("Pagada");

  await page.goto("/dashboard");
  await expect(page.getByTestId("kpi-total")).toContainText("$150.00");
  await expect(page.getByTestId("kpi-total")).toContainText("1 facturas abiertas");
  await expect(page.getByTestId("kpi-recuperacion")).toContainText("$300.00 cobrados");

  // y el portal ya no pide pagar
  await page.context().clearCookies();
  await page.goto(portal);
  await expect(page.getByText("Esta factura está pagada. ¡Gracias!")).toBeVisible();
  await expect(page.getByRole("form", { name: "Reportar pago" })).toHaveCount(0);
});
