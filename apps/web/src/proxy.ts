import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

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
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
