import { Logger } from "@nestjs/common";
import type { MessageProvider, OutboundMessage, SendResult } from "./message-provider";

/**
 * Proveedor por defecto: no envía nada, solo deja constancia (log + estado `simulated`).
 * Permite demostrar y probar todo el flujo sin cuentas de WhatsApp ni de correo.
 */
export class SimulatedProvider implements MessageProvider {
  readonly name = "simulated";
  private readonly log = new Logger("SimulatedProvider");

  send(message: OutboundMessage): Promise<SendResult> {
    this.log.log(`[${message.channel}] → ${message.to}: ${message.body.slice(0, 80)}`);
    return Promise.resolve({ ok: true, simulated: true, providerMessageId: `sim-${message.id}` });
  }
}
