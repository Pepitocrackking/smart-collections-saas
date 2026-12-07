import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Inject,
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
import { debtors, eq, invoices, organizations, pgError, sql } from "@smart-collections/db";
import { caracasToday } from "../exchange-rates/bcv-client";
import { ExchangeRatesService } from "../exchange-rates/exchange-rates.service";
import { DbService } from "../db/db.service";
import { RECEIPT_STORAGE, type ReceiptStorage } from "../storage/storage.module";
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
  id: string;
  org_id: string;
  invoice_number: string;
  amount_usd: number | string;
  amount_paid_usd: number | string;
  due_date: string;
  status: InvoiceStatus;
  debtor_name: string | null;
  org_name: string | null;
  payment_methods_info: unknown;
}

@Injectable()
export class PortalService {
  private readonly log = new Logger(PortalService.name);

  constructor(
    private readonly dbs: DbService,
    private readonly rates: ExchangeRatesService,
    @Inject(RECEIPT_STORAGE) private readonly storage: ReceiptStorage,
  ) {}

  /** Busca la factura por token. Respuesta idéntica (404) para token mal formado o inexistente. */
  async findInvoiceByToken(token: string) {
    if (!PUBLIC_TOKEN_REGEX.test(token)) throw new NotFoundException("Enlace no válido.");
    let row: InvoiceRow | undefined;
    try {
      [row] = (await this.dbs.db.admin
        .select({
          id: invoices.id,
          org_id: invoices.org_id,
          invoice_number: invoices.invoice_number,
          amount_usd: invoices.amount_usd,
          amount_paid_usd: invoices.amount_paid_usd,
          due_date: invoices.due_date,
          status: invoices.status,
          debtor_name: debtors.name,
          org_name: organizations.name,
          payment_methods_info: organizations.payment_methods_info,
        })
        .from(invoices)
        .leftJoin(debtors, eq(debtors.id, invoices.debtor_id))
        .leftJoin(organizations, eq(organizations.id, invoices.org_id))
        .where(eq(invoices.public_token, token))
        .limit(1)) as unknown as InvoiceRow[];
    } catch (e) {
      this.log.error(`Error consultando factura por token: ${(e as Error).message}`);
      throw new NotFoundException("Enlace no válido.");
    }
    if (!row) throw new NotFoundException("Enlace no válido.");
    return row;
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
      organizationName: inv.org_name ?? "",
      debtorName: inv.debtor_name ?? "",
      invoiceNumber: inv.invoice_number,
      amountUsd,
      amountPaidUsd,
      balanceUsd,
      dueDate: inv.due_date,
      status: effectiveInvoiceStatus(inv.status, inv.due_date, today),
      daysPastDue: daysPastDue(inv.due_date, today),
      paymentMethods: sanitizePaymentMethods(inv.payment_methods_info),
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
        throw new BadRequestException("El comprobante supera los 4 MB.");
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
      try {
        await this.storage.put(receiptPath, file.buffer, receipt.mime);
      } catch (e) {
        this.log.error(`No se pudo subir el comprobante: ${(e as Error).message}`);
        throw new ServiceUnavailableException(
          "No se pudo guardar el comprobante. Intenta de nuevo.",
        );
      }
    }

    let reportId: string;
    try {
      const res = await this.dbs.db.admin.execute(sql`select public.submit_payment_report(
        ${inv.id}::uuid, ${input.method}::text, ${input.referenceNumber}::text, ${amountUsd}::numeric,
        ${input.currency}::text, ${input.amountReported}::numeric, ${rateBs}::numeric,
        ${receiptPath}::text) as id`);
      reportId = String(res.rows[0]?.id);
    } catch (e) {
      // no dejamos comprobantes huérfanos si el reporte no se guardó
      if (receiptPath) {
        await this.storage.remove(receiptPath).catch((err: Error) => {
          this.log.warn(`No se pudo borrar el comprobante huérfano: ${err.message}`);
        });
      }
      throw this.mapReportError(pgError(e)?.message ?? (e as Error).message);
    }
    return { id: reportId, amountUsd, receiptUploaded: receiptPath !== null };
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
