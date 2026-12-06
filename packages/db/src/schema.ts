import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Esquema Drizzle de la base (espejo de db/migrations; las migraciones SQL siguen siendo la fuente de
 * verdad). Convenciones, para que el código que antes recibía JSON de PostgREST no cambie:
 *   · propiedades en snake_case = nombre de columna
 *   · numeric → number, timestamptz/date → string (ISO)
 */
const num = (name: string) => numeric(name, { mode: "number" });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });
// Better Auth maneja fechas como Date (compara expiresAt con new Date()), por eso sus tablas usan mode date
const tsDate = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const day = (name: string) => date(name, { mode: "string" });

// ============ auth (Better Auth) ============
export const authSchema = pgSchema("auth");

export const users = authSchema.table("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().default(""),
  email: text("email").notNull().unique(),
  email_verified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  two_factor_enabled: boolean("two_factor_enabled").notNull().default(false),
  created_at: tsDate("created_at").notNull().defaultNow(),
  updated_at: tsDate("updated_at").notNull().defaultNow(),
});

/** Secreto TOTP y códigos de respaldo (cifrados por Better Auth) del segundo factor. */
export const twoFactors = authSchema.table("two_factors", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  secret: text("secret").notNull(),
  backup_codes: text("backup_codes").notNull(),
  verified: boolean("verified").notNull().default(true),
  failed_verification_count: integer("failed_verification_count").notNull().default(0),
  locked_until: tsDate("locked_until"),
});

export const sessions = authSchema.table("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expires_at: tsDate("expires_at").notNull(),
  ip_address: text("ip_address"),
  user_agent: text("user_agent"),
  created_at: tsDate("created_at").notNull().defaultNow(),
  updated_at: tsDate("updated_at").notNull().defaultNow(),
});

export const accounts = authSchema.table("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  user_id: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  account_id: text("account_id").notNull(),
  provider_id: text("provider_id").notNull(),
  password: text("password"),
  access_token: text("access_token"),
  refresh_token: text("refresh_token"),
  id_token: text("id_token"),
  access_token_expires_at: tsDate("access_token_expires_at"),
  refresh_token_expires_at: tsDate("refresh_token_expires_at"),
  scope: text("scope"),
  created_at: tsDate("created_at").notNull().defaultNow(),
  updated_at: tsDate("updated_at").notNull().defaultNow(),
});

export const verifications = authSchema.table("verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expires_at: tsDate("expires_at").notNull(),
  created_at: tsDate("created_at").notNull().defaultNow(),
  updated_at: tsDate("updated_at").notNull().defaultNow(),
});

// ============ negocio (public) ============
export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  webhook_url: text("webhook_url"),
  // columna protegida: solo se lee con get_webhook_secret / ensure_webhook_secret (o como admin)
  webhook_secret: text("webhook_secret"),
  payment_methods_info: jsonb("payment_methods_info").notNull().default({}),
  created_by: uuid("created_by"),
  created_at: ts("created_at").notNull().defaultNow(),
  updated_at: ts("updated_at").notNull().defaultNow(),
  manager_email: text("manager_email"),
  manager_phone: text("manager_phone"),
});

export const organization_members = pgTable("organization_members", {
  org_id: uuid("org_id").notNull(),
  user_id: uuid("user_id").notNull(),
  role: text("role").notNull().default("viewer"),
  created_at: ts("created_at").notNull().defaultNow(),
});

export const debtors = pgTable("debtors", {
  id: uuid("id").primaryKey().defaultRandom(),
  org_id: uuid("org_id").notNull(),
  name: text("name").notNull(),
  tax_id: text("tax_id"),
  email: text("email"),
  whatsapp_phone: text("whatsapp_phone").notNull(),
  notes: text("notes"),
  created_at: ts("created_at").notNull().defaultNow(),
  updated_at: ts("updated_at").notNull().defaultNow(),
});

export const invoices = pgTable("invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  org_id: uuid("org_id").notNull(),
  debtor_id: uuid("debtor_id").notNull(),
  invoice_number: text("invoice_number").notNull(),
  amount_usd: num("amount_usd").notNull(),
  amount_paid_usd: num("amount_paid_usd").notNull().default(0),
  exchange_rate_bs: num("exchange_rate_bs"),
  due_date: day("due_date").notNull(),
  status: text("status").notNull().default("pending"),
  // lo genera la BD (64 hex, inmutable): no se envía al insertar
  public_token: text("public_token")
    .notNull()
    .default(sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`),
  reminders_sent_count: integer("reminders_sent_count").notNull().default(0),
  last_reminder_at: ts("last_reminder_at"),
  created_at: ts("created_at").notNull().defaultNow(),
  updated_at: ts("updated_at").notNull().defaultNow(),
});

export const payment_reports = pgTable("payment_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  org_id: uuid("org_id").notNull(),
  invoice_id: uuid("invoice_id").notNull(),
  method: text("method").notNull(),
  reference_number: text("reference_number").notNull(),
  amount_reported: num("amount_reported").notNull(),
  receipt_image_path: text("receipt_image_path"),
  status: text("status").notNull().default("pending_approval"),
  reviewed_by: uuid("reviewed_by"),
  reviewed_at: ts("reviewed_at"),
  review_note: text("review_note"),
  created_at: ts("created_at").notNull().defaultNow(),
  currency: text("currency").notNull().default("USD"),
  amount_original: num("amount_original"),
  rate_bs: num("rate_bs"),
  amount_approved_usd: num("amount_approved_usd"),
});

export const dunning_rules = pgTable("dunning_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  org_id: uuid("org_id").notNull(),
  name: text("name").notNull(),
  days_offset: integer("days_offset").notNull(),
  channel: text("channel").notNull(),
  template: text("template").notNull(),
  notify_manager: boolean("notify_manager").notNull().default(false),
  active: boolean("active").notNull().default(true),
  created_at: ts("created_at").notNull().defaultNow(),
  updated_at: ts("updated_at").notNull().defaultNow(),
});

export const message_logs = pgTable("message_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  org_id: uuid("org_id").notNull(),
  invoice_id: uuid("invoice_id").notNull(),
  rule_id: uuid("rule_id"),
  channel: text("channel").notNull(),
  provider: text("provider").notNull(),
  recipient: text("recipient").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  error: text("error"),
  sent_at: ts("sent_at"),
  created_at: ts("created_at").notNull().defaultNow(),
  subject: text("subject"),
  next_attempt_at: ts("next_attempt_at").notNull().defaultNow(),
  is_manager_alert: boolean("is_manager_alert").notNull().default(false),
  provider_message_id: text("provider_message_id"),
});

export const exchange_rates = pgTable("exchange_rates", {
  id: uuid("id").primaryKey().defaultRandom(),
  org_id: uuid("org_id"),
  rate_date: day("rate_date").notNull(),
  rate_bs: num("rate_bs").notNull(),
  source: text("source").notNull(),
  created_at: ts("created_at").notNull().defaultNow(),
});

export const invoice_events = pgTable("invoice_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  org_id: uuid("org_id").notNull(),
  invoice_id: uuid("invoice_id").notNull(),
  kind: text("kind").notNull(),
  actor_id: uuid("actor_id"),
  actor_email: text("actor_email"),
  data: jsonb("data").notNull().default({}),
  created_at: ts("created_at").notNull().defaultNow(),
});
