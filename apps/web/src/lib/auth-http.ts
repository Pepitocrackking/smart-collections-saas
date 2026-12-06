/**
 * Llamadas del navegador a los endpoints de Better Auth (`/api/auth/*`).
 *
 * Activar y desactivar el 2FA reemplazan la sesión (cookie nueva). Hecho desde una Server Action, Next
 * vuelve a pintar la página con la cookie ANTIGUA de la petición —ya borrada— y el usuario rebota a
 * /login. Con `fetch` desde el navegador la cookie nueva se guarda antes de refrescar la página.
 */
export type AuthCallResult = { ok: true } | { ok: false; message: string };

const MESSAGES: Record<string, string> = {
  INVALID_PASSWORD: "Contraseña incorrecta.",
  INVALID_CODE: "Código incorrecto.",
  INVALID_BACKUP_CODE: "Código incorrecto.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "Demasiados intentos. Vuelve a empezar.",
  ACCOUNT_TEMPORARILY_LOCKED: "Demasiados intentos. Espera unos minutos y vuelve a probar.",
};

export async function postAuth(path: string, body: unknown): Promise<AuthCallResult> {
  let res: Response;
  try {
    res = await fetch(`/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, message: "No se pudo conectar. Revisa tu conexión." };
  }
  if (res.ok) return { ok: true };
  if (res.status === 429) {
    return { ok: false, message: "Demasiados intentos. Espera unos segundos y vuelve a probar." };
  }
  const json = (await res.json().catch(() => ({}))) as { code?: string };
  return { ok: false, message: MESSAGES[json.code ?? ""] ?? "No se pudo completar la acción." };
}
