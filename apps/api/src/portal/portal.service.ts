import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import {
  PUBLIC_TOKEN_REGEX,
  daysPastDue,
  effectiveInvoiceStatus,
  usdToBs,
  type CurrentRate,
  RECEIPT_LIMITS,
  createPaymentReportSchema,
  type InvoiceStatus,
  type PaymentReportResponse,
  type PublicInvoiceView,
} from "@smart-collections/shared";
import { caracasToday } from "../exchange-rates/bcv-client";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { SupabaseService } from "../supabase/supabase.service";
import { detectReceipt } from "./receipt-file";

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

export { parseAmount };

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

/** Acepta "1.234,50", "1234.50" o "10,5" (los campos multipart llegan como texto). */
function parseAmount(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return Number.NaN;
  let t = raw.trim().replace(/\s/g, "");
  if (t.includes(",") && t.includes(".")) {
    t =
      t.lastIndexOf(",") > t.lastIndexOf(".")
        ? t.replace(/\./g, "").replace(",", ".")
        : t.replace(/,/g, "");
  } else if (t.includes(",")) {
    t = t.replace(",", ".");
  }
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : Number.NaN;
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

  /**
   * Registra un reporte de pago del cliente anónimo: valida, convierte Bs→USD con la tasa
   * vigente, sube el comprobante (opcional) a Storage privado y guarda todo en una transacción.
   */
  async submitReport(
    token: string,
    body: Record<string, unknown>,
    file: { buffer: Buffer; size: number } | undefined,
    now: Date = new Date(),
  ): Promise<PaymentReportResponse> {
    // Honeypot: los humanos no ven este campo; un bot que lo llena recibe un "éxito" falso
    if (typeof body.website === "string" && body.website.trim() !== "") {
      return { id: randomUUID(), amountUsd: 0, receiptUploaded: false };
    }

    const parsed = createPaymentReportSchema.safeParse({
      method: body.method,
      referenceNumber: body.referenceNumber,
      amountReported: parseAmount(body.amountReported),
      currency: body.currency || "USD",
    });
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message).join(". "));
    }
    const input = parsed.data;

    let receipt: ReturnType<typeof detectReceipt> = null;
    if (file) {
      if (file.size > RECEIPT_LIMITS.maxBytes) {
        throw new BadRequestException("El comprobante supera los 5 MB.");
      }
      receipt = detectReceipt(file.buffer);
      if (!receipt) {
        throw new BadRequestException(
          "El comprobante debe ser una imagen (JPG, PNG, WebP) o un PDF.",
        );
      }
    }

    const inv = await this.findInvoiceByToken(token);

    // Bs → USD con la tasa vigente (la misma que ve el cliente en el portal)
    let rateBs: number | null = null;
    let amountUsd = input.amountReported;
    if (input.currency === "VES") {
      try {
        rateBs = (await this.rates.getCurrent(inv.org_id, now)).rateBs;
      } catch {
        throw new ServiceUnavailableException(
          "No hay tasa de cambio disponible para convertir los bolívares. Reporta el monto en USD.",
        );
      }
      amountUsd = Math.round((input.amountReported / rateBs) * 100) / 100;
      if (amountUsd <= 0) throw new BadRequestException("El monto es demasiado pequeño.");
    }

    let receiptPath: string | null = null;
    if (file && receipt) {
      receiptPath = `${inv.org_id}/${inv.id}/${randomUUID()}.${receipt.ext}`;
      const { error: upError } = await this.supabase.admin.storage
        .from("payment_receipts")
        .upload(receiptPath, file.buffer, { contentType: receipt.mime, upsert: false });
      if (upError) {
        this.log.error(`No se pudo subir el comprobante: ${upError.message}`);
        throw new ServiceUnavailableException(
          "No se pudo guardar el comprobante. Intenta de nuevo.",
        );
      }
    }

    const { data, error } = await this.supabase.admin.rpc("submit_payment_report", {
      p_invoice_id: inv.id,
      p_method: input.method,
      p_reference: input.referenceNumber,
      p_amount_usd: amountUsd,
      p_currency: input.currency,
      p_amount_original: input.amountReported,
      p_rate_bs: rateBs,
      p_receipt_path: receiptPath,
    });

    if (error) {
      // no dejamos comprobantes huérfanos si el reporte no se guardó
      if (receiptPath) {
        await this.supabase.admin.storage.from("payment_receipts").remove([receiptPath]);
      }
      throw this.mapReportError(error.message);
    }
    return { id: data as string, amountUsd, receiptUploaded: receiptPath !== null };
  }

  private mapReportError(message: string): Error {
    if (message.includes("invoice_paid")) {
      return new ConflictException("Esta factura ya está pagada.");
    }
    if (message.includes("duplicate_reference")) {
      return new ConflictException("Ya recibimos un reporte con esa referencia para esta factura.");
    }
    if (message.includes("too_many_pending")) {
      return new ConflictException(
        "Esta factura ya tiene varios reportes en revisión. Espera a que la empresa los revise.",
      );
    }
    if (message.includes("amount_exceeds_balance")) {
      return new UnprocessableEntityException("El monto reportado excede el saldo pendiente.");
    }
    if (message.includes("invoice_not_found")) return new NotFoundException("Enlace no válido.");
    this.log.error(`submit_payment_report falló: ${message}`);
    return new ServiceUnavailableException("No se pudo registrar el reporte. Intenta de nuevo.");
  }
}
