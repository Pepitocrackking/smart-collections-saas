import { Injectable, OnApplicationShutdown } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createDb, type Db } from "@smart-collections/db";

/**
 * Conexión a Postgres (Neon o local) con el rol propietario: `db.admin` salta RLS (equivale al antiguo
 * service role) y `db.withUser(id, fn)` ejecuta como un usuario con RLS.
 */
@Injectable()
export class DbService implements OnApplicationShutdown {
  readonly db: Db;

  constructor(config: ConfigService) {
    const url = config.get<string>("DATABASE_URL");
    if (!url) throw new Error("Falta DATABASE_URL (ver .env.example).");
    this.db = createDb({ url, max: Number(config.get("DATABASE_POOL_MAX") ?? 10) });
  }

  async onApplicationShutdown() {
    await this.db.close();
  }
}
