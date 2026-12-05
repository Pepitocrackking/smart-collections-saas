import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { InvoiceStatus, MessageChannel } from "@smart-collections/shared";
import { caracasToday } from "../exchange-rates/bcv-client";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import type { OutboundMessage } from "../messaging/message-provider";
import { MessagingService } from "../messaging/messaging.service";
import { SupabaseService } from "../supabase/supabase.service";
import {
  evaluateDunning,
  sentKey,
  type EngineContext,
  type EngineInvoice,
  type EngineResult,
  type EngineRule,
} from "./dunning-engine";
import { decideOutcome } from "./queue";

const PAGE = 1000;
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

interface InvoiceRow {
  id: string;
  invoice_number: string;
  amount_usd: number | string;
  amount_paid_usd: number | string;
  due_date: string;
  status: InvoiceStatus;
  public_token: string;
  debtors: { name: string; whatsapp_phone: string; email: string | null } | null;
}

interface RuleRow {
  id: string;
  name: string;
  days_offset: number;
  channel: MessageChannel;
  template: string;
  notify_manager: boolean;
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
    private readonly supabase: SupabaseService,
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

  /** PostgREST devuelve como máximo 1000 filas por consulta: se pagina hasta agotar. */
  private async fetchAll<T>(
    build: (
      from: number,
      to: number,
    ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  ): Promise<T[]> {
    const all: T[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await build(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      all.push(...(data ?? []));
      if (!data || data.length < PAGE) return all;
    }
  }

  /** Pasa a `overdue` las facturas pendientes cuya fecha ya pasó (día de Caracas). */
  async markOverdue(orgId: string | null, now: Date = new Date()): Promise<number> {
    let q = this.supabase.admin
      .from("invoices")
      .update({ status: "overdue" })
      .eq("status", "pending")
      .lt("due_date", caracasToday(now));
    if (orgId) q = q.eq("org_id", orgId);
    const { data, error } = await q.select("id");
    if (error) throw new Error(`No se pudieron marcar las vencidas: ${error.message}`);
    return data?.length ?? 0;
  }

  /** Contacto para alertas internas: el configurado en la org o, si no, el correo del propietario. */
  private async resolveManager(
    orgId: string,
    org: { manager_email: string | null; manager_phone: string | null },
  ) {
    let email = org.manager_email?.trim() || null;
    if (!email) {
      const { data: owner } = await this.supabase.admin
        .from("organization_members")
        .select("user_id")
        .eq("org_id", orgId)
        .eq("role", "owner")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (owner?.user_id) {
        const { data } = await this.supabase.admin.auth.admin.getUserById(owner.user_id as string);
        email = data.user?.email ?? null;
      }
    }
    return { email, phone: org.manager_phone?.trim() || null };
  }

  /**
   * Evalúa qué recordatorios corresponden hoy a una organización SIN escribir nada.
   * Lo usan la ejecución real y el simulador (dry-run).
   */
  async plan(orgId: string, now: Date = new Date()): Promise<EngineResult & { orgName: string }> {
    const { data: org, error: orgError } = await this.supabase.admin
      .from("organizations")
      .select("name, manager_email, manager_phone")
      .eq("id", orgId)
      .maybeSingle();
    if (orgError || !org) throw new Error(`Organización no encontrada: ${orgId}`);

    const { data: rules, error: rulesError } = await this.supabase.admin
      .from("dunning_rules")
      .select("id, name, days_offset, channel, template, notify_manager")
      .eq("org_id", orgId)
      .eq("active", true);
    if (rulesError) throw new Error(rulesError.message);
    const engineRules: EngineRule[] = ((rules ?? []) as RuleRow[]).map((r) => ({
      id: r.id,
      name: r.name,
      daysOffset: r.days_offset,
      channel: r.channel,
      template: r.template,
      notifyManager: r.notify_manager,
    }));
    if (engineRules.length === 0) return { planned: [], skipped: [], orgName: org.name as string };

    const invoices = await this.fetchAll<InvoiceRow>(
      (from, to) =>
        this.supabase.admin
          .from("invoices")
          .select(
            "id, invoice_number, amount_usd, amount_paid_usd, due_date, status, public_token, debtors(name, whatsapp_phone, email)",
          )
          .eq("org_id", orgId)
          .in("status", ["pending", "overdue"])
          .order("id")
          .range(from, to) as unknown as PromiseLike<{
          data: InvoiceRow[] | null;
          error: { message: string } | null;
        }>,
    );

    const sent = await this.fetchAll<{ invoice_id: string; rule_id: string }>(
      (from, to) =>
        this.supabase.admin
          .from("message_logs")
          .select("invoice_id, rule_id")
          .eq("org_id", orgId)
          .not("rule_id", "is", null)
          .order("id")
          .range(from, to) as unknown as PromiseLike<{
          data: { invoice_id: string; rule_id: string }[] | null;
          error: { message: string } | null;
        }>,
    );

    let rateBs: number | null = null;
    try {
      rateBs = (await this.rates.getCurrent(orgId, now)).rateBs;
    } catch {
      rateBs = null;
    }

    const ctx: EngineContext = {
      today: caracasToday(now),
      orgName: org.name as string,
      appUrl: this.appUrl,
      rateBs,
      manager: await this.resolveManager(
        orgId,
        org as { manager_email: string | null; manager_phone: string | null },
      ),
      alreadySent: new Set(sent.map((s) => sentKey(s.invoice_id, s.rule_id))),
    };

    const engineInvoices: EngineInvoice[] = invoices
      .filter((i) => i.debtors)
      .map((i) => ({
        id: i.id,
        invoiceNumber: i.invoice_number,
        amountUsd: Number(i.amount_usd),
        amountPaidUsd: Number(i.amount_paid_usd),
        dueDate: i.due_date,
        status: i.status,
        publicToken: i.public_token,
        debtor: {
          name: i.debtors!.name,
          whatsappPhone: i.debtors!.whatsapp_phone,
          email: i.debtors!.email,
        },
      }));

    return { ...evaluateDunning(engineInvoices, engineRules, ctx), orgName: org.name as string };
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
    const [invoicesRes, rulesRes] = await Promise.all([
      invoiceIds.length
        ? this.supabase.admin
            .from("invoices")
            .select("id, invoice_number, public_token, debtors(name)")
            .eq("org_id", orgId)
            .in("id", invoiceIds)
        : Promise.resolve({ data: [], error: null }),
      ruleIds.length
        ? this.supabase.admin
            .from("dunning_rules")
            .select("id, name")
            .eq("org_id", orgId)
            .in("id", ruleIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (invoicesRes.error) throw new Error(invoicesRes.error.message);
    if (rulesRes.error) throw new Error(rulesRes.error.message);
    const invoices = new Map(
      (
        (invoicesRes.data ?? []) as unknown as {
          id: string;
          invoice_number: string;
          public_token: string;
          debtors: { name: string } | null;
        }[]
      ).map((i) => [i.id, i]),
    );
    const rules = new Map(
      ((rulesRes.data ?? []) as { id: string; name: string }[]).map((r) => [r.id, r.name]),
    );

    return {
      date: caracasToday(now),
      orgName,
      messages: planned.map((m) => {
        const inv = invoices.get(m.invoiceId);
        return {
          invoiceId: m.invoiceId,
          invoiceNumber: inv?.invoice_number ?? "—",
          debtorName: inv?.debtors?.name ?? "—",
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
        invoiceNumber: invoices.get(k.invoiceId)?.invoice_number ?? "—",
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
    const { data, error } = await this.supabase.admin.rpc("enqueue_messages", {
      p_org: orgId,
      p_rows: rows,
    });
    if (error) throw new Error(`No se pudieron encolar los mensajes: ${error.message}`);
    return Number(data ?? 0);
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
    const { data, error } = await this.supabase.admin.from("organizations").select("id");
    if (error) throw new Error(error.message);
    const orgs: RunSummary[] = [];
    const errors: { orgId: string; error: string }[] = [];
    for (const { id } of data ?? []) {
      try {
        orgs.push(await this.runForOrg(id as string, now));
      } catch (e) {
        this.log.error(`Falló la cobranza de la org ${String(id)}: ${(e as Error).message}`);
        errors.push({ orgId: id as string, error: (e as Error).message });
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
      const { data, error } = await this.supabase.admin.rpc("claim_queued_messages", {
        p_limit: BATCH,
      });
      if (error) throw new Error(`No se pudo leer la cola: ${error.message}`);
      const rows = (data ?? []) as QueuedRow[];
      if (rows.length === 0) break;

      for (const row of rows) {
        if (!orgCache.has(row.org_id)) {
          const { data: org } = await this.supabase.admin
            .from("organizations")
            .select("webhook_url, webhook_secret")
            .eq("id", row.org_id)
            .maybeSingle();
          orgCache.set(row.org_id, {
            webhook_url: (org?.webhook_url as string | null) ?? null,
            webhook_secret: (org?.webhook_secret as string | null) ?? null,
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
        const { error: updError } = await this.supabase.admin
          .from("message_logs")
          .update({ ...update, provider: provider.name })
          .eq("id", row.id);
        if (updError)
          this.log.error(`No se pudo actualizar el mensaje ${row.id}: ${updError.message}`);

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
