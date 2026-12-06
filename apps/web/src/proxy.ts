import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import { buildCsp, cspHeaderName, cspMode, newNonce } from "@/lib/csp";

const PROTECTED = ["/dashboard", "/onboarding"];

/**
 * Filtro rápido: sin cookie de sesión, las rutas privadas van a /login. Es solo optimista (no toca la
 * base de datos); la validación real (`auth.sessions`) la hace cada página con `requireUser()`, y
 * /login y /register redirigen a /dashboard solo si esa validación pasa.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (PROTECTED.some((p) => path === p || path.startsWith(`${p}/`)) && !getSessionCookie(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  const mode = cspMode();
  if (mode === "off") return NextResponse.next();
  // El nonce viaja en la cabecera de la PETICIÓN: Next la lee y se lo pone a sus propios scripts.
  const nonce = newNonce();
  const csp = buildCsp(nonce, {
    dev: process.env.NODE_ENV === "development",
    upgrade: (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(cspHeaderName(mode), csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(cspHeaderName(mode), csp);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
