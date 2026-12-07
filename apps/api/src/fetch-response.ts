/**
 * Lo que el código usa de la respuesta de `fetch`. Se declara aquí en vez de usar el tipo global
 * `Response`: no todos los compiladores (p. ej. el builder de Vercel) lo resuelven igual y en
 * alguno queda como una interfaz vacía.
 */
export interface FetchResponse {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

/** Llama a `fetch` (o a un doble en los tests) y devuelve la respuesta como `FetchResponse`. */
export async function doFetch(
  impl: typeof fetch,
  url: string,
  init?: Parameters<typeof fetch>[1],
): Promise<FetchResponse> {
  return (await impl(url, init)) as unknown as FetchResponse;
}
