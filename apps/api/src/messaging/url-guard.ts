import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** true si la IP es privada, local o reservada (no debe alcanzarse desde un webhook de usuario). */
export function isPrivateAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return isPrivateAddress(mapped[1]!);

  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  return (
    v6 === "::1" ||
    v6 === "::" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    /^fe[89ab]/.test(v6)
  );
}

export interface UrlGuardOptions {
  allowPrivate: boolean;
  resolve?: (host: string) => Promise<string[]>;
}

/**
 * Protección SSRF para URLs que escribe un usuario (webhooks): solo http/https y, salvo que se
 * permita explícitamente, que ningún destino resuelva a una red privada/local.
 * Devuelve un mensaje de error o null si la URL es aceptable.
 */
export async function checkOutboundUrl(
  rawUrl: string,
  { allowPrivate, resolve }: UrlGuardOptions,
): Promise<string | null> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return "La URL del webhook no es válida.";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return "El webhook debe usar http o https.";
  }
  if (allowPrivate) return null;

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) {
    return "El webhook no puede apuntar a una dirección local.";
  }
  let addresses: string[];
  if (isIP(host)) addresses = [host];
  else {
    try {
      addresses = resolve
        ? await resolve(host)
        : (await lookup(host, { all: true })).map((a) => a.address);
    } catch {
      return "No se pudo resolver el dominio del webhook.";
    }
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    return "El webhook no puede apuntar a una red privada o local.";
  }
  return null;
}
