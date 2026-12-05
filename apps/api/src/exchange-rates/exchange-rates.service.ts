import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron } from "@nestjs/schedule";
import type { CurrentRate, ExchangeRateSource } from "@smart-collections/shared";
import { SupabaseService } from "../supabase/supabase.service";
import { BcvRateError, caracasToday, fetchBcvRate } from "./bcv-client";

const DEFAULT_BCV_URL = "https://ve.dolarapi.com/v1/dolares/oficial";

interface RateRow {
  rate_bs: number | string;
  rate_date: string;
  source: ExchangeRateSource;
}

function toCurrent(row: RateRow, stale: boolean): CurrentRate {
  return {
    rateBs: Number(row.rate_bs),
    rateDate: row.rate_date,
    source: row.source,
    stale,
  };
}

@Injectable()
export class ExchangeRatesService {
  private readonly log = new Logger(ExchangeRatesService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: ConfigService,
  ) {}

  /** Se puede sustituir en tests. */
  fetchImpl: typeof fetch = (...args) => fetch(...args);

  /** Refresca la tasa BCV global dos veces al día (hora de Caracas). */
  @Cron("0 6,13 * * *", { timeZone: "America/Caracas" })
  async refreshCron(): Promise<void> {
    try {
      const row = await this.refreshGlobalRate();
      this.log.log(`Tasa BCV ${row.rateDate}: ${row.rateBs} Bs/USD`);
    } catch (e) {
      this.log.warn(`No se pudo refrescar la tasa BCV: ${(e as Error).message}`);
    }
  }

  /** Consulta la API externa y guarda (o actualiza) la tasa global de hoy. */
  async refreshGlobalRate(now: Date = new Date()): Promise<CurrentRate> {
    const url = this.config.get<string>("BCV_RATE_API_URL") || DEFAULT_BCV_URL;
    const rate = await fetchBcvRate(url, this.fetchImpl);
    const today = caracasToday(now);

    const { data: existing, error: selError } = await this.supabase.admin
      .from("exchange_rates")
      .select("id")
      .is("org_id", null)
      .eq("rate_date", today)
      .maybeSingle();
    if (selError) throw new Error(selError.message);

    if (existing) {
      const { error } = await this.supabase.admin
        .from("exchange_rates")
        .update({ rate_bs: rate, source: "bcv" })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await this.supabase.admin
        .from("exchange_rates")
        .insert({ org_id: null, rate_date: today, rate_bs: rate, source: "bcv" });
      // 23505 = otra instancia insertó la misma tasa a la vez: no es un fallo
      if (error && error.code !== "23505") throw new Error(error.message);
    }
    return { rateBs: rate, rateDate: today, source: "bcv", stale: false };
  }

  /**
   * Tasa vigente para una organización: override manual de hoy > tasa BCV de hoy >
   * última tasa BCV conocida (marcada `stale`). Si no hay hoy, intenta refrescar al vuelo.
   */
  async getCurrent(orgId: string, now: Date = new Date()): Promise<CurrentRate> {
    const today = caracasToday(now);

    const { data: override, error: ovError } = await this.supabase.admin
      .from("exchange_rates")
      .select("rate_bs, rate_date, source")
      .eq("org_id", orgId)
      .eq("rate_date", today)
      .maybeSingle();
    if (ovError) throw new ServiceUnavailableException("No se pudo leer la tasa de cambio.");
    if (override) return toCurrent(override as RateRow, false);

    const { data: todayRow } = await this.supabase.admin
      .from("exchange_rates")
      .select("rate_bs, rate_date, source")
      .is("org_id", null)
      .eq("rate_date", today)
      .maybeSingle();
    if (todayRow) return toCurrent(todayRow as RateRow, false);

    try {
      return await this.refreshGlobalRate(now);
    } catch (e) {
      if (e instanceof BcvRateError) this.log.warn(e.message);
      else this.log.error(`Error guardando la tasa BCV: ${(e as Error).message}`);
    }

    const { data: last } = await this.supabase.admin
      .from("exchange_rates")
      .select("rate_bs, rate_date, source")
      .is("org_id", null)
      .lte("rate_date", today)
      .order("rate_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (last) return toCurrent(last as RateRow, true);

    throw new ServiceUnavailableException(
      "No hay tasa de cambio disponible. Un administrador puede fijarla manualmente.",
    );
  }

  /** Fija la tasa manual de hoy para la organización (reemplaza la anterior de hoy). */
  async setOverride(orgId: string, rateBs: number, now: Date = new Date()): Promise<CurrentRate> {
    const today = caracasToday(now);
    const rate = Math.round(rateBs * 10_000) / 10_000;
    const { error: delError } = await this.supabase.admin
      .from("exchange_rates")
      .delete()
      .eq("org_id", orgId)
      .eq("rate_date", today);
    if (delError) throw new ServiceUnavailableException("No se pudo guardar la tasa manual.");
    const { error } = await this.supabase.admin
      .from("exchange_rates")
      .insert({ org_id: orgId, rate_date: today, rate_bs: rate, source: "manual" });
    if (error) throw new ServiceUnavailableException("No se pudo guardar la tasa manual.");
    return { rateBs: rate, rateDate: today, source: "manual", stale: false };
  }

  /** Quita el override de hoy: vuelve a regir la tasa BCV. */
  async clearOverride(orgId: string, now: Date = new Date()): Promise<CurrentRate> {
    const { error } = await this.supabase.admin
      .from("exchange_rates")
      .delete()
      .eq("org_id", orgId)
      .eq("rate_date", caracasToday(now));
    if (error) throw new ServiceUnavailableException("No se pudo quitar la tasa manual.");
    return this.getCurrent(orgId, now);
  }
}
