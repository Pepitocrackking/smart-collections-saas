import { expect, test as base } from "@playwright/test";

export * from "@playwright/test";

/**
 * `test` de todos los specs: además de lo normal, vigila la CSP. Cualquier violación de la política
 * (script en línea sin nonce, recurso de otro origen…) que el navegador reporte durante una prueba la
 * hace fallar; así un cambio que rompa la CSP se ve en cada flujo, no solo en un test aparte.
 */
export const test = base.extend<{
  /** Pon `true` solo en el test que provoca una violación a propósito. */
  allowCspViolations: boolean;
  cspViolations: string[];
}>({
  allowCspViolations: [false, { option: true }],
  cspViolations: [
    async ({ page, allowCspViolations }, use) => {
      const violations: string[] = [];
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (e) => {
          console.error(
            `CSP-VIOLATION ${e.disposition} ${e.violatedDirective} ${e.blockedURI || "inline"} @${e.sourceFile}:${e.lineNumber} «${(e.sample ?? "").slice(0, 80)}»`,
          );
        });
      });
      page.on("console", (m) => {
        if (m.text().startsWith("CSP-VIOLATION")) violations.push(m.text());
      });
      await use(violations);
      if (!allowCspViolations) expect(violations, "violaciones de CSP").toEqual([]);
    },
    { auto: true },
  ],
});
