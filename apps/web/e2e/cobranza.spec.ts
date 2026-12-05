import { expect, test } from "@playwright/test";
import { login, logout } from "./helpers";

test("cobranza: lista las reglas escalonadas del seed en orden", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await page.getByRole("link", { name: "Cobranza" }).click();
  await expect(page.getByRole("heading", { name: "Cobranza automática" })).toBeVisible();
  const rules = page.getByTestId("rule");
  await expect(rules.first()).toContainText("Recordatorio preventivo");
  await expect(rules.first()).toContainText("3 días antes del vencimiento");
  await expect(rules.nth(1)).toContainText("El día del vencimiento");
  await expect(rules.nth(2)).toContainText("3 días después del vencimiento");
  await expect(rules.nth(3)).toContainText("Alerta al gerente");
  await expect(rules.nth(3)).toContainText("alerta al gerente");
});

test("cobranza: crear, validar, pausar, editar y eliminar una regla", async ({ page }) => {
  const offset = 100 + (Date.now() % 200);
  const name = `Regla E2E ${offset}`;
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/cobranza/nuevo");

  // Variables desconocidas → error claro y no se guarda
  await page.getByLabel("Nombre de la regla").fill(name);
  await page.getByLabel("Días respecto al vencimiento").fill(String(offset));
  await page.getByLabel("Canal").selectOption("email");
  await page
    .getByLabel("Mensaje", { exact: true })
    .fill("Hola {{cliente}}, paga tu factura {{factura}}.");
  await page.getByRole("button", { name: "Guardar regla" }).click();
  await expect(page.getByText("Variables desconocidas: {{cliente}}")).toBeVisible();

  // La vista previa se actualiza con datos de ejemplo
  await page
    .getByLabel("Mensaje", { exact: true })
    .fill("Hola {{deudor}}, tu factura {{factura}} por {{monto}} sigue abierta: {{link}}");
  await expect(page.getByTestId("template-preview")).toContainText(
    "Hola Abastos El Sol C.A., tu factura F-0001 por $1,250.00 sigue abierta: https://tuapp.example/pay/…",
  );
  await page.getByRole("button", { name: "Guardar regla" }).click();
  await expect(page).toHaveURL(/\/dashboard\/cobranza$/);
  const rule = page.getByTestId("rule").filter({ hasText: name });
  await expect(rule).toContainText(`${offset} días después del vencimiento`);
  await expect(rule).toContainText("Correo");
  await expect(rule).toContainText("Activa");

  // Duplicado (mismo día y canal)
  await page.goto("/dashboard/cobranza/nuevo");
  await page.getByLabel("Nombre de la regla").fill("Otra");
  await page.getByLabel("Días respecto al vencimiento").fill(String(offset));
  await page.getByLabel("Canal").selectOption("email");
  await page.getByLabel("Mensaje", { exact: true }).fill("Mensaje de prueba duplicado {{factura}}");
  await page.getByRole("button", { name: "Guardar regla" }).click();
  await expect(page.getByText("Ya existe una regla para ese día y canal.")).toBeVisible();

  // Pausar y reactivar
  await page.goto("/dashboard/cobranza");
  await rule.getByRole("button", { name: "Pausar" }).click();
  await expect(rule).toContainText("Pausada");
  await rule.getByRole("button", { name: "Activar" }).click();
  await expect(rule).toContainText("Activa");

  // Editar
  await rule.getByRole("link", { name }).click();
  await page.getByLabel("Nombre de la regla").fill(`${name} editada`);
  await page.getByRole("button", { name: "Guardar regla" }).click();
  await expect(page.getByText("Regla actualizada.")).toBeVisible();

  // Eliminar
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Eliminar regla" }).click();
  await expect(page).toHaveURL(/\/dashboard\/cobranza$/);
  await expect(page.getByText(`${name} editada`)).toHaveCount(0);
});

