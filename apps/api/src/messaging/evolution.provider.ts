import {
  httpFailure,
  networkFailure,
  readDetail,
  type MessageProvider,
  type OutboundMessage,
  type SendResult,
} from "./message-provider";

import { doFetch, type FetchResponse } from "../fetch-response";
export interface EvolutionConfig {
  baseUrl: string;
  apiKey: string;
  instance: string;
}

/** WhatsApp vía Evolution API v2 (`POST /message/sendText/{instance}`). */
export class EvolutionApiProvider implements MessageProvider {
  readonly name = "evolution";

  constructor(
    private readonly config: EvolutionConfig,
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly timeoutMs = 15_000,
  ) {}

  async send(message: OutboundMessage): Promise<SendResult> {
    // Evolution espera solo dígitos con código de país (sin "+")
    const number = message.to.replace(/\D/g, "");
    if (number.length < 7) {
      return { ok: false, retryable: false, error: `Teléfono inválido: ${message.to}` };
    }
    const url = `${this.config.baseUrl.replace(/\/$/, "")}/message/sendText/${encodeURIComponent(this.config.instance)}`;
    let res: FetchResponse;
    try {
      res = await doFetch(this.fetchImpl, url, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: this.config.apiKey },
        body: JSON.stringify({ number, text: message.body }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) {
      return networkFailure("Evolution API", e);
    }
    if (!res.ok) return httpFailure("Evolution API", res.status, await readDetail(res));

    const json = (await res.json().catch(() => ({}))) as { key?: { id?: string } };
    return { ok: true, providerMessageId: json.key?.id };
  }
}
