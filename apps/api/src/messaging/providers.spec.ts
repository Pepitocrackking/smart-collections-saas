import { EvolutionApiProvider } from "./evolution.provider";
import type { OutboundMessage } from "./message-provider";
import { ResendProvider } from "./resend.provider";
import { SimulatedProvider } from "./simulated.provider";

const msg = (o: Partial<OutboundMessage> = {}): OutboundMessage => ({
  id: "msg-1",
  channel: "whatsapp",
  to: "+584125550001",
  subject: "Asunto",
  body: "Hola",
  context: {
    orgId: "o",
    invoiceId: "i",
    ruleId: "r",
    isManagerAlert: false,
    webhookUrl: null,
    webhookSecret: null,
  },
  ...o,
});

const respond = (status: number, body: unknown = {}) =>
  jest.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("SimulatedProvider", () => {
  it("siempre responde ok y marca el resultado como simulado", async () => {
    const r = await new SimulatedProvider().send(msg());
    expect(r).toEqual({ ok: true, simulated: true, providerMessageId: "sim-msg-1" });
  });
});

describe("EvolutionApiProvider", () => {
  const cfg = { baseUrl: "https://evo.example/", apiKey: "K", instance: "mi instancia" };

  it("envía el texto con apikey y el número solo con dígitos", async () => {
    const f = respond(201, { key: { id: "WA-1" } });
    const r = await new EvolutionApiProvider(cfg, f as unknown as typeof fetch).send(msg());
    expect(r).toEqual({ ok: true, providerMessageId: "WA-1" });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://evo.example/message/sendText/mi%20instancia");
    expect((init.headers as Record<string, string>).apikey).toBe("K");
    expect(JSON.parse(init.body as string)).toEqual({ number: "584125550001", text: "Hola" });
  });

  it("5xx y 429 son reintentables; 400/401 no", async () => {
    for (const [status, retryable] of [
      [500, true],
      [503, true],
      [429, true],
      [400, false],
      [401, false],
    ] as const) {
      const r = await new EvolutionApiProvider(
        cfg,
        respond(status) as unknown as typeof fetch,
      ).send(msg());
      expect(r).toMatchObject({ ok: false, retryable });
    }
  });

  it("un fallo de red es reintentable", async () => {
    const f = jest.fn().mockRejectedValue(new Error("ECONNRESET"));
    const r = await new EvolutionApiProvider(cfg, f as unknown as typeof fetch).send(msg());
    expect(r).toMatchObject({ ok: false, retryable: true });
    expect((r as { error: string }).error).toContain("ECONNRESET");
  });

  it("un teléfono inválido falla sin llamar a la API", async () => {
    const f = respond(201);
    const r = await new EvolutionApiProvider(cfg, f as unknown as typeof fetch).send(
      msg({ to: "abc" }),
    );
    expect(r).toMatchObject({ ok: false, retryable: false });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("ResendProvider", () => {
  const cfg = { apiKey: "re_123", from: "Cobranza <c@x.test>" };

  it("envía el correo con bearer e idempotency-key", async () => {
    const f = respond(200, { id: "EM-1" });
    const r = await new ResendProvider(cfg, f as unknown as typeof fetch).send(
      msg({ channel: "email", to: "ana@x.test" }),
    );
    expect(r).toEqual({ ok: true, providerMessageId: "EM-1" });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    const h = init.headers as Record<string, string>;
    expect(h.authorization).toBe("Bearer re_123");
    expect(h["idempotency-key"]).toBe("msg-1");
    expect(JSON.parse(init.body as string)).toEqual({
      from: "Cobranza <c@x.test>",
      to: ["ana@x.test"],
      subject: "Asunto",
      text: "Hola",
    });
  });

  it("422 (correo inválido) es definitivo; 500 es reintentable", async () => {
    expect(
      await new ResendProvider(cfg, respond(422) as unknown as typeof fetch).send(msg()),
    ).toMatchObject({
      ok: false,
      retryable: false,
    });
    expect(
      await new ResendProvider(cfg, respond(500) as unknown as typeof fetch).send(msg()),
    ).toMatchObject({
      ok: false,
      retryable: true,
    });
  });
});
