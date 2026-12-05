import { rateOverrideSchema, usdToBs } from "./exchange-rates";

describe("tasa de cambio", () => {
  it("convierte USD a Bs con 2 decimales", () => {
    expect(usdToBs(100, 36.5)).toBe(3650);
    expect(usdToBs(10.5, 36.1234)).toBe(379.3);
  });
  it("valida el override manual", () => {
    expect(rateOverrideSchema.safeParse({ rateBs: 40 }).success).toBe(true);
    expect(rateOverrideSchema.safeParse({ rateBs: 0 }).success).toBe(false);
    expect(rateOverrideSchema.safeParse({ rateBs: "40" }).success).toBe(false);
  });
});
