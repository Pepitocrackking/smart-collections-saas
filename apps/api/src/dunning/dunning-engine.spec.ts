import {
  CATCH_UP_DAYS,
  evaluateDunning,
  sentKey,
  type EngineContext,
  type EngineInvoice,
  type EngineRule,
} from "./dunning-engine";

const TODAY = "2026-12-10";

const invoice = (o: Partial<EngineInvoice> = {}): EngineInvoice => ({
  id: "inv-1",
  invoiceNumber: "F-100",
  amountUsd: 100,
  amountPaidUsd: 0,
  dueDate: TODAY,
  status: "pending",
  publicToken: "t".repeat(64),
  debtor: { name: "Ana", whatsappPhone: "+584125550001", email: "ana@x.test" },
  ...o,
});

const rule = (o: Partial<EngineRule> & { id: string }): EngineRule => ({
  name: o.id,
  daysOffset: 0,
  channel: "whatsapp",
  template:
    "Hola {{deudor}}: {{factura}} {{monto}} ({{monto_bs}}) vence {{vencimiento}}, {{dias_vencida}} días. {{link}}",
  notifyManager: false,
  ...o,
});

const ctx = (o: Partial<EngineContext> = {}): EngineContext => ({
  today: TODAY,
  orgName: "Andina",
  appUrl: "https://app.example/",
  rateBs: 50,
  manager: { email: "gerente@andina.test", phone: "+584120000000" },
  alreadySent: new Set(),
  ...o,
});

/** Fecha de vencimiento tal que `days` días hayan pasado desde hoy. */
const dueWith = (days: number) => {
  const d = new Date(Date.UTC(2026, 11, 10 - days));
  return d.toISOString().slice(0, 10);
};

describe("evaluateDunning — cuándo aplica una regla", () => {
  const rules = [
    rule({ id: "pre", daysOffset: -3 }),
    rule({ id: "dia", daysOffset: 0 }),
    rule({ id: "mas3", daysOffset: 3 }),
    rule({ id: "mas7", daysOffset: 7 }),
  ];

  it.each([
    [-4, []],
    [-3, ["pre"]],
    [-2, ["pre"]], // ventana de recuperación: 1 día tarde
    [-1, ["pre"]], // 2 días tarde (límite)
    [0, ["dia"]],
    [1, ["dia"]],
    [2, ["dia"]],
    [3, ["mas3"]],
    [5, ["mas3"]],
    [6, []], // se pasó la ventana de +3 y aún no llega +7
    [7, ["mas7"]],
    [9, ["mas7"]],
    [10, []],
    [60, []],
  ])("con %i días de vencida envía %j", (days, expected) => {
    const r = evaluateDunning([invoice({ dueDate: dueWith(days) })], rules, ctx());
    expect(r.planned.map((p) => p.ruleId)).toEqual(expected);
  });

  it("la ventana de recuperación es de 2 días", () => {
    expect(CATCH_UP_DAYS).toBe(2);
  });

  it("si el cron se saltó días, solo sale la regla más reciente (las anteriores quedan superadas)", () => {
    // día +1: alcanzadas "pre" y "dia"; solo cuenta "dia"
    const r = evaluateDunning([invoice({ dueDate: dueWith(1) })], rules, ctx());
    expect(r.planned.map((p) => p.ruleId)).toEqual(["dia"]);
    // y si "dia" ya se envió, "pre" NO se envía tarde
    const again = evaluateDunning(
      [invoice({ dueDate: dueWith(1) })],
      rules,
      ctx({ alreadySent: new Set([sentKey("inv-1", "dia")]) }),
    );
    expect(again.planned).toEqual([]);
    expect(again.skipped).toEqual([{ invoiceId: "inv-1", ruleId: "dia", reason: "already_sent" }]);
  });
});

describe("evaluateDunning — qué facturas se tocan", () => {
  const r0 = [rule({ id: "dia", daysOffset: 0 })];

  it("no molesta facturas pagadas ni con un pago en revisión", () => {
    expect(evaluateDunning([invoice({ status: "paid" })], r0, ctx()).planned).toEqual([]);
    expect(evaluateDunning([invoice({ status: "in_review" })], r0, ctx()).planned).toEqual([]);
  });

  it("no envía si el saldo ya está cubierto", () => {
    expect(evaluateDunning([invoice({ amountPaidUsd: 100 })], r0, ctx()).planned).toEqual([]);
  });

  it("cobra el saldo, no el monto original", () => {
    const [m] = evaluateDunning([invoice({ amountPaidUsd: 40 })], r0, ctx()).planned;
    expect(m?.body).toContain("$60.00");
  });

  it("acepta facturas vencidas (overdue)", () => {
    const r = evaluateDunning([invoice({ status: "overdue", dueDate: dueWith(0) })], r0, ctx());
    expect(r.planned).toHaveLength(1);
  });

  it("evalúa cada factura por separado", () => {
    const r = evaluateDunning(
      [
        invoice({ id: "a", dueDate: dueWith(0) }),
        invoice({ id: "b", dueDate: dueWith(30) }),
        invoice({ id: "c", dueDate: dueWith(0) }),
      ],
      r0,
      ctx(),
    );
    expect(r.planned.map((p) => p.invoiceId)).toEqual(["a", "c"]);
  });
});

