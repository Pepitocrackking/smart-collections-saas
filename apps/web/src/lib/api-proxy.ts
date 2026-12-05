import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const API_URL =
  process.env.API_INTERNAL_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/**
 * Reenvía un multipart al API de NestJS con el JWT de la sesión (las cookies de Supabase no
 * llegan al API, que está en otro origen). El API valida el token y deriva la organización.
 */
export async function forwardToApi(request: Request, path: string) {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!userData.user || !token) {
    return NextResponse.json(
      { message: "Tu sesión expiró. Vuelve a iniciar sesión." },
      { status: 401 },
    );
  }

  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return NextResponse.json({ message: "No se pudo leer el archivo enviado." }, { status: 400 });
  }

  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    const data: unknown = await res
      .json()
      .catch(() => ({ message: "Respuesta inválida del servidor." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { message: "No se pudo contactar con el servidor de importación." },
      { status: 502 },
    );
  }
}

/** Igual que `forwardToApi` pero para llamadas sin archivo: sin cuerpo («ejecutar ahora») o con JSON. */
export async function forwardActionToApi(path: string, json?: unknown) {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!userData.user || !token) {
    return NextResponse.json(
      { message: "Tu sesión expiró. Vuelve a iniciar sesión." },
      { status: 401 },
    );
  }
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(json === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: json === undefined ? undefined : JSON.stringify(json),
    });
    const data: unknown = await res
      .json()
      .catch(() => ({ message: "Respuesta inválida del servidor." }));
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ message: "No se pudo contactar con el servidor." }, { status: 502 });
  }
}
