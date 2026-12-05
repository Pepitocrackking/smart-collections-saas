import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SchedulerRegistry } from "@nestjs/schedule";
import { CronJob } from "cron";
import { DunningService } from "./dunning.service";

const TIMEZONE = "America/Caracas";
const DEFAULT_DAILY = "0 8 * * *";

/**
 * Registra los dos trabajos programados:
 *  - diario (`DUNNING_CRON`, por defecto 08:00 hora de Caracas): marca vencidas, evalúa reglas y envía.
 *  - cada 5 minutos: procesa la cola (reintentos con backoff y mensajes reservados que quedaron a medias).
 * `DUNNING_CRON=off` desactiva ambos (p. ej. si un scheduler externo llama a /dunning/run-all).
 */
@Injectable()
export class DunningScheduler implements OnModuleInit {
  private readonly log = new Logger(DunningScheduler.name);

  constructor(
    private readonly dunning: DunningService,
    private readonly registry: SchedulerRegistry,
    private readonly config: ConfigService,
  ) {}

  onModuleInit() {
    const expr = (this.config.get<string>("DUNNING_CRON") ?? DEFAULT_DAILY).trim();
    if (expr.toLowerCase() === "off") {
      this.log.warn("Cobranza automática desactivada (DUNNING_CRON=off).");
      return;
    }
    if (this.config.get<string>("NODE_ENV") === "test") return;

    this.add("dunning-daily", expr, async () => {
      const r = await this.dunning.runAll();
      this.log.log(`Cobranza diaria: ${r.orgs.length} orgs, ${r.errors.length} con error.`);
    });
    this.add("dunning-queue", "*/5 * * * *", async () => {
      const q = await this.dunning.processQueue();
      if (q.sent + q.simulated + q.retrying + q.failed > 0) {
        this.log.log(`Cola: ${JSON.stringify(q)}`);
      }
    });
  }

  private add(name: string, expr: string, job: () => Promise<void>) {
    const cron = new CronJob(
      expr,
      () => {
        job().catch((e: Error) => this.log.error(`Falló ${name}: ${e.message}`));
      },
      null,
      true,
      TIMEZONE,
    );
    this.registry.addCronJob(name, cron);
    this.log.log(`Programado ${name}: "${expr}" (${TIMEZONE})`);
  }
}
