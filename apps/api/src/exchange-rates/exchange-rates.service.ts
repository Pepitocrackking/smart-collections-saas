import { Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron } from "@nestjs/schedule";
import type { CurrentRate, ExchangeRateSource } from "@smart-collections/shared";
import { and, desc, eq, exchange_rates, isNull, lte, pgError } from "@smart-collections/db";
import { DbService } from "../db/db.service";
import { BcvRateError, caracasToday, fetchBcvRate } from "./bcv-client";

const DEFAULT_BCV_URL = "https://ve.dolarapi.com/v1/dolares/oficial";

interface RateRow {
  rate_bs: number | string;
  rate_date: string;
  source: string;
}

function toCurrent(row: RateRow, stale: boolean): CurrentRate {
  return {
    rateBs: Number(row.rate_bs),
    rateDate: row.rate_date,
    source: row.source as ExchangeRateSource,
    stale,
  };
}

@Injectable()
export class ExchangeRatesService {
  private readonly log = new Logger(ExchangeRatesService.name);

  constructor(
    private readonly dbs: DbService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.dbs.db.admin;
  }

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

    const [existing] = await this.db
      .select({ id: exchange_rates.id })
      .from(exchange_rates)
      .where(and(isNull(exchange_rates.org_id), eq(exchange_rates.rate_date, today)))
      .limit(1);

    if (existing) {
      await this.db
        .update(exchange_rates)
        .set({ rate_bs: rate, source: "bcv" })
        .where(eq(exchange_rates.id, existing.id));
    } else {
      try {
        await this.db
          .insert(exchange_rates)
          .values({ org_id: null, rate_date: today, rate_bs: rate, source: "bcv" });
      } catch (e) {
        // 23505 = otra instancia insertó la misma tasa a la vez: no es un fallo
        if (pgError(e)?.code !== "23505") throw e;
      }
    }
    return { rateBs: rate, rateDate: today, source: "bcv", stale: false };
  }

  /**
   * Tasa vigente para una organización: override manual de hoy > tasa BCV de hoy >
   * última tasa BCV conocida (marcada `stale`). Si no hay hoy, intenta refrescar al vuelo.
   */
  async getCurrent(orgId: string, now: Date = new Date()): Promise<CurrentRate> {
    const today = caracasToday(now);
    const cols = {
      rate_bs: exchange_rates.rate_bs,
      rate_date: exchange_rates.rate_date,
      source: exchange_rates.source,
    };

    let override: RateRow | undefined;
    try {
      [override] = await this.db
        .select(cols)
        .from(exchange_rates)
        .where(and(eq(exchange_rates.org_id, orgId), eq(exchange_rates.rate_date, today)))
        .limit(1);
    } catch {
      throw new ServiceUnavailableException("No se pudo leer la tasa de cambio.");
    }
    if (override) return toCurrent(override, false);

    const [todayRow] = await this.db
      .select(cols)
      .from(exchange_rates)
      .where(and(isNull(exchange_rates.org_id), eq(exchange_rates.rate_date, today)))
      .limit(1);
    if (todayRow) return toCurrent(todayRow, false);

    try {
      return await this.refreshGlobalRate(now);
    } catch (e) {
      if (e instanceof BcvRateError) this.log.warn(e.message);
      else this.log.error(`Error guardando la tasa BCV: ${(e as Error).message}`);
    }

    const [last] = await this.db
      .select(cols)
      .from(exchange_rates)
      .where(and(isNull(exchange_rates.org_id), lte(exchange_rates.rate_date, today)))
      .orderBy(desc(exchange_rates.rate_date))
      .limit(1);
    if (last) return toCurrent(last, true);

    throw new ServiceUnavailableException(
      "No hay tasa de cambio disponible. Un administrador puede fijarla manualmente.",
    );
  }

  /** Fija la tasa manual de hoy para la organización (reemplaza la anterior de hoy). */
  async setOverride(orgId: string, rateBs: number, now: Date = new Date()): Promise<CurrentRate> {
    const today = caracasToday(now);
    const rate = Math.round(rateBs * 10_000) / 10_000;
    try {
      await this.db.transaction(async (tx) => {
        await tx
          .delete(exchange_rates)
          .where(and(eq(exchange_rates.org_id, orgId), eq(exchange_rates.rate_date, today)));
        await tx
          .insert(exchange_rates)
          .values({ org_id: orgId, rate_date: today, rate_bs: rate, source: "manual" });
      });
    } catch {
      throw new ServiceUnavailableException("No se pudo guardar la tasa manual.");
    }
    return { rateBs: rate, rateDate: today, source: "manual", stale: false };
  }

  /** Quita el override de hoy: vuelve a regir la tasa BCV. */
  async clearOverride(orgId: string, now: Date = new Date()): Promise<CurrentRate> {
    try {
      await this.db
        .delete(exchange_rates)
        .where(
          and(eq(exchange_rates.org_id, orgId), eq(exchange_rates.rate_date, caracasToday(now))),
        );
    } catch {
      throw new ServiceUnavailableException("No se pudo quitar la tasa manual.");
    }
    return this.getCurrent(orgId, now);
  }
}
