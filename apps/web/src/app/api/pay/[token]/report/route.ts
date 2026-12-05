import { NextResponse } from "next/server";

const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/**
 * Reenvía el reporte de pago (multipart) del portal público al API. No lleva sesión: la única
 * credencial es el token de la URL. Pasa la IP del cliente para el rate limiting del API.
 */
export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return NextResponse.json(
      { message: "No se pudo leer el formulario enviado." },
      { status: 400 },
    );
  }

  const headers: Record<string, string> = {};
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) headers["x-forwarded-for"] = forwarded;

  try {
    const res = await fetch(`${API_URL}/public/invoices/${encodeURIComponent(token)}/reports`, {
      method: "POST",
      headers,
      body,
    });
    const data: unknown = await res
      .json()
      .catch(() => ({ message: "Respuesta inválida del servidor." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { message: "No se pudo contactar con el servidor. Intenta de nuevo en unos minutos." },
      { status: 502 },
    );
  }
}
