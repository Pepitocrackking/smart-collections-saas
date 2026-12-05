import type { OutboundMessage } from "./message-provider";
import { checkOutboundUrl, isPrivateAddress } from "./url-guard";
import { WebhookProvider } from "./webhook.provider";
import { signWebhook, verifyWebhook } from "./webhook-signature";

const msg = (o: Partial<OutboundMessage["context"]> = {}): OutboundMessage => ({
  id: "m1",
  channel: "whatsapp",
  to: "+584125550001",
  subject: "S",
  body: "Hola",
  context: {
    orgId: "o",
    invoiceId: "i",
    ruleId: "r",
    isManagerAlert: false,
    webhookUrl: "https://n8n.example/webhook/abc",
    webhookSecret: "s3cret",
    ...o,
  },
});

describe("firma del webhook", () => {
  it("es HMAC-SHA256 determinista de 'timestamp.cuerpo' y se verifica", () => {
    const sig = signWebhook("k", "1700000000", '{"a":1}');
    expect(sig).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(sig).toBe(signWebhook("k", "1700000000", '{"a":1}'));
    expect(verifyWebhook("k", "1700000000", '{"a":1}', sig)).toBe(true);
  });
  it("detecta cuerpo alterado, otro secreto, otro timestamp o firma de distinto largo", () => {
    const sig = signWebhook("k", "1", "body");
    expect(verifyWebhook("k", "1", "body!", sig)).toBe(false);
    expect(verifyWebhook("otro", "1", "body", sig)).toBe(false);
    expect(verifyWebhook("k", "2", "body", sig)).toBe(false);
    expect(verifyWebhook("k", "1", "body", "sha256=abc")).toBe(false);
  });
});

describe("protección SSRF", () => {
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "fd12::1",
    "fe80::1",
    "::ffff:10.0.0.1",
  ])("%s es privada", (ip) => expect(isPrivateAddress(ip)).toBe(true));
  it.each(["8.8.8.8", "172.32.0.1", "1.1.1.1", "2606:4700::1111"])("%s es pública", (ip) =>
    expect(isPrivateAddress(ip)).toBe(false),
  );

  const resolve = (map: Record<string, string[]>) => (h: string) =>
    map[h] ? Promise.resolve(map[h]) : Promise.reject(new Error("ENOTFOUND"));

  it("bloquea localhost, IPs privadas y dominios que resuelven a red interna", async () => {
    const opt = {
      allowPrivate: false,
      resolve: resolve({ "evil.example": ["10.0.0.5"], "ok.example": ["93.184.216.34"] }),
    };
    expect(await checkOutboundUrl("http://localhost:5678/x", opt)).toContain("local");
    expect(await checkOutboundUrl("http://169.254.169.254/latest", opt)).toContain("privada");
    expect(await checkOutboundUrl("https://evil.example/x", opt)).toContain("privada");
    expect(await checkOutboundUrl("ftp://ok.example/x", opt)).toContain("http");
    expect(await checkOutboundUrl("no es url", opt)).toContain("no es válida");
    expect(await checkOutboundUrl("https://nope.example/x", opt)).toContain("resolver");
    expect(await checkOutboundUrl("https://ok.example/x", opt)).toBeNull();
  });
  it("permite redes privadas solo si se habilita explícitamente (desarrollo)", async () => {
    expect(await checkOutboundUrl("http://localhost:5678/x", { allowPrivate: true })).toBeNull();
  });
});

describe("WebhookProvider", () => {
  const publicResolve = { allowPrivate: true }; // evita DNS real en tests unitarios

  it("envía el evento firmado", async () => {
    const f = jest.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    const p = new WebhookProvider(
      publicResolve,
      f as unknown as typeof fetch,
      1000,
      () => new Date(1_700_000_000_000),
    );
    expect(await p.send(msg())).toEqual({ ok: true, providerMessageId: "m1" });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://n8n.example/webhook/abc");
    const h = init.headers as Record<string, string>;
    expect(h["x-timestamp"]).toBe("1700000000");
    expect(verifyWebhook("s3cret", "1700000000", init.body as string, h["x-signature"]!)).toBe(
      true,
    );
    expect(JSON.parse(init.body as string)).toMatchObject({
      event: "reminder.send",
      id: "m1",
      to: "+584125550001",
      body: "Hola",
      isManagerAlert: false,
    });
    expect(init.redirect).toBe("manual");
  });

  it("falla sin reintento si falta webhook/secreto o si responde redirección", async () => {
    const f = jest.fn().mockResolvedValue(new Response("", { status: 302 }));
    const p = new WebhookProvider(publicResolve, f as unknown as typeof fetch);
    expect(await p.send(msg({ webhookUrl: null }))).toMatchObject({ ok: false, retryable: false });
    expect(await p.send(msg({ webhookSecret: null }))).toMatchObject({
      ok: false,
      retryable: false,
    });
    expect(await p.send(msg())).toMatchObject({ ok: false, retryable: false });
  });

  it("bloquea destinos internos antes de hacer la petición", async () => {
    const f = jest.fn();
    const p = new WebhookProvider({ allowPrivate: false }, f as unknown as typeof fetch);
    const r = await p.send(msg({ webhookUrl: "http://127.0.0.1:5678/hook" }));
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect(f).not.toHaveBeenCalled();
  });

  it("5xx del webhook es reintentable", async () => {
    const f = jest.fn().mockResolvedValue(new Response("boom", { status: 502 }));
    const p = new WebhookProvider(publicResolve, f as unknown as typeof fetch);
    expect(await p.send(msg())).toMatchObject({ ok: false, retryable: true });
  });
});
