/**
 * Content-Security-Policy con nonce por petición (la genera `proxy.ts`).
 *
 *  · `script-src 'nonce-…' 'strict-dynamic'`: solo corren los scripts que Next marca con el nonce (y los
 *    que ellos carguen). Un `<script>` inyectado (XSS) no lo lleva y el navegador lo bloquea.
 *  · `style-src 'unsafe-inline'`: Tailwind sale en un .css propio, pero Recharts y React escriben
 *    atributos `style`; con nonce no se pueden permitir, y los estilos en línea no ejecutan código.
 *  · `frame-src/frame-ancestors 'self'`: el simulador incrusta `/pay/[token]` y nada más.
 *  · `connect-src 'self'`: el navegador solo habla con esta misma app (el API se llama desde el servidor).
 */
export type CspMode = "enforce" | "report-only" | "off";

export function cspMode(value = process.env.CSP_MODE): CspMode {
  return value === "report-only" || value === "off" ? value : "enforce";
}

export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export function buildCsp(
  nonce: string,
  { dev = false, upgrade = false }: { dev?: boolean; upgrade?: boolean } = {},
): string {
  const directives = [
    "default-src 'self'",
    // Next en desarrollo usa eval para el refresco en caliente
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // solo si la app se sirve por https: en un http://ip-de-la-LAN (Docker Compose) lo rompería todo
    ...(upgrade && !dev ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

export const cspHeaderName = (mode: Exclude<CspMode, "off">) =>
  mode === "report-only" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
