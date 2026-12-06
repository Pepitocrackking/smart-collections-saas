import { z } from "zod";

/**
 * Se ejecuta en el navegador antes de hidratar. Zod 4 compila sus validadores con `new Function(...)`
 * (JIT) y antes lo prueba con un `new Function("")`: con una CSP sin `'unsafe-eval'` eso es una violación
 * (y de haberla permitido, un hueco para cualquier XSS). La configuración es global (`globalThis`), así
 * que alcanza a las copias de zod que traen `@smart-collections/shared` y la propia web. En el servidor
 * no hace falta: allí no hay CSP.
 */
z.config({ jitless: true });
