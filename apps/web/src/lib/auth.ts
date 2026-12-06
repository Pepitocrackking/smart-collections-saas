import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { accounts, sessions, twoFactors, users, verifications } from "@smart-collections/db";
import { resetPasswordMail, verifyEmailMail } from "@smart-collections/shared";
import { getDb } from "@/lib/db";
import { sendMailSafely } from "@/lib/mailer";

const g = globalThis as unknown as { __scAuth?: ReturnType<typeof create> };

function create() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("Falta BETTER_AUTH_SECRET (openssl rand -base64 32).");
  }
  return betterAuth({
    secret: secret ?? "dev-secret-solo-para-desarrollo-local-no-usar-en-produccion",
    baseURL:
      process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    // el e2e corre en otro puerto (3100) que el baseURL
    trustedOrigins: (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    database: drizzleAdapter(getDb().admin, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        twoFactor: twoFactors,
      },
    }),
    // Las propiedades del esquema Drizzle son snake_case (= columnas): se mapean los campos de Better Auth
    user: {
      modelName: "user",
      fields: { emailVerified: "email_verified", createdAt: "created_at", updatedAt: "updated_at" },
    },
    session: {
      modelName: "session",
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      fields: {
        userId: "user_id",
        expiresAt: "expires_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },
    account: {
      modelName: "account",
      fields: {
        userId: "user_id",
        accountId: "account_id",
        providerId: "provider_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
        createdAt: "created_at",
        updatedAt: "updated_at",
      },
    },
    verification: {
      modelName: "verification",
      fields: { expiresAt: "expires_at", createdAt: "created_at", updatedAt: "updated_at" },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: 8,
      maxPasswordLength: 72,
      // por defecto no se exige: hay cuentas existentes sin verificar (ver DECISIONS, fase 12)
      requireEmailVerification: process.env.REQUIRE_EMAIL_VERIFICATION === "true",
      resetPasswordTokenExpiresIn: 60 * 60,
      // al cambiar la contraseña se cierran las demás sesiones (si alguien la robó, pierde el acceso)
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await sendMailSafely(resetPasswordMail(user.email, url));
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await sendMailSafely(verifyEmailMail(user.email, url));
      },
    },
    rateLimit: {
      // límite HTTP propio de Better Auth (3 por 10 s por IP y ruta en /two-factor/*): los e2e comparten IP
      customRules: {
        "/two-factor/*": {
          window: 10,
          max:
            3 * Math.max(1, Math.floor(Number(process.env.AUTH_HTTP_RATE_LIMIT_FACTOR ?? 1)) || 1),
        },
      },
    },
    advanced: {
      // los ids de auth.* son uuid (las FKs del esquema de negocio apuntan a auth.users)
      database: { generateId: () => crypto.randomUUID() },
      useSecureCookies: process.env.NODE_ENV === "production",
    },
    plugins: [
      twoFactor({
        issuer: "Smart Collections",
        // 10 min para teclear el código después de acertar la contraseña
        twoFactorCookieMaxAge: 600,
        schema: {
          user: { fields: { twoFactorEnabled: "two_factor_enabled" } },
          twoFactor: {
            fields: {
              userId: "user_id",
              backupCodes: "backup_codes",
              failedVerificationCount: "failed_verification_count",
              lockedUntil: "locked_until",
            },
          },
        },
      }),
      // nextCookies debe ir el último: copia las cookies que fijan los demás plugins a las Server Actions
      nextCookies(),
    ],
  });
}

export function getAuth() {
  return (g.__scAuth ??= create());
}
