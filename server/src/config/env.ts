import dotenv from "dotenv";
import { DEV_JWT_ACCESS_DEFAULT, DEV_JWT_REFRESH_DEFAULT } from "../lib/jwt";

dotenv.config();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function getEnv() {
  return {
    databaseUrl: process.env.DATABASE_URL || "",
    jwtAccessSecret: process.env.JWT_ACCESS_SECRET || "",
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "",
    nodeEnv: process.env.NODE_ENV || "development",
    port: Number(process.env.PORT || 3001),
    host: process.env.HOST || "0.0.0.0",
    clientUrl: process.env.CLIENT_URL || "",
    publicUrl: process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "",
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || "",
    uploadDir: process.env.UPLOAD_DIR || "",
    // ── Razorpay ──────────────────────────────────────────────────────────
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || "",
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || "",
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
    // Autonomous lead calling uses a configured Bolna agent. The account may
    // use a Plivo number connected inside Bolna; the app never needs to expose
    // those provider credentials to the browser.
    voiceAi: {
      bolnaApiKey: process.env.BOLNA_API_KEY?.trim() || "",
      bolnaAgentId: process.env.BOLNA_AGENT_ID?.trim() || "",
      bolnaFromNumber: process.env.BOLNA_FROM_NUMBER?.trim() || "",
    },
    // Pooled/project investment offers and capital collection stay disabled
    // until Indian securities-law classification, offer documents, custody and
    // payment flows are approved by external counsel and the board.
    investmentOffersEnabled: /^(1|true|yes|on)$/i.test(String(process.env.INVESTMENT_OFFERS_ENABLED ?? "")),
    habitatPaymentsEnabled: /^(1|true|yes|on)$/i.test(String(process.env.HABITAT_PAYMENTS_ENABLED ?? "")),
    razorpayRouteEnabled: /^(1|true|yes|on)$/i.test(String(process.env.RAZORPAY_ROUTE_ENABLED ?? "")),
    // ── Telephony / masked calling (CPaaS) ────────────────────────────────────
    // Modular: swap the provider by changing TELEPHONY_PROVIDER + its creds; no
    // app code changes. Exotel is the default India-supported provider (virtual
    // numbers, call masking + bridging, recording, status webhooks).
    telephony: {
      provider: (process.env.TELEPHONY_PROVIDER || "exotel").toLowerCase(),
      // Shared secret appended to the provider status-callback URL so only the
      // provider's webhooks are accepted.
      webhookToken: process.env.TELEPHONY_WEBHOOK_TOKEN || "",
      exotel: {
        sid: process.env.EXOTEL_SID || "",
        apiKey: process.env.EXOTEL_API_KEY || "",
        apiToken: process.env.EXOTEL_API_TOKEN || "",
        subdomain: process.env.EXOTEL_SUBDOMAIN || "api.exotel.com",
        // The ExoPhone / virtual number both parties see (real numbers stay hidden).
        callerId: process.env.EXOTEL_CALLER_ID || "",
        record: /^(1|true|yes|on)$/i.test(String(process.env.EXOTEL_RECORD ?? "true")),
      },
    },
    // GST is opt-in, not assumed. Do not collect GST unless management has
    // confirmed active GST registration and supplied the registered GSTIN plus
    // a CA-approved rate for these services. Missing/invalid configuration
    // fails closed at 0%; do not use this single rate where service-wise rates
    // differ — obtain a service tax matrix before enabling online collection.
    gstin: process.env.GSTIN?.trim().toUpperCase() || "",
    gstRegistered: /^(1|true|yes|on)$/i.test(String(process.env.GST_REGISTERED ?? "")),
    gstPercent: (() => {
      const registered = /^(1|true|yes|on)$/i.test(String(process.env.GST_REGISTERED ?? ""));
      const gstin = process.env.GSTIN?.trim().toUpperCase() || "";
      const validIndianGstin = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin);
      const rawRate = process.env.GST_PERCENT;
      if (!registered || !validIndianGstin || rawRate === undefined || rawRate.trim() === "") return 0;
      const rate = Number(rawRate.replace(/%$/, "").trim());
      return Number.isFinite(rate) && rate >= 0 && rate <= 100 ? rate : 0;
    })(),
    // ── Developer OS test access ─────────────────────────────────────────────
    // Unlock every paid developer tool for ALL developers (staging/test deploy).
    devUnlockAll: /^(1|true|yes|on)$/i.test(String(process.env.DEV_UNLOCK_ALL ?? "")),
    // Unlock every paid developer tool for specific developer accounts (by email,
    // comma-separated) — designate test "developer admin" accounts without payment.
    devUnlockEmails: String(process.env.DEV_UNLOCK_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
    // ── Founder (CEO OS) accounts ────────────────────────────────────────────
    // Truvi's two founders — Sandeep & Meraj — are provisioned as ADMIN-role
    // accounts on boot so the CEO OS is reachable on a fresh deploy without the
    // destructive seed. Names, emails and passwords are env-overridable. Each
    // Each founder can have their own password (FOUNDER1_PASSWORD /
    // FOUNDER2_PASSWORD); FOUNDER_PASSWORD is a shared fallback for both.
    founderPassword: process.env.FOUNDER_PASSWORD?.trim() || "",
    founders: [
      {
        name: process.env.FOUNDER1_NAME?.trim() || "Sandeep",
        email: (process.env.FOUNDER1_EMAIL?.trim() || "sandeep@truviventures.com").toLowerCase(),
        password: process.env.FOUNDER1_PASSWORD?.trim() || "",
      },
      {
        name: process.env.FOUNDER2_NAME?.trim() || "Meraj",
        email: (process.env.FOUNDER2_EMAIL?.trim() || "meraj@truviventures.com").toLowerCase(),
        password: process.env.FOUNDER2_PASSWORD?.trim() || "",
      },
    ],
  };
}

