import { expect, test } from "./fixtures";
import { countMails, login } from "./helpers";

test("tras 8 intentos fallidos el correo queda bloqueado, incluso con la contraseña correcta", async ({
  page,
}) => {
  const email = `bloqueo-${Date.now()}@smartcollections.test`;
  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill("Correcta123!");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.context().clearCookies();

  for (let i = 0; i < 8; i++) {
    await login(page, email, "Incorrecta123!", { expectSuccess: false });
    await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  }
  // el 9.º intento ya no llega a comprobar la contraseña: ni la correcta entra
  await login(page, email, "Correcta123!", { expectSuccess: false });
  await expect(
    page.getByText(/Demasiados intentos\. Vuelve a probar en \d+ minutos?\./),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);

  // otro correo desde la misma IP sigue pudiendo entrar
  await login(page, "demo@smartcollections.test");
});

test("un login correcto reinicia el contador de fallos del correo", async ({ page }) => {
  const email = `reinicia-${Date.now()}@smartcollections.test`;
  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill("Correcta123!");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.context().clearCookies();

  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 6; i++) {
      await login(page, email, "Incorrecta123!", { expectSuccess: false });
      await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
    }
    await login(page, email, "Correcta123!", { expectSuccess: false });
    await expect(page).toHaveURL(/\/onboarding$/);
    await page.context().clearCookies();
  }
});

test("«olvidé mi contraseña»: a partir de la 4.ª petición no se envía más correo, sin delatarlo", async ({
  page,
}) => {
  const email = `inunda-${Date.now()}@smartcollections.test`;
  await page.goto("/register");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill("Correcta123!");
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await page.context().clearCookies();

  for (let i = 0; i < 5; i++) {
    await page.goto("/forgot-password");
    await page.getByLabel("Correo electrónico").fill(email);
    await page.getByRole("button", { name: "Enviar enlace" }).click();
    // misma respuesta las 5 veces
    await expect(page.getByText("Si el correo tiene una cuenta")).toBeVisible();
  }
  await expect.poll(() => countMails(email, "Restablece tu contraseña")).toBe(3);
  await new Promise((r) => setTimeout(r, 1000));
  expect(await countMails(email, "Restablece tu contraseña")).toBe(3);
});

test("sin proxy de confianza no hay límite por IP: 32 intentos fallidos de un atacante no dejan fuera a los demás", async ({
  page,
}) => {
  test.setTimeout(90_000); // 33 inicios de sesión seguidos
  // Sin WEB_TRUST_PROXY todas las peticiones «vienen de la misma IP»: un cubo compartido por IP
  // dejaría que el límite de 30 intentos bloqueara el login de todos (DoS). Solo cuentan los límites
  // por correo, que son por cuenta.
  for (let i = 0; i < 32; i++) {
    await login(page, `atacante-${i}-${Date.now()}@smartcollections.test`, "Incorrecta123!", {
      expectSuccess: false,
    });
    await expect(page.getByText("Correo o contraseña incorrectos.")).toBeVisible();
  }
  await login(page, "demo@smartcollections.test");
});
