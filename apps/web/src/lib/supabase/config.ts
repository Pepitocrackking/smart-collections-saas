/**
 * URL de Supabase que ve el NAVEGADOR (se incrusta en el build: `NEXT_PUBLIC_*`).
 */
export const publicSupabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;

/**
 * URL de Supabase que usa el SERVIDOR de Next (SSR, Server Actions, route handlers). Normalmente es
 * la misma; en Docker el contenedor no llega a `127.0.0.1` del host, así que se define
 * `SUPABASE_INTERNAL_URL` (p. ej. http://host.docker.internal:55321) y se lee en tiempo de ejecución.
 */
export const serverSupabaseUrl = () => process.env.SUPABASE_INTERNAL_URL || publicSupabaseUrl();

/** Convierte una URL generada con la dirección interna en la que puede abrir el navegador. */
export function toPublicSupabaseUrl(url: string): string {
  const internal = serverSupabaseUrl();
  const pub = publicSupabaseUrl();
  return internal === pub ? url : url.replace(internal, pub);
}
