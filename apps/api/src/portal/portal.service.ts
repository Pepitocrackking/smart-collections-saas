import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  PUBLIC_TOKEN_REGEX,
  daysPastDue,
  effectiveInvoiceStatus,
  usdToBs,
  type CurrentRate,
  type InvoiceStatus,
  type PublicInvoiceView,
} from "@smart-collections/shared";
import { caracasToday } from "../exchange-rates/bcv-client";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { SupabaseService } from "../supabase/supabase.service";

type Methods = PublicInvoiceView["paymentMethods"];

/** Deja solo los campos de texto conocidos de cada método (el JSON de la BD es libre). */
function pickStrings<K extends string>(raw: unknown, keys: readonly K[]) {
  if (!raw || typeof raw !== "object") return undefined;
  const src = raw as Record<string, unknown>;
  const out: Partial<Record<K, string>> = {};
  for (const k of keys) {
    const v = src[k];
    if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, 200);
  }
  return Object.keys(out).length ? out : undefined;
}

export function sanitizePaymentMethods(raw: unknown): Methods {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const methods: Methods = {};
  const zelle = pickStrings(src.zelle, ["email", "titular"] as const);
  const pagoMovil = pickStrings(src.pago_movil, ["banco", "telefono", "cedula_rif"] as const);
  const transferencia = pickStrings(src.transferencia, [
    "banco",
    "cuenta",
    "titular",
    "rif",
  ] as const);
  if (zelle) methods.zelle = zelle;
  if (pagoMovil) methods.pago_movil = pagoMovil;
  if (transferencia) methods.transferencia = transferencia;
  return methods;
}

interface InvoiceRow {
  org_id: string;
  invoice_number: string;
  amount_usd: number | string;
  amount_paid_usd: number | string;
  due_date: string;
  status: InvoiceStatus;
  debtors: { name: string } | null;
  organizations: { name: string; payment_methods_info: unknown } | null;
}

@Injectable()
export class PortalService {
  private readonly log = new Logger(PortalService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly rates: ExchangeRatesService,
  ) {}

  /** Busca la factura por token. Respuesta idéntica (404) para token mal formado o inexistente. */
  async findInvoiceByToken(token: string) {
    if (!PUBLIC_TOKEN_REGEX.test(token)) throw new NotFoundException("Enlace no válido.");
    const { data, error } = await this.supabase.admin
      .from("invoices")
      .select(
        "id, org_id, invoice_number, amount_usd, amount_paid_usd, due_date, status, debtors(name), organizations(name, payment_methods_info)",
      )
      .eq("public_token", token)
      .maybeSingle();
    if (error) {
      this.log.error(`Error consultando factura por token: ${error.message}`);
      throw new NotFoundException("Enlace no válido.");
    }
    if (!data) throw new NotFoundException("Enlace no válido.");
    return data as unknown as InvoiceRow & { id: string };
  }

  async getView(token: string, now: Date = new Date()): Promise<PublicInvoiceView> {
    const inv = await this.findInvoiceByToken(token);
    const amountUsd = Number(inv.amount_usd);
    const amountPaidUsd = Number(inv.amount_paid_usd);
    const balanceUsd = Math.max(0, Math.round((amountUsd - amountPaidUsd) * 100) / 100);
    const today = caracasToday(now);

    let rate: CurrentRate | null = null;
    try {
      rate = await this.rates.getCurrent(inv.org_id, now);
    } catch {
      rate = null; // sin tasa se muestra solo USD
    }

    return {
      organizationName: inv.organizations?.name ?? "",
      debtorName: inv.debtors?.name ?? "",
      invoiceNumber: inv.invoice_number,
      amountUsd,
      amountPaidUsd,
      balanceUsd,
      dueDate: inv.due_date,
      status: effectiveInvoiceStatus(inv.status, inv.due_date, today),
      daysPastDue: daysPastDue(inv.due_date, today),
      paymentMethods: sanitizePaymentMethods(inv.organizations?.payment_methods_info),
      rate,
      balanceBs: rate ? usdToBs(balanceUsd, rate.rateBs) : null,
    };
  }
}
