import {
  authLimits,
  checkRateLimits,
  createMemoryRateLimitStore,
  formatRetryAfter,
} from "./rate-limit";

describe("checkRateLimits", () => {
  it("permite hasta el máximo y bloquea el siguiente con el tiempo restante", async () => {
    let t = 1_000_000;
    const store = createMemoryRateLimitStore(() => t);
    const rule = [{ key: "login:a", max: 3, windowSec: 60 }];
    for (let i = 0; i < 3; i++)
      expect(await checkRateLimits(store, rule)).toEqual({ allowed: true });
    t += 20_000;
    expect(await checkRateLimits(store, rule)).toEqual({ allowed: false, retryAfterSec: 40 });
  });

  it("la ventana se reinicia sola", async () => {
    let t = 0;
    const store = createMemoryRateLimitStore(() => t);
    const rule = [{ key: "k", max: 1, windowSec: 10 }];
    await checkRateLimits(store, rule);
    expect((await checkRateLimits(store, rule)).allowed).toBe(false);
    t += 10_000;
    expect(await checkRateLimits(store, rule)).toEqual({ allowed: true });
  });

  it("cualquier regla excedida bloquea; devuelve la espera mayor; claves independientes", async () => {
    const t = 0;
    const store = createMemoryRateLimitStore(() => t);
    const rules = [
      { key: "ip:1", max: 100, windowSec: 600 },
      { key: "email:x", max: 1, windowSec: 300 },
    ];
    await checkRateLimits(store, rules);
    expect(await checkRateLimits(store, rules)).toEqual({ allowed: false, retryAfterSec: 300 });
    // otro correo desde la misma IP no está bloqueado
    expect(
      await checkRateLimits(store, [
        { key: "ip:1", max: 100, windowSec: 600 },
        { key: "email:y", max: 1, windowSec: 300 },
      ]),
    ).toEqual({ allowed: true });
  });

  it("reset borra el contador", async () => {
    const store = createMemoryRateLimitStore(() => 0);
    const rule = [{ key: "k", max: 1, windowSec: 60 }];
    await checkRateLimits(store, rule);
    await store.reset("k");
    expect(await checkRateLimits(store, rule)).toEqual({ allowed: true });
  });
});

describe("authLimits", () => {
  it("el factor solo escala los límites por IP", () => {
    const base = authLimits();
    const big = authLimits(1000);
    expect(big.loginIp.max).toBe(base.loginIp.max * 1000);
    expect(big.loginEmail).toEqual(base.loginEmail);
    expect(big.forgotEmail).toEqual(base.forgotEmail);
    expect(authLimits(NaN)).toEqual(base);
    expect(authLimits(0)).toEqual(base);
  });
});

describe("formatRetryAfter", () => {
  it("segundos y minutos", () => {
    expect(formatRetryAfter(30)).toBe("30 segundos");
    expect(formatRetryAfter(60)).toBe("1 minuto");
    expect(formatRetryAfter(61)).toBe("2 minutos");
  });
});
