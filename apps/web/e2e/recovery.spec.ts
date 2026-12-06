import { expect, test } from "@playwright/test";
import { firstLink, login, waitForMail } from "./helpers";

async function register(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
}

test("recuperar contraseña: correo con enlace, nueva contraseña y login", async ({
  page,
  context,
}) => {
  const email = `recupera-${Date.now()}@smartcollections.test`;
  await register(page, email, "Original123!");
  await context.clearCookies();

  await page.goto("/login");
  await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText("Si el correo tiene una cuenta")).toBeVisible();

  const mail = await waitForMail(email, "Restablece tu contraseña");
  await page.goto(firstLink(mail.text));
  await expect(page).toHaveURL(/\/reset-password\?token=/);

  await page.getByLabel("Nueva contraseña").fill("Nueva12345!");
  await page.getByLabel("Repite la contraseña").fill("Distinta999!");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page.getByText("Las contraseñas no coinciden")).toBeVisible();

  // React vacía el formulario tras una acción fallida: se rellenan ambos campos
  await page.getByLabel("Nueva contraseña").fill("Nueva12345!");
  await page.getByLabel("Repite la contraseña").fill("Nueva12345!");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL(/\/login\?reset=ok$/);
  await expect(page.getByText("Contraseña actualizada")).toBeVisible();

  // la anterior ya no sirve; la nueva sí
  await login(page, email, "Original123!", { expectSuccess: false });
  await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  // la cuenta no tiene organización: el login válido la lleva al onboarding
  await login(page, email, "Nueva12345!", { expectSuccess: false });
  await expect(page).toHaveURL(/\/onboarding$/);
});

test("el enlace de recuperación solo sirve una vez", async ({ page }) => {
  const email = `una-vez-${Date.now()}@smartcollections.test`;
  await register(page, email, "Original123!");
  await page.context().clearCookies();

  await page.goto("/forgot-password");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  const link = firstLink((await waitForMail(email, "Restablece tu contraseña")).text);

  await page.goto(link);
  await page.getByLabel("Nueva contraseña").fill("Nueva12345!");
  await page.getByLabel("Repite la contraseña").fill("Nueva12345!");
  await page.getByRole("button", { name: "Cambiar contraseña" }).click();
  await expect(page).toHaveURL(/\/login\?reset=ok$/);

  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Enlace no válido" })).toBeVisible();
});

test("pedir recuperación de un correo inexistente no revela nada", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Correo electrónico").fill("no-existe@smartcollections.test");
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText("Si el correo tiene una cuenta")).toBeVisible();
});

test("el registro envía un correo de verificación y el enlace lo confirma", async ({ page }) => {
  const email = `verifica-${Date.now()}@smartcollections.test`;
  await register(page, email, "Original123!");
  const mail = await waitForMail(email, "Confirma tu correo");
  const res = await page.goto(firstLink(mail.text));
  expect(res?.ok()).toBe(true);
  // el enlace redirige (callbackURL por defecto "/") y la sesión sigue vigente
  await page.goto("/dashboard");
  await expect(page).not.toHaveURL(/\/login/);
});
