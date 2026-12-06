import { Controller, Get, UseGuards, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import Redis from "ioredis";
import request from "supertest";
import { RedisThrottlerStorage, getThrottlerStorage } from "./redis-throttler-storage";

// Requiere el Redis local: `pnpm pg:start` (puerto 56379)
const URL = process.env.REDIS_URL ?? "redis://127.0.0.1:56379";
const clients: Redis[] = [];
const connect = () => {
  const c = new Redis(URL, { maxRetriesPerRequest: 1 });
  clients.push(c);
  return c;
};
const uid = () => `t${Date.now()}${Math.random().toString(36).slice(2, 8)}`;
const prefix = () => `test-${uid()}`;

afterAll(async () => {
  clients.forEach((c) => c.disconnect());
});

describe("RedisThrottlerStorage", () => {
  it("cuenta intentos y bloquea al pasar el límite", async () => {
    const s = new RedisThrottlerStorage(connect(), prefix());
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await s.increment("ip-1", 60_000, 3, 60_000, "a"));
    expect(r.map((x) => x.totalHits)).toEqual([1, 2, 3, 4]);
    expect(r.map((x) => x.isBlocked)).toEqual([false, false, false, true]);
    expect(r[3]!.timeToBlockExpire).toBeGreaterThan(0);
    expect(r[0]!.timeToExpire).toBeLessThanOrEqual(60);
    // mientras dure el bloqueo, otro intento sigue bloqueado y no suma
    const again = await s.increment("ip-1", 60_000, 3, 60_000, "a");
    expect(again.isBlocked).toBe(true);
    expect(again.totalHits).toBe(4);
  });

  it("las claves y los throttlers son independientes", async () => {
    const s = new RedisThrottlerStorage(connect(), prefix());
    await s.increment("x", 60_000, 1, 60_000, "a");
    await s.increment("x", 60_000, 1, 60_000, "a");
    expect((await s.increment("x", 60_000, 1, 60_000, "a")).isBlocked).toBe(true);
    expect((await s.increment("otra", 60_000, 1, 60_000, "a")).isBlocked).toBe(false);
    expect((await s.increment("x", 60_000, 1, 60_000, "b")).isBlocked).toBe(false);
  });

  it("la ventana vence sola", async () => {
    const s = new RedisThrottlerStorage(connect(), prefix());
    await s.increment("k", 300, 5, 300, "a");
    await s.increment("k", 300, 5, 300, "a");
    await new Promise((r) => setTimeout(r, 450));
    expect((await s.increment("k", 300, 5, 300, "a")).totalHits).toBe(1);
  });

  it("es atómico: 50 intentos simultáneos desde 2 réplicas suman exactamente 50", async () => {
    const p = prefix();
    const a = new RedisThrottlerStorage(connect(), p);
    const b = new RedisThrottlerStorage(connect(), p);
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        (i % 2 ? a : b).increment("burst", 60_000, 1000, 60_000, "a"),
      ),
    );
    expect(results.map((r) => r.totalHits).sort((x, y) => x - y)).toEqual(
      Array.from({ length: 50 }, (_, i) => i + 1),
    );
  });

  it("si Redis no responde, degrada a memoria en vez de fallar", async () => {
    const dead = new Redis("redis://127.0.0.1:1", {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
    });
    dead.on("error", () => undefined);
    clients.push(dead);
    const s = new RedisThrottlerStorage(dead);
    const r = [];
    for (let i = 0; i < 3; i++) r.push(await s.increment("m", 60_000, 2, 60_000, "a"));
    expect(r.map((x) => x.isBlocked)).toEqual([false, false, true]);
  });
});

describe("getThrottlerStorage", () => {
  it("sin REDIS_URL devuelve undefined (memoria, como siempre)", () => {
    expect(getThrottlerStorage({})).toBeUndefined();
    expect(getThrottlerStorage({ REDIS_URL: "  " })).toBeUndefined();
  });
});

@Controller("ping")
@UseGuards(ThrottlerGuard)
class PingController {
  @Get()
  ping() {
    return { ok: true };
  }
}

describe("dos réplicas del API comparten el límite", () => {
  const apps: INestApplication[] = [];
  afterAll(async () => {
    await Promise.all(apps.map((a) => a.close()));
  });

  async function replica(p: string) {
    const storage = new RedisThrottlerStorage(connect(), p);
    const moduleRef = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [{ ttl: 60_000, limit: 3, getTracker: () => "misma-ip" }],
          storage,
        }),
      ],
      controllers: [PingController],
    }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    apps.push(app);
    return app;
  }

  it("2 peticiones a la réplica A y 2 a la B: la 4.ª ya es 429 (con memoria cada una dejaría pasar 3)", async () => {
    const p = prefix();
    const [a, b] = [await replica(p), await replica(p)];
    const statuses: number[] = [];
    for (const app of [a, b, a, b]) {
      statuses.push((await request(app.getHttpServer()).get("/ping")).status);
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});
