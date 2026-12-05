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
