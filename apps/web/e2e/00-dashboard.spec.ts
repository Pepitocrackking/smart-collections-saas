import { expect, test } from "@playwright/test";
import { login } from "./helpers";

// Valores del seed (org A) con la BD recién sembrada; ver supabase/tests/database/dashboard.test.sql.
test("dashboard: KPIs con datos reales de la organización", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await expect(page.getByTestId("kpi-total")).toContainText("$5,970.50");
  await expect(page.getByTestId("kpi-total")).toContainText("7 facturas abiertas");
  await expect(page.getByTestId("kpi-vencida")).toContainText("$4,410.50");
  await expect(page.getByTestId("kpi-mas30")).toContainText("$2,860.00");
  await expect(page.getByTestId("kpi-revision")).toContainText("1");
  await expect(page.getByTestId("kpi-recuperacion")).toContainText("0 %");
});

test("dashboard: gráfica de antigüedad (tabla accesible) suma el total por cobrar", async ({
  page,
}) => {
  await login(page, "demo@smartcollections.test");
  const aging = page.getByTestId("chart-aging");
  await expect(aging.getByRole("heading", { name: "Antigüedad de saldos" })).toBeVisible();
  await expect(aging.locator("svg").first()).toBeVisible();
  await aging.getByText("Ver tabla").click();
  await expect(aging.getByRole("row", { name: /Al día/ })).toContainText("$1,560.00");
  await expect(aging.getByRole("row", { name: /^1-30 días/ })).toContainText("$1,550.50");
  await expect(aging.getByRole("row", { name: /31-60 días/ })).toContainText("$2,100.00");
  await expect(aging.getByRole("row", { name: /61-90 días/ })).toContainText("$760.00");
  await expect(aging.getByRole("row", { name: /\+90 días/ })).toContainText("$0.00");
});

test("dashboard: proyección semanal y aviso de lo ya vencido", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  const projection = page.getByTestId("chart-projection");
  await expect(projection.getByRole("heading", { name: "Proyección de cobros" })).toBeVisible();
  await projection.getByText("Ver tabla").click();
  // 8 semanas: la 1ª trae F-0001 (vence en 3 días) y la 2ª F-0004 (vence en 12)
  await expect(projection.locator("tbody tr")).toHaveCount(8);
  await expect(projection.locator("tbody tr").nth(0)).toContainText("$1,250.00");
  await expect(projection.locator("tbody tr").nth(1)).toContainText("$310.00");
  await expect(page.getByTestId("projection-overdue")).toContainText("$4,410.50");
});

test("dashboard: recuperación mensual muestra 6 meses", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  const recovery = page.getByTestId("chart-recovery");
  await recovery.getByText("Ver tabla").click();
  await expect(recovery.locator("tbody tr")).toHaveCount(6);
});

test("dashboard: el filtro de fechas acota totales y antigüedad, no la proyección", async ({
  page,
}) => {
  await login(page, "demo@smartcollections.test");
  await page.getByRole("link", { name: "Últimos 30 días" }).click();
  await expect(page).toHaveURL(/rango=30d/);
  // solo F-0002 (480) + F-0003 (920.50) + F-0006 (150) vencen en los últimos 30 días
  await expect(page.getByTestId("kpi-total")).toContainText("$1,550.50");
  await expect(page.getByTestId("kpi-total")).toContainText("3 facturas abiertas");
  await expect(page.getByTestId("range-note")).toBeVisible();
  const projection = page.getByTestId("chart-projection");
  await projection.getByText("Ver tabla").click();
  await expect(projection.locator("tbody tr").nth(0)).toContainText("$1,250.00");

  // rango personalizado
  const future = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  await page.goto(`/dashboard?desde=${future}`);
  await expect(page.getByTestId("kpi-total")).toContainText("$0.00");
  await page.getByRole("link", { name: "Todo" }).click();
  await expect(page.getByTestId("kpi-total")).toContainText("$5,970.50");
});

test("dashboard: parámetros inválidos no rompen la página", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await page.goto("/dashboard?desde=2026-02-31&hasta=%27%3Bdrop&rango=zzz");
  await expect(page.getByTestId("kpi-total")).toContainText("$5,970.50");
});

test("dashboard: otra organización solo ve sus cifras", async ({ page }) => {
  await login(page, "otro@smartcollections.test");
  await expect(page.getByTestId("kpi-total")).toContainText("$300.00");
  await expect(page.getByTestId("kpi-total")).toContainText("1 facturas abiertas");
  await expect(page.getByTestId("kpi-vencida")).toContainText("$0.00");
});
