import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { InvoiceStatus, MessageChannel } from "@smart-collections/shared";
import {
  and,
  asc,
  debtors,
  dunning_rules,
  eq,
  inArray,
  invoices,
  isNotNull,
  lt,
  message_logs,
  organization_members,
  organizations,
  sql,
  users,
} from "@smart-collections/db";
import { DbService } from "../db/db.service";
import { caracasToday } from "../exchange-rates/bcv-client";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import type { OutboundMessage } from "../messaging/message-provider";
import { MessagingService } from "../messaging/messaging.service";
import {
  evaluateDunning,
  sentKey,
  type EngineContext,
  type EngineInvoice,
  type EngineResult,
  type EngineRule,
} from "./dunning-engine";
import { decideOutcome } from "./queue";

const BATCH = 50;

export interface QueueSummary {
  sent: number;
  simulated: number;
  retrying: number;
  failed: number;
}

export interface RunSummary extends QueueSummary {
  orgId: string;
  markedOverdue: number;
  planned: number;
  skipped: number;
  enqueued: number;
}

interface QueuedRow {
  id: string;
  org_id: string;
  invoice_id: string;
  rule_id: string | null;
  channel: MessageChannel;
  recipient: string;
  subject: string | null;
  body: string;
  attempts: number;
  is_manager_alert: boolean;
}

/** Un mensaje que saldría hoy, con lo necesario para mostrarlo en el simulador. */
export interface SimulatedMessage {
  invoiceId: string;
  invoiceNumber: string;
  debtorName: string;
  ruleId: string;
  ruleName: string;
  channel: MessageChannel;
  /** Proveedor que lo entregaría (simulado, evolution, resend…). */
  provider: string;
  recipient: string;
  isManagerAlert: boolean;
  subject: string;
  body: string;
  daysPastDue: number;
  /** Token público de la factura, para abrir la vista previa del portal del cliente. */
  portalToken: string;
}

