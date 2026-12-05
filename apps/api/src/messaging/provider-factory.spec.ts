import { buildProvider } from "./provider-factory";

describe("buildProvider", () => {
  it("por defecto usa el proveedor simulado en ambos canales", () => {
    expect(buildProvider("whatsapp", {}).name).toBe("simulated");
    expect(buildProvider("email", {}).name).toBe("simulated");
  });

  it("crea Evolution y Resend cuando están configurados", () => {
    expect(
      buildProvider("whatsapp", {
        MESSAGING_WHATSAPP_PROVIDER: "evolution",
        EVOLUTION_API_URL: "https://e.x",
        EVOLUTION_API_KEY: "k",
        EVOLUTION_INSTANCE: "i",
      }).name,
    ).toBe("evolution");
    expect(
      buildProvider("email", {
        MESSAGING_EMAIL_PROVIDER: " Resend ",
        RESEND_API_KEY: "k",
        RESEND_FROM: "a@b.c",
      }).name,
    ).toBe("resend");
    expect(buildProvider("whatsapp", { MESSAGING_WHATSAPP_PROVIDER: "webhook" }).name).toBe(
      "webhook",
    );
  });

  it("falla con un mensaje claro si falta configuración (no cae en silencio a simulado)", () => {
    expect(() => buildProvider("whatsapp", { MESSAGING_WHATSAPP_PROVIDER: "evolution" })).toThrow(
      "Falta EVOLUTION_API_URL",
    );
    expect(() =>
      buildProvider("email", { MESSAGING_EMAIL_PROVIDER: "resend", RESEND_API_KEY: "k" }),
    ).toThrow("Falta RESEND_FROM");
  });

  it("rechaza combinaciones imposibles o desconocidas", () => {
    expect(() => buildProvider("whatsapp", { MESSAGING_WHATSAPP_PROVIDER: "resend" })).toThrow(
      "no es válido",
    );
    expect(() => buildProvider("email", { MESSAGING_EMAIL_PROVIDER: "evolution" })).toThrow(
      "no es válido",
    );
    expect(() => buildProvider("email", { MESSAGING_EMAIL_PROVIDER: "sms" })).toThrow("Opciones");
  });
});
