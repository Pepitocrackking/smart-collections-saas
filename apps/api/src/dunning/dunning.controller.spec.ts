import { INestApplication } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { ThrottlerModule } from "@nestjs/throttler";
import request from "supertest";
import { fakeSessionResolver } from "../auth/testing";
import { SessionResolver } from "../auth/session-resolver";
import { DunningController } from "./dunning.controller";
import { DunningService } from "./dunning.service";
import { AuthGuard } from "../auth/auth.guard";

const service = {
  runForOrg: jest.fn().mockResolvedValue({ orgId: "org-1", enqueued: 2 }),
  runAll: jest.fn().mockResolvedValue({ orgs: [], errors: [] }),
  simulate: jest
    .fn()
    .mockResolvedValue({ date: "2026-12-05", orgName: "X", messages: [], skipped: [] }),
};

async function makeApp(
  role: "owner" | "admin" | "viewer",
  secret?: string,
): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 1000 }] })],
    controllers: [DunningController],
    providers: [
      AuthGuard,
      { provide: DunningService, useValue: service },
      { provide: SessionResolver, useValue: fakeSessionResolver(role) },
      {
        provide: ConfigService,
        useValue: new ConfigService(secret ? { CRON_SECRET: secret } : {}),
      },
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe("DunningController", () => {
  beforeEach(() => jest.clearAllMocks());

  it("POST /dunning/run: exige sesión y rol owner/admin, y corre solo la org del usuario", async () => {
    const owner = await makeApp("owner");
    await request(owner.getHttpServer()).post("/dunning/run").expect(401);
    const res = await request(owner.getHttpServer())
      .post("/dunning/run")
      .set("Authorization", "Bearer valido")
      .expect(200);
    expect(res.body).toMatchObject({ enqueued: 2 });
    expect(service.runForOrg).toHaveBeenCalledWith("org-1");
    await owner.close();

    const viewer = await makeApp("viewer");
    await request(viewer.getHttpServer())
      .post("/dunning/run")
      .set("Authorization", "Bearer valido")
      .expect(403);
    expect(service.runForOrg).toHaveBeenCalledTimes(1);
    await viewer.close();
  });

  it("POST /dunning/run-all: solo con X-Cron-Secret correcto; sin configurar → 503", async () => {
    const app = await makeApp("owner", "super-secreto-largo");
    await request(app.getHttpServer()).post("/dunning/run-all").expect(401);
    await request(app.getHttpServer())
      .post("/dunning/run-all")
      .set("X-Cron-Secret", "otro")
      .expect(401);
    await request(app.getHttpServer())
      .post("/dunning/run-all")
      .set("X-Cron-Secret", "super-secreto-largo")
      .expect(200);
    expect(service.runAll).toHaveBeenCalledTimes(1);
    await app.close();

    const sinSecreto = await makeApp("owner");
    await request(sinSecreto.getHttpServer())
      .post("/dunning/run-all")
      .set("X-Cron-Secret", "x")
      .expect(503);
    await sinSecreto.close();
  });

  it("GET /dunning/cron (Vercel Cron): solo con Authorization: Bearer <CRON_SECRET>; sin configurar → 503", async () => {
    service.runAll.mockClear();
    const app = await makeApp("owner", "super-secreto-largo");
    const http = () => request(app.getHttpServer()).get("/dunning/cron");
    await http().expect(401);
    await http().set("Authorization", "super-secreto-largo").expect(401); // sin «Bearer»
    await http().set("Authorization", "Bearer otro").expect(401);
    expect(service.runAll).not.toHaveBeenCalled();
    await http().set("Authorization", "Bearer super-secreto-largo").expect(200);
    expect(service.runAll).toHaveBeenCalledTimes(1);
    await app.close();

    const sinSecreto = await makeApp("owner");
    await request(sinSecreto.getHttpServer())
      .get("/dunning/cron")
      .set("Authorization", "Bearer x")
      .expect(503);
    await sinSecreto.close();
  });

  it("POST /dunning/simulate: owner/admin, valida la fecha y nunca envía", async () => {
    const app = await makeApp("admin");
    const http = () => request(app.getHttpServer()).post("/dunning/simulate");
    await http().expect(401);
    await http().set("Authorization", "Bearer valido").send({}).expect(200);
    expect(service.simulate).toHaveBeenLastCalledWith("org-1", undefined);
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    await http().set("Authorization", "Bearer valido").send({ date: soon }).expect(200);
    expect(service.simulate).toHaveBeenLastCalledWith("org-1", soon);
    for (const bad of ["ayer", "2026-02-31", "2099-01-01", 20261205]) {
      await http().set("Authorization", "Bearer valido").send({ date: bad }).expect(400);
    }
    expect(service.simulate).toHaveBeenCalledTimes(2);
    expect(service.runForOrg).not.toHaveBeenCalled();
    await app.close();

    const viewer = await makeApp("viewer");
    await request(viewer.getHttpServer())
      .post("/dunning/simulate")
      .set("Authorization", "Bearer valido")
      .expect(403);
    await viewer.close();
  });

  it("limita por IP las llamadas a run-all (frena la fuerza bruta del secreto)", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 3 }] })],
      controllers: [DunningController],
      providers: [
        AuthGuard,
        { provide: DunningService, useValue: service },
        { provide: SessionResolver, useValue: fakeSessionResolver("owner") },
        {
          provide: ConfigService,
          useValue: new ConfigService({ CRON_SECRET: "super-secreto-largo" }),
        },
      ],
    }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = await request(app.getHttpServer())
        .post("/dunning/run-all")
        .set("X-Cron-Secret", "mal");
      statuses.push(r.status);
    }
    expect(statuses).toEqual([401, 401, 401, 429, 429]);
    await app.close();
  });
});
