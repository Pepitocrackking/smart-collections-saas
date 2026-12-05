import { expect, type Page } from "@playwright/test";

export async function login(
  page: Page,
  email: string,
  password = "Demo1234!",
  { expectSuccess = true }: { expectSuccess?: boolean } = {},
) {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  if (expectSuccess) await expect(page).toHaveURL(/\/dashboard$/);
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/login$/);
}
