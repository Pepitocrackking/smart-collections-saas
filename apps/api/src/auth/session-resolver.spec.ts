import { ConfigService } from "@nestjs/config";
import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import { sessions } from "@smart-collections/db";
import { DbService } from "../db/db.service";
import { AuthGuard } from "./auth.guard";
import { SessionResolver } from "./session-resolver";

// Requiere el Postgres local sembrado: `pnpm pg:start && pnpm pg:reset`
const URL = process.env.DATABASE_URL ?? "postgresql://app:app@127.0.0.1:55432/smartcollections";
const OWNER_A = "11111111-1111-1111-1111-111111111111";
const VIEWER_A = "22222222-2222-2222-2222-222222222222";
const ORG_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

let dbs: DbService;
let resolver: SessionResolver;
let guard: AuthGuard;
const created: string[] = [];

// Los relojes de la app y de la base pueden diferir unos segundos (Neon vs. esta máquina):
// una sesión «expirada» debe estarlo con margen holgado.
async function makeSession(userId: string, expiresInMs: number) {
  const token = randomBytes(24).toString("hex");
  await dbs.db.admin
    .insert(sessions)
    .values({ user_id: userId, token, expires_at: new Date(Date.now() + expiresInMs) });
  created.push(token);
  return token;
}

const ctx = (authorization?: string) => {
  const req: Record<string, unknown> = { headers: authorization ? { authorization } : {} };
  return {
    req,
    context: { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext,
  };
};

beforeAll(() => {
  dbs = new DbService(new ConfigService({ DATABASE_URL: URL, DATABASE_POOL_MAX: "2" }));
  resolver = new SessionResolver(dbs);
  guard = new AuthGuard(resolver);
});
afterAll(async () => {
  for (const t of created) {
    await dbs.db.pool.query("delete from auth.sessions where token = $1", [t]);
  }
  await dbs.db.close();
});

describe("SessionResolver contra auth.sessions", () => {
  it("resuelve un token vigente a usuario + organización + rol", async () => {
    const token = await makeSession(OWNER_A, 60_000);
    expect(await resolver.resolve(token)).toEqual({
      userId: OWNER_A,
      membership: { orgId: ORG_A, role: "owner" },
    });
  });

  it("respeta el rol de cada miembro", async () => {
    const token = await makeSession(VIEWER_A, 60_000);
    expect((await resolver.resolve(token))?.membership?.role).toBe("viewer");
  });

  it("null si el token no existe o la sesión expiró", async () => {
    expect(await resolver.resolve("no-existe")).toBeNull();
    expect(await resolver.resolve(await makeSession(OWNER_A, -3_600_000))).toBeNull();
  });
});

describe("AuthGuard con la base real", () => {
  it("deja pasar un Bearer válido y rellena req.auth", async () => {
    const token = await makeSession(OWNER_A, 60_000);
    const { req, context } = ctx(`Bearer ${token}`);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req.auth).toEqual({ userId: OWNER_A, orgId: ORG_A, role: "owner" });
  });

  it("401 sin cabecera, con token falso o con sesión expirada", async () => {
    await expect(guard.canActivate(ctx().context)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(guard.canActivate(ctx("Bearer falso").context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    const expired = await makeSession(OWNER_A, -3_600_000);
    await expect(guard.canActivate(ctx(`Bearer ${expired}`).context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("401 si hay error de base de datos (no filtra detalles)", async () => {
    const broken = new AuthGuard({
      resolve: () => Promise.reject(new Error("connection refused")),
    } as unknown as SessionResolver);
    await expect(broken.canActivate(ctx("Bearer x").context)).rejects.toThrow(
      "No se pudo verificar tu sesión.",
    );
  });
});
