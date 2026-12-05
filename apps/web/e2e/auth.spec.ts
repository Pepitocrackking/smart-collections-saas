import { expect, test } from "@playwright/test";
import { login, logout } from "./helpers";

test("las rutas del panel exigen sesión", async ({ page }) => {
  await page.goto("/dashboard/facturas");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/login$/);
});

test("credenciales incorrectas muestran un error", async ({ page }) => {
  await login(page, "demo@smartcollections.test", "incorrecta123", { expectSuccess: false });
  await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

test("login, panel y logout con el usuario demo", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText("Distribuidora Andina").first()).toBeVisible();
  await logout(page);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("un usuario con sesión no ve /login", async ({ page }) => {
  await login(page, "demo@smartcollections.test");
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/login");
  await expect(page).toHaveURL(/\/dashboard$/);
});
