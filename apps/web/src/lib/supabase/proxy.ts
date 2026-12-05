import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { serverSupabaseUrl } from "@/lib/supabase/config";

const PROTECTED = ["/dashboard", "/onboarding"];
const AUTH_PAGES = ["/login", "/register"];

/** Refresca la sesión y aplica las redirecciones de acceso. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    serverSupabaseUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // getClaims valida el JWT localmente y refresca el token si hace falta
  const { data } = await supabase.auth.getClaims();
  const isAuthed = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  const redirect = (to: string) => {
    const url = request.nextUrl.clone();
    url.pathname = to;
    url.search = "";
    const res = NextResponse.redirect(url);
    // conserva las cookies de sesión refrescadas
    response.cookies.getAll().forEach((c) => res.cookies.set(c));
    return res;
  };

  if (!isAuthed && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    return redirect("/login");
  }
  if (isAuthed && AUTH_PAGES.includes(path)) {
    return redirect("/dashboard");
  }
  return response;
}