describe("evaluateDunning — sin duplicados", () => {
  it("no genera un mensaje que ya existe (cualquier estado)", () => {
    const r = evaluateDunning(
      [invoice()],
      [rule({ id: "dia" })],
      ctx({ alreadySent: new Set([sentKey("inv-1", "dia")]) }),
    );
    expect(r.planned).toEqual([]);
    expect(r.skipped[0]?.reason).toBe("already_sent");
  });

  it("es idempotente: dos evaluaciones iguales dan el mismo plan", () => {
    const args = [[invoice()], [rule({ id: "dia" })], ctx()] as const;
    expect(evaluateDunning(...args)).toEqual(evaluateDunning(...args));
  });

  it("canales distintos son independientes", () => {
    const r = evaluateDunning(
      [invoice()],
      [rule({ id: "wa", channel: "whatsapp" }), rule({ id: "em", channel: "email" })],
      ctx(),
    );
    expect(r.planned.map((p) => p.ruleId).sort()).toEqual(["em", "wa"]);
  });
});

describe("evaluateDunning — destinatarios y contenido", () => {
  it("usa WhatsApp o correo del deudor según el canal", () => {
    const r = evaluateDunning(
      [invoice()],
      [rule({ id: "wa", channel: "whatsapp" }), rule({ id: "em", channel: "email" })],
      ctx(),
    );
    expect(r.planned.find((p) => p.ruleId === "wa")?.recipient).toBe("+584125550001");
    expect(r.planned.find((p) => p.ruleId === "em")?.recipient).toBe("ana@x.test");
  });

  it("omite (con motivo) si el deudor no tiene correo", () => {
    const r = evaluateDunning(
      [invoice({ debtor: { name: "Ana", whatsappPhone: "+58412", email: null } })],
      [rule({ id: "em", channel: "email" })],
      ctx(),
    );
    expect(r.planned).toEqual([]);
    expect(r.skipped).toEqual([{ invoiceId: "inv-1", ruleId: "em", reason: "no_recipient" }]);
  });

  it("las alertas al gerente van al contacto interno, no al deudor", () => {
    const r = evaluateDunning(
      [invoice()],
      [
        rule({ id: "alerta", channel: "email", notifyManager: true }),
        rule({ id: "wa-alerta", channel: "whatsapp", notifyManager: true }),
      ],
      ctx(),
    );
    const alerta = r.planned.find((p) => p.ruleId === "alerta");
    expect(alerta).toMatchObject({ recipient: "gerente@andina.test", isManagerAlert: true });
    expect(alerta?.subject).toContain("[Alerta de cobranza]");
    expect(r.planned.find((p) => p.ruleId === "wa-alerta")?.recipient).toBe("+584120000000");
  });

  it("sin contacto de gerente, la alerta se omite", () => {
    const r = evaluateDunning(
      [invoice()],
      [rule({ id: "alerta", channel: "email", notifyManager: true })],
      ctx({ manager: { email: null, phone: null } }),
    );
    expect(r.planned).toEqual([]);
    expect(r.skipped[0]?.reason).toBe("no_recipient");
  });

  it("una alerta al gerente no supera a un recordatorio al deudor (audiencias separadas)", () => {
    const r = evaluateDunning(
      [invoice({ dueDate: dueWith(7) })],
      [
        rule({ id: "deudor7", daysOffset: 7, channel: "email" }),
        rule({ id: "alerta7", daysOffset: 7, channel: "email", notifyManager: true }),
      ],
      ctx(),
    );
    expect(r.planned.map((p) => p.ruleId).sort()).toEqual(["alerta7", "deudor7"]);
  });

  it("renderiza todas las variables, incluido el link de pago y los bolívares", () => {
    const [m] = evaluateDunning(
      [invoice({ dueDate: dueWith(2) })],
      [rule({ id: "r", daysOffset: 0 })],
      ctx(),
    ).planned;
    expect(m?.body).toBe(
      `Hola Ana: F-100 $100.00 (Bs. 5.000,00) vence 08/12/2026, 2 días. https://app.example/pay/${"t".repeat(64)}`,
    );
  });

  it("sin tasa deja {{monto_bs}} vacío y antes del vencimiento dias_vencida es 0", () => {
    const [m] = evaluateDunning(
      [invoice({ dueDate: dueWith(-3) })],
      [rule({ id: "r", daysOffset: -3 })],
      ctx({ rateBs: null }),
    ).planned;
    expect(m?.body).toContain("()");
    expect(m?.body).toContain("0 días");
    expect(m?.daysPastDue).toBe(-3);
  });

  it("sin reglas o sin facturas no hace nada", () => {
    expect(evaluateDunning([invoice()], [], ctx())).toEqual({ planned: [], skipped: [] });
    expect(evaluateDunning([], [rule({ id: "r" })], ctx())).toEqual({ planned: [], skipped: [] });
  });
});
