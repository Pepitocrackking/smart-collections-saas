import { expect, test, type Page } from "@playwright/test";
import { login, logout, totp } from "./helpers";

const PASSWORD = "Prueba1234!";

async function newOwner(page: Page, label: string) {
  const email = `e2e-2fa-${label}-${Date.now()}@smartcollections.test`;
  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.getByLabel("Nombre de la empresa").fill("Dos Pasos C.A.");
  await page.getByLabel("Correo Zelle").fill("cobros@dospasos.test");
  await page.getByRole("button", { name: "Crear organización" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  return email;
}

/** Activa el 2FA desde /dashboard/seguridad; devuelve la clave TOTP y los códigos de respaldo. */
async function enableTwoFactor(page: Page) {
  await page.goto("/dashboard/seguridad");
  await expect(page.getByText("te recomendamos activarla")).toBeVisible();
  await page.getByLabel("Tu contraseña actual").fill(PASSWORD);
  await page.getByRole("button", { name: "Activar verificación en dos pasos" }).click();

  const secret = (await page.getByTestId("totp-secret").innerText()).trim();
  await expect(page.getByAltText("Código QR para tu app de autenticación")).toBeVisible();
  const backupCodes = (await page.getByTestId("backup-codes").locator("li").allInnerTexts()).map(
    (c) => c.trim(),
  );
  expect(backupCodes.length).toBeGreaterThanOrEqual(8);

  // un código malo no activa nada
  await page.getByLabel("Código de la app").fill("000000");
  await page.getByRole("button", { name: "Activar", exact: true }).click();
  await expect(page.getByText("Código incorrecto.")).toBeVisible();

  await page.getByLabel("Código de la app").fill(totp(secret));
  await page.getByRole("button", { name: "Activar", exact: true }).click();
  await expect(page.getByText("Verificación en dos pasos activada.")).toBeVisible();
  // los códigos de respaldo siguen a la vista hasta que el usuario confirma que los guardó
  await expect(page.getByTestId("backup-codes")).toBeVisible();
  await page.getByRole("button", { name: "Ya los guardé" }).click();
  return { secret, backupCodes };
}

test("activar 2FA, entrar con el código de la app y desactivarlo", async ({ page }) => {
  const email = await newOwner(page, "totp");
  const { secret } = await enableTwoFactor(page);

  await logout(page);

  // contraseña correcta → falta el código; todavía no hay sesión
  await login(page, email, PASSWORD, { expectSuccess: false });
  await expect(page).toHaveURL(/\/login\/2fa$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);

  await login(page, email, PASSWORD, { expectSuccess: false });
  await page.getByLabel("Código de verificación").fill("000000");
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByText("Código incorrecto.")).toBeVisible();
  await expect(page).toHaveURL(/\/login\/2fa$/);

  await page.getByLabel("Código de verificación").fill(totp(secret));
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // desactivar pide la contraseña
  await page.goto("/dashboard/seguridad");
  await expect(page.getByText("está activada")).toBeVisible();
  await page.getByRole("button", { name: "Desactivar verificación en dos pasos" }).click();
  await page.locator("#disable-password").fill("Equivocada123!");
  await page.getByRole("button", { name: "Confirmar y desactivar" }).click();
  await expect(page.getByText("Contraseña incorrecta.")).toBeVisible();
  await page.locator("#disable-password").fill(PASSWORD);
  await page.getByRole("button", { name: "Confirmar y desactivar" }).click();
  await expect(page.getByText("Verificación en dos pasos desactivada.")).toBeVisible();

  // sin 2FA, el login vuelve a ser directo
  await logout(page);
  await login(page, email, PASSWORD);
});

test("un código de respaldo entra una sola vez", async ({ page }) => {
  const email = await newOwner(page, "backup");
  const { backupCodes } = await enableTwoFactor(page);
  const [first, second] = backupCodes as [string, string];

  await logout(page);
  await login(page, email, PASSWORD, { expectSuccess: false });
  await page.getByRole("button", { name: "Usar un código de respaldo" }).click();
  await page.getByLabel("Código de respaldo").fill(first);
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // el mismo código ya no sirve; otro sí
  await logout(page);
  await login(page, email, PASSWORD, { expectSuccess: false });
  await page.getByRole("button", { name: "Usar un código de respaldo" }).click();
  await page.getByLabel("Código de respaldo").fill(first);
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByText("Código incorrecto.")).toBeVisible();
  await page.getByLabel("Código de respaldo").fill(second);
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("un usuario sin 2FA no se ve afectado y /login/2fa sin desafío no da sesión", async ({
  page,
}) => {
  await login(page, "demo@smartcollections.test");
  await logout(page);
  await page.goto("/login/2fa");
  await page.getByLabel("Código de verificación").fill("123456");
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL(/\/login\/2fa$/);
  await expect(page.getByText(/venció|incorrecto/)).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
