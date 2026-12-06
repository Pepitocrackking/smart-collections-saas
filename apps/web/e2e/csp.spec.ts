import { expect, test } from "./fixtures";

const nonceOf = (csp: string) => /'nonce-([^']+)'/.exec(csp)?.[1];

test("cada respuesta lleva una CSP con un nonce distinto y los scripts de Next lo usan", async ({
  request,
}) => {
  const a = await request.get("/login");
  const b = await request.get("/login");
  const cspA = a.headers()["content-security-policy"] ?? "";
  const cspB = b.headers()["content-security-policy"] ?? "";

  expect(cspA).toContain("script-src 'self' 'nonce-");
  expect(cspA).toContain("'strict-dynamic'");
  expect(cspA.split(";").find((d) => d.includes("script-src"))).not.toContain("unsafe-inline");
  expect(cspA).toContain("frame-ancestors 'self'");
  expect(cspA).toContain("object-src 'none'");
  // el e2e corre por http: no se fuerza https (en producción con https sí)
  expect(cspA).not.toContain("upgrade-insecure-requests");
  expect(cspA).toContain("base-uri 'self'");
  expect(nonceOf(cspA)).toBeTruthy();
  expect(nonceOf(cspA)).not.toBe(nonceOf(cspB));

  // todos los <script> de la página (los de Next) llevan el nonce de ESA respuesta
  const html = await a.text();
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  expect(scripts.length).toBeGreaterThan(0);
  for (const tag of scripts) expect(tag).toContain(`nonce="${nonceOf(cspA)}"`);
});

test("la CSP también cubre el panel y el portal público", async ({ request }) => {
  const login = await request.get("/login");
  expect(login.headers()["content-security-policy"]).toBeTruthy();
  const pay = await request.get(`/pay/${"0".repeat(64)}`);
  expect(pay.headers()["content-security-policy"]).toBeTruthy();
  // lo que ya había sigue ahí
  expect(pay.headers()["referrer-policy"]).toBe("no-referrer");
});

test.describe("HTML inyectado (XSS) no ejecuta código", () => {
  test.use({ allowCspViolations: true });

  // Con 'strict-dynamic' un script YA confiable puede crear otros con createElement (así cargan los
  // chunks de Next); el vector de un XSS real es HTML que el navegador parsea: innerHTML y document.write.
  test("ni un manejador onerror, ni un <script> escrito con document.write, ni javascript:", async ({
    page,
    cspViolations,
  }) => {
    await page.goto("/login");
    const flag = (name: string) =>
      page.evaluate((n) => (window as unknown as Record<string, unknown>)[n], name);

    await page.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        `<img src="x" onerror="window.__pwned_handler = true">` +
          `<a id="evil" href="javascript:window.__pwned_url = true">x</a>`,
      );
      (document.getElementById("evil") as HTMLAnchorElement).click();
    });
    await page.waitForTimeout(500);
    expect(await flag("__pwned_handler")).toBeUndefined();
    expect(await flag("__pwned_url")).toBeUndefined();

    await page.evaluate(() => {
      document.write("<script>window.__pwned_write = true</script>");
      document.close();
    });
    await page.waitForTimeout(500);
    expect(await flag("__pwned_write")).toBeUndefined();

    expect(cspViolations.some((v) => v.includes("script-src"))).toBe(true);
  });
});

test("la página sigue siendo interactiva con la CSP puesta (hidratación)", async ({ page }) => {
  await page.goto("/forgot-password");
  // el botón muestra «Enviando…» solo si React hidrató y useFormStatus funciona
  await page.getByLabel("Correo electrónico").fill("csp@smartcollections.test");
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await expect(page.getByText("Si el correo tiene una cuenta")).toBeVisible();
});
