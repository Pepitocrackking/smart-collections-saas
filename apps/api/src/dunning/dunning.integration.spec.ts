import { ConfigService } from "@nestjs/config";
import {
  and,
  debtors,
  dunning_rules,
  eq,
  invoices,
  message_logs,
  organizations,
} from "@smart-collections/db";
import { DbService } from "../db/db.service";
import type { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import type { MessagingService } from "../messaging/messaging.service";
import { DunningService } from "./dunning.service";

// Contra el Postgres local real (`pnpm pg:start && pnpm pg:reset`), con una organización propia que
// se crea y se borra aquí: no toca los datos del seed.
const URL = process.env.DATABASE_URL ?? "postgresql://app:app@127.0.0.1:55432/smartcollections";
const NOW = new Date("2031-03-10T16:00:00Z"); // 12:00 en Caracas

let dbs: DbService;
let service: DunningService;
let orgId: string;
let invoiceId: string;
let ruleId: string;

beforeAll(async () => {
  dbs = new DbService(new ConfigService({ DATABASE_URL: URL, DATABASE_POOL_MAX: "2" }));
  const db = dbs.db.admin;
  const [org] = await db
    .insert(organizations)
    .values({ name: "Org integración cobranza", manager_email: "gerente@example.com" })
    .returning({ id: organizations.id });
  orgId = org!.id;
  const [debtor] = await db
    .insert(debtors)
    .values({ org_id: orgId, name: "Cliente Prueba", whatsapp_phone: "+584125550999" })
    .returning({ id: debtors.id });
  const [inv] = await db
    .insert(invoices)
    .values({
      org_id: orgId,
      debtor_id: debtor!.id,
      invoice_number: "INT-1",
      amount_usd: 100,
      due_date: "2031-03-07", // vencida hace 3 días
    })
    .returning({ id: invoices.id });
  invoiceId = inv!.id;
  const [rule] = await db
    .insert(dunning_rules)
    .values({
      org_id: orgId,
      name: "Aviso +3",
      days_offset: 3,
      channel: "whatsapp",
      template: "Hola {{deudor}}, {{factura}} vence ya: {{monto}} {{link}}",
    })
    .returning({ id: dunning_rules.id });
  ruleId = rule!.id;

  service = new DunningService(
    dbs,
    { getCurrent: () => Promise.resolve({ rateBs: 40 }) } as unknown as ExchangeRatesService,
    { providerFor: () => ({ name: "simulated", send: jest.fn() }) } as unknown as MessagingService,
    new ConfigService({ APP_URL: "https://app.example" }),
  );
});

afterAll(async () => {
  await dbs.db.admin.delete(organizations).where(eq(organizations.id, orgId));
  await dbs.db.close();
});

describe("DunningService contra Postgres", () => {
  it("markOverdue pasa a vencida la factura pendiente de esa organización", async () => {
    expect(await service.markOverdue(orgId, NOW)).toBe(1);
    const [inv] = await dbs.db.admin.select().from(invoices).where(eq(invoices.id, invoiceId));
    expect(inv?.status).toBe("overdue");
    expect(await service.markOverdue(orgId, NOW)).toBe(0); // ya no queda ninguna
  });

  it("plan arma el mensaje con las variables y simulate no escribe nada", async () => {
    const before = await dbs.db.admin
      .select()
      .from(message_logs)
      .where(eq(message_logs.org_id, orgId));
    const sim = await service.simulate(orgId, "2031-03-10");
    expect(sim.messages).toHaveLength(1);
    expect(sim.messages[0]).toMatchObject({
      invoiceNumber: "INT-1",
      debtorName: "Cliente Prueba",
      ruleName: "Aviso +3",
      recipient: "+584125550999",
      daysPastDue: 3,
    });
    expect(sim.messages[0]?.body).toContain("Cliente Prueba");
    expect(sim.messages[0]?.body).toContain("https://app.example/pay/");
    const after = await dbs.db.admin
      .select()
      .from(message_logs)
      .where(eq(message_logs.org_id, orgId));
    expect(after).toHaveLength(before.length);
  });

  it("enqueue es idempotente y después plan ya no repite la regla", async () => {
    const { planned } = await service.plan(orgId, NOW);
    expect(planned.length).toBeGreaterThan(0);
    expect(await service.enqueue(orgId, planned)).toBe(planned.length);
    expect(await service.enqueue(orgId, planned)).toBe(0);

    const logs = await dbs.db.admin
      .select()
      .from(message_logs)
      .where(and(eq(message_logs.org_id, orgId), eq(message_logs.rule_id, ruleId)));
    expect(logs.length).toBeGreaterThan(0);
    expect(logs.every((l) => l.status === "queued" && l.provider === "simulated")).toBe(true);

    const again = await service.plan(orgId, NOW);
    expect(again.planned).toHaveLength(0);
  });

  it("falla con una organización inexistente", async () => {
    await expect(service.plan("00000000-0000-0000-0000-000000000000", NOW)).rejects.toThrow(
      "Organización no encontrada",
    );
  });
});