/**
 * Founder accounts recognised for CEO-OS routing beyond the two provisioned
 * founders. Additional owner identities (including any legacy placeholder
 * address still in use) must be explicitly supplied via FOUNDER_EMAILS.
 */
const BUILTIN_FOUNDER_EMAILS = new Set(
  [
    // Keep only the specifically identified owner account as a built-in entry.
    // Legacy/generic founder identities must be explicitly configured through
    // FOUNDER_EMAILS instead of being trusted by default.
    "isalonikashyap@gmail.com",
    ...String(process.env.FOUNDER_EMAILS ?? "").split(","),
  ]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

/**
 * True when the given email belongs to a Truvi founder (the accounts that land
 * on the full CEO OS at /founder/dashboard rather than the operational admin
 * panel). Server-authoritative so routing never depends on the client build
 * carrying a matching email allowlist. Case-insensitive.
 */
export function isFounderEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  if (BUILTIN_FOUNDER_EMAILS.has(e)) return true;
  return getEnv().founders.some((f) => f.email === e);
}

/** True only when both Razorpay keys are configured. */
export function isRazorpayConfigured(): boolean {
  const env = getEnv();
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

/**
 * Boot-time security guard. Fails closed: the app refuses to start in any
 * environment that is not an explicit local `development`/`test` run unless the
 * JWT signing secrets and the database URL are set to real, non-default values.
 *
 * This deliberately does NOT key off `NODE_ENV === "production"` alone. A common
 * production misconfiguration is a process manager that never sets
 * `NODE_ENV=production`; previously that silently skipped these checks and let
 * the app sign tokens with the public dev-default secret (full auth bypass). Now
 * anything other than an explicit `development`/`test` run is treated as live
 * and must carry real secrets.
 *
 * Local development keeps working: run with `NODE_ENV=development` (the `dev`
 * script sets it) or `test` to use the built-in dev fallbacks.
 */
export function assertRequiredEnvForProduction(): void {
  // Read NODE_ENV raw (not getEnv().nodeEnv, which defaults an UNSET value to
  // "development"). An unset/blank NODE_ENV must be treated as live and fail
  // closed — that unset case on the VPS is the exact misconfiguration this
  // guard exists to catch. Only an explicit "development"/"test" is local.
  const nodeEnv = (process.env.NODE_ENV || "").trim().toLowerCase();
  const isLocalDevOrTest = nodeEnv === "development" || nodeEnv === "test";
  if (isLocalDevOrTest) return;

  const accessSecret = requireEnv("JWT_ACCESS_SECRET");
  const refreshSecret = requireEnv("JWT_REFRESH_SECRET");
  requireEnv("DATABASE_URL");
  // Production browser/API deployments must configure an explicit CORS allow-list.
  requireEnv("CLIENT_URL");

  if (accessSecret === DEV_JWT_ACCESS_DEFAULT || refreshSecret === DEV_JWT_REFRESH_DEFAULT) {
    throw new Error(
      "Refusing to start: JWT_ACCESS_SECRET / JWT_REFRESH_SECRET are still set to the built-in development defaults. " +
        "Set them to long random secrets (e.g. `openssl rand -hex 32`) before running outside local development.",
    );
  }
  if (accessSecret === refreshSecret) {
    throw new Error("Refusing to start: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different values.");
  }
}
