import { ConfigService } from "@nestjs/config";
import type { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import type { MessageProvider, SendResult } from "../messaging/message-provider";
import type { MessagingService } from "../messaging/messaging.service";
import type { SupabaseService } from "../supabase/supabase.service";
import { DunningService } from "./dunning.service";

const NOW = new Date("2026-12-05T15:00:00Z");

function row(o: Record<string, unknown> = {}) {
  return {
    id: "m1",
    org_id: "org-1",
    invoice_id: "inv-1",
    rule_id: "r1",
    channel: "whatsapp",
    recipient: "+584125550001",
    subject: "S",
    body: "Hola",
    attempts: 1,
    is_manager_alert: false,
    ...o,
  };
}

function setup(rows: ReturnType<typeof row>[], results: SendResult[]) {
  const updates: { id: string; patch: Record<string, unknown> }[] = [];
  let claimed = false;
  const supabase = {
    admin: {
      rpc: jest.fn(() => {
        const data = claimed ? [] : rows;
        claimed = true;
        return Promise.resolve({ data, error: null });
      }),
      from: (table: string) => {
        if (table === "organizations") {
          const q = {
            select: () => q,
            eq: () => q,
            maybeSingle: () =>
              Promise.resolve({
                data: { webhook_url: "https://hook.example", webhook_secret: "s" },
                error: null,
              }),
          };
          return q;
        }
        // message_logs
        let patch: Record<string, unknown> = {};
        const q = {
          update: (p: Record<string, unknown>) => ((patch = p), q),
          eq: (_c: string, id: string) => {
            updates.push({ id, patch });
            return Promise.resolve({ error: null });
          },
        };
        return q;
      },
    },
  } as unknown as SupabaseService;

  const send = jest.fn();
  results.forEach((r) => send.mockResolvedValueOnce(r));
  const provider: MessageProvider = { name: "fake", send };
  const messaging = { providerFor: () => provider } as unknown as MessagingService;
  const service = new DunningService(
    supabase,
    {} as ExchangeRatesService,
    messaging,
    new ConfigService({}),
  );
  return { service, updates, send };
}

describe("DunningService.processQueue", () => {
  it("marca como enviados los mensajes entregados y registra el id del proveedor", async () => {
    const { service, updates, send } = setup([row()], [{ ok: true, providerMessageId: "WA-9" }]);
    const summary = await service.processQueue(NOW);
    expect(summary).toEqual({ sent: 1, simulated: 0, retrying: 0, failed: 0 });
    expect(updates[0]?.patch).toMatchObject({
      status: "sent",
      provider_message_id: "WA-9",
      provider: "fake",
    });
    // el mensaje llega al proveedor con los datos del webhook de la org
    expect(send.mock.calls[0][0]).toMatchObject({
      id: "m1",
      to: "+584125550001",
      context: { orgId: "org-1", webhookUrl: "https://hook.example", webhookSecret: "s" },
    });
  });

  it("un fallo transitorio reprograma con backoff y no tumba al resto del lote", async () => {
    const { service, updates } = setup(
      [row({ id: "a", attempts: 1 }), row({ id: "b", invoice_id: "inv-2" })],
      [
        { ok: false, retryable: true, error: "503" },
        { ok: true, simulated: true },
      ],
    );
    const summary = await service.processQueue(NOW);
    expect(summary).toEqual({ sent: 0, simulated: 1, retrying: 1, failed: 0 });
    expect(updates[0]?.patch).toMatchObject({
      status: "queued",
      next_attempt_at: "2026-12-05T15:01:00.000Z",
    });
    expect(updates[1]?.patch).toMatchObject({ status: "simulated" });
  });

  it("el cuarto intento fallido y los errores definitivos terminan en failed", async () => {
    const { service, updates } = setup(
      [row({ id: "a", attempts: 4 }), row({ id: "b", attempts: 1 })],
      [
        { ok: false, retryable: true, error: "503" },
        { ok: false, retryable: false, error: "Teléfono inválido" },
      ],
    );
    expect(await service.processQueue(NOW)).toEqual({
      sent: 0,
      simulated: 0,
      retrying: 0,
      failed: 2,
    });
    expect(updates.map((u) => u.patch.status)).toEqual(["failed", "failed"]);
  });

  it("un proveedor que lanza una excepción se trata como fallo transitorio", async () => {
    const { service, updates, send } = setup([row()], []);
    send.mockRejectedValueOnce(new Error("kaboom"));
    expect(await service.processQueue(NOW)).toMatchObject({ retrying: 1 });
    expect(updates[0]?.patch.error).toContain("kaboom");
  });

  it("con la cola vacía no hace nada", async () => {
    const { service, send } = setup([], []);
    expect(await service.processQueue(NOW)).toEqual({
      sent: 0,
      simulated: 0,
      retrying: 0,
      failed: 0,
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("DunningService.simulate (dry-run)", () => {
  function simSetup() {
    const writes: string[] = [];
    const q = (table: string, rows: unknown[]) => {
      const chain: Record<string, unknown> = {
        select: () => chain,
        eq: () => chain,
        in: () => Promise.resolve({ data: rows, error: null }),
        insert: () => (writes.push(`insert:${table}`), chain),
        update: () => (writes.push(`update:${table}`), chain),
      };
      return chain;
    };
    const supabase = {
      admin: {
        rpc: jest.fn(() => (writes.push("rpc"), Promise.resolve({ data: 0, error: null }))),
        from: (table: string) =>
          table === "invoices"
            ? q(table, [
                {
                  id: "inv-1",
                  invoice_number: "F-1",
                  public_token: "tok",
                  debtors: { name: "Ana" },
                },
              ])
            : q(table, [{ id: "r1", name: "Aviso" }]),
      },
    } as unknown as SupabaseService;
    const send = jest.fn();
    const messaging = {
      providerFor: () => ({ name: "simulated", send }),
    } as unknown as MessagingService;
    const service = new DunningService(
      supabase,
      {} as ExchangeRatesService,
      messaging,
      new ConfigService({}),
    );
    jest.spyOn(service, "plan").mockResolvedValue({
      orgName: "Org",
      planned: [
        {
          invoiceId: "inv-1",
          ruleId: "r1",
          channel: "whatsapp",
          recipient: "+584125550001",
          isManagerAlert: false,
          subject: "S",
          body: "Hola Ana",
          daysPastDue: 3,
        },
      ],
      skipped: [{ invoiceId: "inv-1", ruleId: "r1", reason: "already_sent" }],
    });
    return { service, writes, send };
  }

  it("devuelve los mensajes enriquecidos y no escribe ni envía nada", async () => {
    const { service, writes, send } = simSetup();
    const out = await service.simulate("org-1", "2026-12-10");
    expect(out.date).toBe("2026-12-10");
    expect(out.messages).toEqual([
      expect.objectContaining({
        invoiceNumber: "F-1",
        debtorName: "Ana",
        ruleName: "Aviso",
        provider: "simulated",
        portalToken: "tok",
        body: "Hola Ana",
      }),
    ]);
    expect(out.skipped).toEqual([
      { invoiceNumber: "F-1", ruleName: "Aviso", reason: "already_sent" },
    ]);
    expect(writes).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  it("simula el día pedido (mediodía de Caracas) y hoy si no se indica", async () => {
    const { service } = simSetup();
    await service.simulate("org-1", "2026-12-10");
    expect((service.plan as jest.Mock).mock.calls[0][1].toISOString()).toBe(
      "2026-12-10T16:00:00.000Z",
    );
    await service.simulate("org-1");
    expect(
      Math.abs((service.plan as jest.Mock).mock.calls[1][1].getTime() - Date.now()),
    ).toBeLessThan(5000);
  });
});
