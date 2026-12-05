import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { MessageChannel } from "@smart-collections/shared";
import type { MessageProvider } from "./message-provider";
import { buildProvider } from "./provider-factory";

/** Resuelve qué proveedor atiende cada canal (según variables de entorno). */
@Injectable()
export class MessagingService {
  private readonly providers: Record<MessageChannel, MessageProvider>;

  constructor(config: ConfigService) {
    const env = {
      MESSAGING_WHATSAPP_PROVIDER: config.get<string>("MESSAGING_WHATSAPP_PROVIDER"),
      MESSAGING_EMAIL_PROVIDER: config.get<string>("MESSAGING_EMAIL_PROVIDER"),
      EVOLUTION_API_URL: config.get<string>("EVOLUTION_API_URL"),
      EVOLUTION_API_KEY: config.get<string>("EVOLUTION_API_KEY"),
      EVOLUTION_INSTANCE: config.get<string>("EVOLUTION_INSTANCE"),
      RESEND_API_KEY: config.get<string>("RESEND_API_KEY"),
      RESEND_FROM: config.get<string>("RESEND_FROM"),
      ALLOW_PRIVATE_WEBHOOKS: config.get<string>("ALLOW_PRIVATE_WEBHOOKS"),
    };
    this.providers = {
      whatsapp: buildProvider("whatsapp", env),
      email: buildProvider("email", env),
    };
    const log = new Logger(MessagingService.name);
    log.log(
      `Proveedores: WhatsApp=${this.providers.whatsapp.name}, correo=${this.providers.email.name}`,
    );
  }

  providerFor(channel: MessageChannel): MessageProvider {
    return this.providers[channel];
  }
}
