import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Cliente Supabase con service role: solo para uso en el servidor, nunca se expone. */
@Injectable()
export class SupabaseService {
  readonly admin: SupabaseClient;

  constructor(config: ConfigService) {
    const url = config.get<string>("SUPABASE_URL");
    const key = config.get<string>("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) {
      throw new Error(
        "Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (ejecuta `pnpm setup:env`).",
      );
    }
    this.admin = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
}