export interface SimulationResult {
  /** Día simulado (YYYY-MM-DD, hora de Caracas). */
  date: string;
  orgName: string;
  messages: SimulatedMessage[];
  skipped: { invoiceNumber: string; ruleName: string; reason: string }[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

@Injectable()
export class DunningService {
  private readonly log = new Logger(DunningService.name);

  constructor(
    private readonly dbs: DbService,
    private readonly rates: ExchangeRatesService,
    private readonly messaging: MessagingService,
    private readonly config: ConfigService,
  ) {}

  private get appUrl(): string {
    return (
      this.config.get<string>("APP_URL") ||
      this.config.get<string>("NEXT_PUBLIC_APP_URL") ||
      "http://localhost:3000"
    );
  }

  private get db() {
    return this.dbs.db.admin;
  }

  /** Pasa a `overdue` las facturas pendientes cuya fecha ya pasó (día de Caracas). */
  async markOverdue(orgId: string | null, now: Date = new Date()): Promise<number> {
    try {
      const done = await this.db
        .update(invoices)
        .set({ status: "overdue" })
        .where(
          and(
            eq(invoices.status, "pending"),
            lt(invoices.due_date, caracasToday(now)),
            orgId ? eq(invoices.org_id, orgId) : undefined,
          ),
        )
        .returning({ id: invoices.id });
      return done.length;
    } catch (e) {
      throw new Error(`No se pudieron marcar las vencidas: ${(e as Error).message}`);
    }
  }

  /** Contacto para alertas internas: el configurado en la org o, si no, el correo del propietario. */
  private async resolveManager(
    orgId: string,
    org: { manager_email: string | null; manager_phone: string | null },
  ) {
    let email = org.manager_email?.trim() || null;
    if (!email) {
      const [owner] = await this.db
        .select({ email: users.email })
        .from(organization_members)
        .innerJoin(users, eq(users.id, organization_members.user_id))
        .where(and(eq(organization_members.org_id, orgId), eq(organization_members.role, "owner")))
        .orderBy(asc(organization_members.created_at))
        .limit(1);
      email = owner?.email ?? null;
    }
    return { email, phone: org.manager_phone?.trim() || null };
  }

  /**
   * Evalúa qué recordatorios corresponden hoy a una organización SIN escribir nada.
   * Lo usan la ejecución real y el simulador (dry-run).
   */
  async plan(orgId: string, now: Date = new Date()): Promise<EngineResult & { orgName: string }> {
    const [org] = await this.db
      .select({
        name: organizations.name,
        manager_email: organizations.manager_email,
        manager_phone: organizations.manager_phone,
      })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);
    if (!org) throw new Error(`Organización no encontrada: ${orgId}`);

    const rules = await this.db
      .select({
        id: dunning_rules.id,
        name: dunning_rules.name,
        days_offset: dunning_rules.days_offset,
        channel: dunning_rules.channel,
        template: dunning_rules.template,
        notify_manager: dunning_rules.notify_manager,
      })
      .from(dunning_rules)
      .where(and(eq(dunning_rules.org_id, orgId), eq(dunning_rules.active, true)));
    const engineRules: EngineRule[] = rules.map((r) => ({
      id: r.id,
      name: r.name,
      daysOffset: r.days_offset,
      channel: r.channel as MessageChannel,
      template: r.template,
      notifyManager: r.notify_manager,
    }));
    if (engineRules.length === 0) return { planned: [], skipped: [], orgName: org.name };

    const openInvoices = await this.db
      .select({
        id: invoices.id,
        invoice_number: invoices.invoice_number,
        amount_usd: invoices.amount_usd,
        amount_paid_usd: invoices.amount_paid_usd,
        due_date: invoices.due_date,
        status: invoices.status,
        public_token: invoices.public_token,
        debtor_name: debtors.name,
        debtor_phone: debtors.whatsapp_phone,
        debtor_email: debtors.email,
      })
      .from(invoices)
      .innerJoin(debtors, eq(debtors.id, invoices.debtor_id))
      .where(and(eq(invoices.org_id, orgId), inArray(invoices.status, ["pending", "overdue"])))
      .orderBy(asc(invoices.id));

    const sent = await this.db
      .select({ invoice_id: message_logs.invoice_id, rule_id: message_logs.rule_id })
      .from(message_logs)
      .where(and(eq(message_logs.org_id, orgId), isNotNull(message_logs.rule_id)));

    let rateBs: number | null = null;
    try {
      rateBs = (await this.rates.getCurrent(orgId, now)).rateBs;
    } catch {
      rateBs = null;
    }

    const ctx: EngineContext = {
      today: caracasToday(now),
      orgName: org.name,
      appUrl: this.appUrl,
      rateBs,
      manager: await this.resolveManager(orgId, org),
      alreadySent: new Set(sent.map((s) => sentKey(s.invoice_id, s.rule_id as string))),
    };

    const engineInvoices: EngineInvoice[] = openInvoices.map((i) => ({
      id: i.id,
      invoiceNumber: i.invoice_number,
      amountUsd: Number(i.amount_usd),
      amountPaidUsd: Number(i.amount_paid_usd),
      dueDate: i.due_date,
      status: i.status as InvoiceStatus,
      publicToken: i.public_token,
      debtor: { name: i.debtor_name, whatsappPhone: i.debtor_phone, email: i.debtor_email },
    }));

    return { ...evaluateDunning(engineInvoices, engineRules, ctx), orgName: org.name };
  }

  /**
   * Simulador (dry-run): lo mismo que haría la ejecución diaria para `date` (por defecto hoy),
   * pero SIN marcar vencidas, encolar ni enviar nada: no escribe en la base de datos.
   */
  async simulate(orgId: string, date?: string): Promise<SimulationResult> {
    // mediodía de Caracas: cae en ese mismo día en cualquier zona horaria razonable
    const now = date ? new Date(`${date}T12:00:00-04:00`) : new Date();
    const { planned, skipped, orgName } = await this.plan(orgId, now);

    const invoiceIds = [...new Set([...planned, ...skipped].map((m) => m.invoiceId))];
    const ruleIds = [...new Set([...planned, ...skipped].map((m) => m.ruleId))];
    const [invoiceRows, ruleRows] = await Promise.all([
      invoiceIds.length
        ? this.db
            .select({
              id: invoices.id,
              invoice_number: invoices.invoice_number,
              public_token: invoices.public_token,
              debtor_name: debtors.name,
            })
            .from(invoices)
            .leftJoin(debtors, eq(debtors.id, invoices.debtor_id))
            .where(and(eq(invoices.org_id, orgId), inArray(invoices.id, invoiceIds)))
        : Promise.resolve([]),
      ruleIds.length
        ? this.db
            .select({ id: dunning_rules.id, name: dunning_rules.name })
            .from(dunning_rules)
            .where(and(eq(dunning_rules.org_id, orgId), inArray(dunning_rules.id, ruleIds)))
        : Promise.resolve([]),
    ]);
    const invoicesById = new Map(invoiceRows.map((i) => [i.id, i]));
    const rules = new Map(ruleRows.map((r) => [r.id, r.name]));

    return {
      date: caracasToday(now),
      orgName,
      messages: planned.map((m) => {
        const inv = invoicesById.get(m.invoiceId);
        return {
          invoiceId: m.invoiceId,
          invoiceNumber: inv?.invoice_number ?? "—",
          debtorName: inv?.debtor_name ?? "—",
          ruleId: m.ruleId,
          ruleName: rules.get(m.ruleId) ?? "—",
          channel: m.channel,
          provider: this.messaging.providerFor(m.channel).name,
          recipient: m.recipient,
          isManagerAlert: m.isManagerAlert,
          subject: m.subject,
          body: m.body,
          daysPastDue: m.daysPastDue,
          portalToken: inv?.public_token ?? "",
        };
      }),
      skipped: skipped.map((k) => ({
        invoiceNumber: invoicesById.get(k.invoiceId)?.invoice_number ?? "—",
        ruleName: rules.get(k.ruleId) ?? "—",
        reason: k.reason,
      })),
    };
  }

  /** Encola (idempotente) los mensajes planificados. Devuelve cuántos eran nuevos. */
  async enqueue(orgId: string, planned: EngineResult["planned"]): Promise<number> {
    if (planned.length === 0) return 0;
    const rows = planned.map((p) => ({
      invoice_id: p.invoiceId,
      rule_id: p.ruleId,
      channel: p.channel,
      provider: this.messaging.providerFor(p.channel).name,
      recipient: p.recipient,
      subject: p.subject,
      body: p.body,
      is_manager_alert: p.isManagerAlert,
    }));
    try {
      const res = await this.db.execute(
        sql`select public.enqueue_messages(${orgId}::uuid, ${JSON.stringify(rows)}::jsonb) as n`,
      );
      return Number(res.rows[0]?.n ?? 0);
    } catch (e) {
      throw new Error(`No se pudieron encolar los mensajes: ${(e as Error).message}`);
    }
  }

  /** Ejecución completa de una organización: marca vencidas, planifica, encola y envía. */
  async runForOrg(orgId: string, now: Date = new Date()): Promise<RunSummary> {
    const markedOverdue = await this.markOverdue(orgId, now);
    const { planned, skipped } = await this.plan(orgId, now);
    const enqueued = await this.enqueue(orgId, planned);
    const queue = await this.processQueue(now);
    this.log.log(
      `Org ${orgId}: ${markedOverdue} vencidas, ${planned.length} planificados, ${enqueued} encolados, enviados=${queue.sent} simulados=${queue.simulated}`,
    );
    return {
      orgId,
      markedOverdue,
      planned: planned.length,
      skipped: skipped.length,
      enqueued,
      ...queue,
    };
  }

  /** Ejecuta todas las organizaciones (lo que dispara el cron). Un fallo no detiene a las demás. */
  async runAll(
    now: Date = new Date(),
  ): Promise<{ orgs: RunSummary[]; errors: { orgId: string; error: string }[] }> {
    const all = await this.db.select({ id: organizations.id }).from(organizations);
    const orgs: RunSummary[] = [];
    const errors: { orgId: string; error: string }[] = [];
    for (const { id } of all) {
      try {
        orgs.push(await this.runForOrg(id, now));
      } catch (e) {
        this.log.error(`Falló la cobranza de la org ${String(id)}: ${(e as Error).message}`);
        errors.push({ orgId: id, error: (e as Error).message });
      }
    }
    return { orgs, errors };
  }

  /** Envía los mensajes de la cola que ya toca intentar (con reintentos y backoff). */
  async processQueue(now: Date = new Date(), maxBatches = 20): Promise<QueueSummary> {
    const summary: QueueSummary = { sent: 0, simulated: 0, retrying: 0, failed: 0 };
    const orgCache = new Map<
      string,
      { webhook_url: string | null; webhook_secret: string | null }
    >();
    const delay = Number(this.config.get<string>("MESSAGING_SEND_DELAY_MS") ?? 0) || 0;

    for (let batch = 0; batch < maxBatches; batch++) {
      let rows: QueuedRow[];
      try {
        const res = await this.db.execute(
          sql`select * from public.claim_queued_messages(${BATCH}::int)`,
        );
        rows = res.rows as unknown as QueuedRow[];
      } catch (e) {
        throw new Error(`No se pudo leer la cola: ${(e as Error).message}`);
      }
      if (rows.length === 0) break;

      for (const row of rows) {
        if (!orgCache.has(row.org_id)) {
          const [org] = await this.db
            .select({
              webhook_url: organizations.webhook_url,
              webhook_secret: organizations.webhook_secret,
            })
            .from(organizations)
            .where(eq(organizations.id, row.org_id))
            .limit(1);
          orgCache.set(row.org_id, {
            webhook_url: org?.webhook_url ?? null,
            webhook_secret: org?.webhook_secret ?? null,
          });
        }
        const org = orgCache.get(row.org_id)!;
        const provider = this.messaging.providerFor(row.channel);
        const message: OutboundMessage = {
          id: row.id,
          channel: row.channel,
          to: row.recipient,
          subject: row.subject ?? "",
          body: row.body,
          context: {
            orgId: row.org_id,
            invoiceId: row.invoice_id,
            ruleId: row.rule_id,
            isManagerAlert: row.is_manager_alert,
            webhookUrl: org.webhook_url,
            webhookSecret: org.webhook_secret,
          },
        };

        let result;
        try {
          result = await provider.send(message);
        } catch (e) {
          // un proveedor que lanza una excepción no debe tumbar la cola
          result = {
            ok: false as const,
            retryable: true,
            error: `Error inesperado: ${(e as Error).message}`,
          };
        }
        const update = decideOutcome(result, row.attempts, now);
        try {
          await this.db
            .update(message_logs)
            .set({ ...update, provider: provider.name })
            .where(eq(message_logs.id, row.id));
        } catch (e) {
          this.log.error(`No se pudo actualizar el mensaje ${row.id}: ${(e as Error).message}`);
        }

        if (update.status === "sent") summary.sent++;
        else if (update.status === "simulated") summary.simulated++;
        else if (update.status === "queued") summary.retrying++;
        else summary.failed++;

        if (delay > 0) await sleep(delay);
      }
      if (rows.length < BATCH) break;
    }
    return summary;
  }
}
