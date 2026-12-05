import {
  describeOffset,
  dunningRuleInputSchema,
  findUnknownVariables,
  renderTemplate,
} from "./dunning";

describe("plantillas de cobranza", () => {
  it("sustituye variables, con o sin espacios, y deja vacías las que no tienen valor", () => {
    expect(
      renderTemplate("Hola {{deudor}}, debes {{ monto }} ({{monto_bs}}). {{link}}", {
        deudor: "Ana",
        monto: "$10.00",
        link: "https://x/pay/abc",
      }),
    ).toBe("Hola Ana, debes $10.00 (). https://x/pay/abc");
  });

  it("no ejecuta ni interpreta nada raro dentro de las llaves", () => {
    expect(renderTemplate("{{constructor}} {{__proto__}} ${x}", { deudor: "A" })).toBe(
      "{{constructor}} {{__proto__}} ${x}",
    );
  });

  it("detecta variables desconocidas", () => {
    expect(findUnknownVariables("{{deudor}} {{foo}} {{ bar }} {{foo}}")).toEqual(["foo", "bar"]);
    expect(findUnknownVariables("sin variables")).toEqual([]);
  });

  it("describe el desfase en español", () => {
    expect(describeOffset(-3)).toBe("3 días antes del vencimiento");
    expect(describeOffset(-1)).toBe("1 día antes del vencimiento");
    expect(describeOffset(0)).toBe("El día del vencimiento");
    expect(describeOffset(7)).toBe("7 días después del vencimiento");
  });
});

describe("dunningRuleInputSchema", () => {
  const base = {
    name: "Aviso",
    days_offset: "-3",
    channel: "whatsapp",
    template: "Hola {{deudor}}, tu factura {{factura}} vence pronto: {{link}}",
  };

  it("acepta una regla válida y convierte checkboxes y números", () => {
    const r = dunningRuleInputSchema.parse({ ...base, active: "on" });
    expect(r).toMatchObject({ days_offset: -3, notify_manager: false, active: true });
  });

  it("rechaza fuera de rango, decimales, canal inválido y variables desconocidas", () => {
    expect(dunningRuleInputSchema.safeParse({ ...base, days_offset: "-61" }).success).toBe(false);
    expect(dunningRuleInputSchema.safeParse({ ...base, days_offset: "366" }).success).toBe(false);
    expect(dunningRuleInputSchema.safeParse({ ...base, days_offset: "1.5" }).success).toBe(false);
    expect(dunningRuleInputSchema.safeParse({ ...base, channel: "sms" }).success).toBe(false);
    const bad = dunningRuleInputSchema.safeParse({
      ...base,
      template: "Hola {{cliente}}, paga ya.",
    });
    expect(bad.success).toBe(false);
    expect(bad.error?.issues[0]?.message).toContain("{{cliente}}");
  });
});
