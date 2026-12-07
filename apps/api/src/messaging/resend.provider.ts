import {
  httpFailure,
  networkFailure,
  readDetail,
  type MessageProvider,
  type OutboundMessage,
  type SendResult,
} from "./message-provider";

import { doFetch, type FetchResponse } from "../fetch-response";
export interface ResendConfig {
  apiKey: string;
  from: string;
  baseUrl?: string;
}

/** Correo vía Resend (`POST /emails`). */
export class ResendProvider implements MessageProvider {
  readonly name = "resend";

  constructor(
    private readonly config: ResendConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 15_000,
  ) {}

  async send(message: OutboundMessage): Promise<SendResult> {
    let res: FetchResponse;
    try {
      res = await doFetch(
        this.fetchImpl,
        `${this.config.baseUrl ?? "https://api.resend.com"}/emails`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${this.config.apiKey}`,
            // el mismo mensaje reintentado no se envía dos veces
            "idempotency-key": message.id,
          },
          body: JSON.stringify({
            from: this.config.from,
            to: [message.to],
            subject: message.subject,
            text: message.body,
          }),
          signal: AbortSignal.timeout(this.timeoutMs),
        },
      );
    } catch (e) {
      return networkFailure("Resend", e);
    }
    if (!res.ok) return httpFailure("Resend", res.status, await readDetail(res));

    const json = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: true, providerMessageId: json.id };
  }
}
