import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/**
 * Cliente de Supabase para el navegador SOLO para Realtime y lecturas con RLS.
 *
 * No gestiona la sesión: recibe el JWT desde el servidor (que ya lo valida y refresca en cada
 * navegación). Así el navegador nunca escribe cookies de sesión por su cuenta; si lo hiciera
 * (como el cliente de `@supabase/ssr`, que refresca el token solo), podría «resucitar» la sesión
 * después de cerrar sesión.
 */
export function createRealtimeClient(getAccessToken: () => string) {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { accessToken: () => Promise.resolve(getAccessToken()) },
  );
}