test("cobranza: el rol de solo lectura ve las reglas pero no puede cambiarlas", async ({
  page,
}) => {
  await login(page, "viewer@smartcollections.test");
  await page.goto("/dashboard/cobranza");
  await expect(page.getByTestId("rule")).toHaveCount(4);
  await expect(page.getByRole("link", { name: "Nueva regla" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pausar" })).toHaveCount(0);
  const res = await page.goto("/dashboard/cobranza/nuevo");
  expect(res?.status()).toBe(404);
  await page.goto("/dashboard/cobranza");
  await logout(page);
});

test("cobranza: otra organización no ve las reglas ajenas", async ({ page }) => {
  await login(page, "otro@smartcollections.test");
  await page.goto("/dashboard/cobranza");
  await expect(page.getByText("Aún no tienes reglas")).toBeVisible();
});

/** Día de hoy en Caracas + `days` (la API usa esa zona para decidir qué regla toca). */
function caracasDate(days: number) {
  const now = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Caracas" }).format(now);
}

test("cobranza: «Ejecutar ahora» envía el recordatorio una sola vez y queda en el historial", async ({
  page,
}) => {
  const number = `COB-${Date.now()}`;
  await login(page, "demo@smartcollections.test");

  // Factura que vence en 3 días → le toca la regla «3 días antes» (WhatsApp)
  await page.goto("/dashboard/facturas/nuevo");
  await page.getByLabel("Deudor").selectOption({ label: "Abastos El Sol C.A." });
  await page.getByLabel("Número de factura").fill(number);
  await page.getByLabel("Monto (USD)").fill("321.50");
  await page.getByLabel("Fecha de vencimiento").fill(caracasDate(3));
  await page.getByRole("button", { name: "Guardar factura" }).click();
  await expect(page).toHaveURL(/\/dashboard\/facturas$/);

  await page.goto("/dashboard/cobranza");
  await page.getByRole("button", { name: "Ejecutar ahora" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Listo:/ })).toContainText(
    "mensajes nuevos",
  );

  const row = page.getByRole("row", { name: new RegExp(number) });
  await expect(row).toContainText("+584125550001");
  await expect(row).toContainText("WhatsApp");
  await expect(row).toContainText("Simulado");

  // Segunda ejecución: no duplica
  await page.getByRole("button", { name: "Ejecutar ahora" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Listo:/ })).toContainText(
    "hoy no hay recordatorios pendientes",
  );
  await expect(page.getByRole("row", { name: new RegExp(number) })).toHaveCount(1);

  // También aparece en el historial de la factura, con el texto ya personalizado
  await page.getByRole("link", { name: number }).click();
  await expect(page.getByLabel("Historial de la factura")).toContainText(
    "Recordatorio enviado por WhatsApp (simulado)",
  );
});

test("cobranza: el viewer no puede ejecutar el motor", async ({ page }) => {
  await login(page, "viewer@smartcollections.test");
  await page.goto("/dashboard/cobranza");
  await expect(page.getByRole("button", { name: "Ejecutar ahora" })).toHaveCount(0);
});

test("configuración: contacto del gerente y secreto del webhook (solo owner/admin)", async ({
  page,
}) => {
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard/configuracion");
  await page.getByLabel("Correo del gerente").fill("gerente@andina.example");
  await page.getByLabel("WhatsApp del gerente").fill("0412-5550999");
  await page.getByLabel(/URL de webhook/).fill("https://n8n.example/webhook/cobranza");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByText("Configuración guardada.")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Correo del gerente")).toHaveValue("gerente@andina.example");
  await expect(page.getByLabel("WhatsApp del gerente")).toHaveValue("+584125550999");
  const secret = await page.getByTestId("webhook-secret").innerText();
  expect(secret).toMatch(/^[0-9a-f]{64}$/);

  // Regenerar cambia el secreto
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Regenerar" }).click();
  await expect(page.getByTestId("webhook-secret")).not.toHaveText(secret);

  // El viewer no lo ve (ni siquiera con la URL configurada)
  await logout(page);
  await login(page, "viewer@smartcollections.test");
  await page.goto("/dashboard/configuracion");
  await expect(page.getByTestId("webhook-secret")).toHaveCount(0);
});
