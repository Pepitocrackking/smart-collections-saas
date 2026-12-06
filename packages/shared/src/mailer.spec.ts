import { createMailSender, resetPasswordMail, verifyEmailMail } from "./mailer";

const msg = { to: "a@b.co", subject: "Hola", text: "cuerpo" };

describe("createMailSender", () => {
  it("por defecto es simulado: entrega a la bandeja y no usa la red", async () => {
    const outbox = jest.fn();
    const fetchFn = jest.fn();
    const log = jest.fn();
    const send = createMailSender({}, { outbox, fetch: fetchFn as never, log });
    expect(await send(msg)).toEqual({ ok: true, id: "simulated" });
    expect(outbox).toHaveBeenCalledWith(msg);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining("a@b.co"));
  });

  it("resend: envía con la clave y devuelve el id", async () => {
    const fetchFn = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "re_1" }) });
    const send = createMailSender(
      { MAIL_PROVIDER: "resend", RESEND_API_KEY: "k", RESEND_FROM: "no@x.co" },
      { fetch: fetchFn as never },
    );
    expect(await send(msg)).toEqual({ ok: true, id: "re_1" });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers.authorization).toBe("Bearer k");
    expect(JSON.parse(init.body)).toEqual({
      from: "no@x.co",
      to: ["a@b.co"],
      subject: "Hola",
      text: "cuerpo",
    });
  });

  it("resend: un error HTTP o de red no lanza, devuelve ok:false", async () => {
    const env = { MAIL_PROVIDER: "resend", RESEND_API_KEY: "k", RESEND_FROM: "no@x.co" };
    const http = createMailSender(env, {
      fetch: jest.fn().mockResolvedValue({ ok: false, status: 422 }) as never,
    });
    expect(await http(msg)).toEqual({ ok: false, error: "Resend respondió 422" });
    const net = createMailSender(env, {
      fetch: jest.fn().mockRejectedValue(new Error("timeout")) as never,
    });
    expect(await net(msg)).toEqual({ ok: false, error: "Resend no respondió: timeout" });
  });

  it("falla al crear si la configuración es incompleta o desconocida", () => {
    expect(() => createMailSender({ MAIL_PROVIDER: "resend" })).toThrow(/RESEND_API_KEY/);
    expect(() => createMailSender({ MAIL_PROVIDER: "ftp" })).toThrow(/desconocido/);
  });
});

describe("plantillas", () => {
  it("incluyen el enlace y el destinatario", () => {
    const r = resetPasswordMail("a@b.co", "https://x/reset?token=1");
    expect(r.to).toBe("a@b.co");
    expect(r.text).toContain("https://x/reset?token=1");
    expect(verifyEmailMail("a@b.co", "https://x/v").text).toContain("https://x/v");
  });
});
