import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { healthResponseSchema } from "@smart-collections/shared";
import { HealthController } from "./health.controller";

describe("GET /health", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ controllers: [HealthController] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it("responde status ok", async () => {
    const res = await request(app.getHttpServer()).get("/health").expect(200);
    expect(healthResponseSchema.safeParse(res.body).success).toBe(true);
  });
});
