import { signWebhook } from "./webhook-signature";
import { checkOutboundUrl } from "./url-guard";
import {
  httpFailure,
  networkFailure,
  readDetail,
  type MessageProvider,
  type OutboundMessage,
  type SendResult,
} from "./message-provider";

import { doFetch, type FetchResponse } from "../fetch-response";
/**
 * Adaptador opcional: en vez de enviar el mensaje, avisa a un sistema externo (n8n, Make, Zapier…)
 * con un POST firmado (HMAC-SHA256) al webhook de la organización. Ese sistema se encarga de enviarlo.
 *
 * Cabeceras: `X-Timestamp` (segundos), `X-Signature: sha256=<hex>` sobre `"{timestamp}.{cuerpo}"`.
 */
export class WebhookProvider implements MessageProvider {
  readonly name = "webhook";

  constructor(
    private readonly options: { allowPrivate: boolean } = { allowPrivate: false },
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 15_000,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async send(message: OutboundMessage): Promise<SendResult> {
    const { webhookUrl, webhookSecret } = message.context;
    if (!webhookUrl || !webhookSecret) {
      return {
        ok: false,
        retryable: false,
        error: "La organización no tiene webhook ni secreto configurados.",
      };
    }
    const blocked = await checkOutboundUrl(webhookUrl, this.options);
    if (blocked) return { ok: false, retryable: false, error: blocked };

    const timestamp = String(Math.floor(this.now().getTime() / 1000));
    const body = JSON.stringify({
      event: "reminder.send",
      id: message.id,
      channel: message.channel,
      to: message.to,
      subject: message.subject,
      body: message.body,
      isManagerAlert: message.context.isManagerAlert,
      orgId: message.context.orgId,
      invoiceId: message.context.invoiceId,
      ruleId: message.context.ruleId,
    });

    let res: FetchResponse;
    try {
      res = await doFetch(this.fetchImpl, webhookUrl, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-timestamp": timestamp,
          "x-signature": signWebhook(webhookSecret, timestamp, body),
        },
        body,
        redirect: "manual", // una redirección podría llevar a una red interna
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) {
      return networkFailure("el webhook", e);
    }
    if (res.status >= 300 && res.status < 400) {
      return { ok: false, retryable: false, error: "El webhook respondió con una redirección." };
    }
    if (!res.ok) return httpFailure("El webhook", res.status, await readDetail(res));
    return { ok: true, providerMessageId: message.id };
  }
}
