import { BACKOFF_MINUTES, MAX_ATTEMPTS, backoffMs, decideOutcome } from "./queue";

const NOW = new Date("2026-12-05T12:00:00.000Z");

describe("backoff", () => {
  it("espera 1, 5 y 30 minutos y no crece más", () => {
    expect(BACKOFF_MINUTES).toEqual([1, 5, 30]);
    expect(backoffMs(1)).toBe(60_000);
    expect(backoffMs(2)).toBe(300_000);
    expect(backoffMs(3)).toBe(1_800_000);
    expect(backoffMs(9)).toBe(1_800_000);
    expect(backoffMs(0)).toBe(60_000);
  });
});

describe("decideOutcome", () => {
  it("éxito real → sent; simulado → simulated", () => {
    expect(decideOutcome({ ok: true, providerMessageId: "X" }, 1, NOW)).toEqual({
      status: "sent",
      sent_at: NOW.toISOString(),
      error: null,
      provider_message_id: "X",
    });
    expect(decideOutcome({ ok: true, simulated: true }, 1, NOW)).toMatchObject({
      status: "simulated",
      provider_message_id: null,
    });
  });

  it("fallo transitorio → vuelve a la cola con backoff", () => {
    const out = decideOutcome({ ok: false, retryable: true, error: "503" }, 2, NOW);
    expect(out).toEqual({
      status: "queued",
      next_attempt_at: "2026-12-05T12:05:00.000Z",
      error: "503",
    });
  });

  it("agota los intentos → failed con el motivo", () => {
    const out = decideOutcome({ ok: false, retryable: true, error: "503" }, MAX_ATTEMPTS, NOW);
    expect(out.status).toBe("failed");
    expect((out as { error: string }).error).toContain("se agotaron los 4 intentos");
  });

  it("fallo definitivo → failed al primer intento, sin reintentar", () => {
    expect(
      decideOutcome({ ok: false, retryable: false, error: "Teléfono inválido" }, 1, NOW),
    ).toEqual({
      status: "failed",
      error: "Teléfono inválido",
    });
  });

  it("recorta errores larguísimos", () => {
    const out = decideOutcome({ ok: false, retryable: false, error: "x".repeat(2000) }, 1, NOW);
    expect((out as { error: string }).error).toHaveLength(500);
  });

  it("simulación completa: 4 fallos transitorios seguidos terminan en failed", () => {
    const states: string[] = [];
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      states.push(
        decideOutcome({ ok: false, retryable: true, error: "boom" }, attempt, NOW).status,
      );
    }
    expect(states).toEqual(["queued", "queued", "queued", "failed"]);
  });
});
