import { Logger } from "@nestjs/common";
import { ThrottlerStorageService, type ThrottlerStorage } from "@nestjs/throttler";
import type { ThrottlerStorageRecord } from "@nestjs/throttler/dist/throttler-storage-record.interface";
import Redis from "ioredis";

/**
 * Contadores del rate limit en Redis, para que varias réplicas del API compartan el mismo límite (el
 * almacén por defecto vive en la memoria de cada proceso: con N réplicas el límite real sería N veces mayor).
 *
 * Ventana fija por (throttler, clave): un solo script Lua (atómico) suma el intento, fija el vencimiento
 * la primera vez y, al pasar el límite, abre un bloqueo de `blockDuration`. Si Redis no responde se
 * degrada al almacén en memoria (y se avisa en el log): un Redis caído no debe tumbar el portal de pago.
 */
const SCRIPT = `
local hits_key, block_key = KEYS[1], KEYS[2]
local ttl, limit, block = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])

local blocked = redis.call('PTTL', block_key)
if blocked > 0 then
  local current = tonumber(redis.call('GET', hits_key) or '0')
  return { current, math.max(redis.call('PTTL', hits_key), 0), 1, blocked }
end

local hits = redis.call('INCR', hits_key)
local pttl = redis.call('PTTL', hits_key)
if hits == 1 or pttl < 0 then
  redis.call('PEXPIRE', hits_key, ttl)
  pttl = ttl
end

if hits > limit then
  redis.call('SET', block_key, '1', 'PX', block)
  return { hits, pttl, 1, block }
end
return { hits, pttl, 0, 0 }
`;

export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger("RedisThrottlerStorage");
  private readonly fallback = new ThrottlerStorageService();
  private warned = false;

  constructor(
    private readonly redis: Redis,
    private readonly prefix = "throttle",
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const base = `${this.prefix}:${throttlerName}:${key}`;
    try {
      const [totalHits, pttl, blocked, blockPttl] = (await this.redis.eval(
        SCRIPT,
        2,
        `${base}:hits`,
        `${base}:block`,
        ttl,
        limit,
        blockDuration || ttl,
      )) as [number, number, number, number];
      this.warned = false;
      return {
        totalHits,
        timeToExpire: Math.ceil(pttl / 1000),
        isBlocked: blocked === 1,
        timeToBlockExpire: Math.ceil(blockPttl / 1000),
      };
    } catch (e) {
      if (!this.warned) {
        this.warned = true;
        this.logger.error(
          `Redis no responde (${e instanceof Error ? e.message : e}): se usa el límite en memoria hasta que vuelva`,
        );
      }
      return this.fallback.increment(key, ttl, limit, blockDuration, throttlerName);
    }
  }

  async close(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}

let shared: { url: string; storage: RedisThrottlerStorage } | undefined;

/**
 * Almacén Redis si hay `REDIS_URL`; `undefined` (= memoria, como siempre) si no. Una sola conexión para
 * todos los módulos con throttling.
 */
export function getThrottlerStorage(
  env: Record<string, string | undefined> = process.env,
): RedisThrottlerStorage | undefined {
  const url = env.REDIS_URL?.trim();
  if (!url) return undefined;
  if (shared?.url !== url) {
    const redis = new Redis(url, {
      // no se reintenta una orden eternamente: ante una caída se degrada a memoria rápido
      maxRetriesPerRequest: 1,
      connectTimeout: 3000,
      enableOfflineQueue: false,
      lazyConnect: false,
    });
    redis.on("error", () => undefined); // los errores ya se tratan en `increment`
    shared = { url, storage: new RedisThrottlerStorage(redis) };
  }
  return shared.storage;
}
