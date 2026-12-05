import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { SupabaseService } from "../supabase/supabase.service";
import { ExchangeRatesModule } from "./exchange-rates.module";
import { ExchangeRatesService } from "./exchange-rates.service";

function fakeSupabase(role: "owner" | "admin" | "viewer") {
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: () => Promise.resolve({ data: { org_id: "org-1", role }, error: null }),
  };
  return {
    admin: {
      auth: {
        getUser: (t: string) =>
          Promise.resolve(
            t === "valido"
              ? { data: { user: { id: "u1" } }, error: null }
              : { data: { user: null }, error: { message: "bad" } },
          ),
      },
      from: () => query,
    },
  };
}

const rate = { rateBs: 40, rateDate: "2026-12-05", source: "bcv", stale: false };
const service = {
  getCurrent: jest.fn().mockResolvedValue(rate),
  setOverride: jest.fn().mockResolvedValue({ ...rate, rateBs: 55, source: "manual" }),
  clearOverride: jest.fn().mockResolvedValue(rate),
};

async function makeApp(role: "owner" | "admin" | "viewer"): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [ExchangeRatesModule] })
    .useMocker((token) => {
      if (token === SupabaseService) return fakeSupabase(role);
      if (token === ExchangeRatesService) return service;
      return undefined;
    })
    .overrideProvider(ExchangeRatesService)
    .useValue(service)
    .compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe("ExchangeRatesController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("exige sesión", async () => {
    const app = await makeApp("owner");
    await request(app.getHttpServer()).get("/exchange-rates/current").expect(401);
    await app.close();
  });

  it("devuelve la tasa vigente de la org del usuario", async () => {
    const app = await makeApp("viewer");
    const res = await request(app.getHttpServer())
      .get("/exchange-rates/current")
      .set("Authorization", "Bearer valido")
      .expect(200);
    expect(res.body).toEqual(rate);
    expect(service.getCurrent).toHaveBeenCalledWith("org-1");
    await app.close();
  });

  it("owner/admin fijan el override; viewer recibe 403; body inválido 400", async () => {
    const owner = await makeApp("owner");
    await request(owner.getHttpServer())
      .put("/exchange-rates/override")
      .set("Authorization", "Bearer valido")
      .send({ rateBs: 55 })
      .expect(200);
    expect(service.setOverride).toHaveBeenCalledWith("org-1", 55);
    await request(owner.getHttpServer())
      .put("/exchange-rates/override")
      .set("Authorization", "Bearer valido")
      .send({ rateBs: -1 })
      .expect(400);
    await owner.close();

    const viewer = await makeApp("viewer");
    await request(viewer.getHttpServer())
      .put("/exchange-rates/override")
      .set("Authorization", "Bearer valido")
      .send({ rateBs: 55 })
      .expect(403);
    await request(viewer.getHttpServer())
      .delete("/exchange-rates/override")
      .set("Authorization", "Bearer valido")
      .expect(403);
    await viewer.close();
  });
});
