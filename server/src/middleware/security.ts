import path from "path";
import helmet from "helmet";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import type { AuthedRequest } from "./auth";

/**
 * Content Security Policy for pages served directly by Express (the VPS setup).
 * The Vercel static frontend builds its corresponding policy in client/proxy.ts.
 * Keep the external script list limited to integrations actually used by Truvi:
 * Razorpay Checkout and Google Maps/Places. Organization JSON-LD is structured
 * data, not executable JavaScript, so it needs no script hash.
 *
 * Exercise this policy against staging before deployment because payments,
 * Maps/Places, uploaded media and the live API all depend on configured origins.
 */
/**
 * Parse exact HTTPS origins from deployment variables. Ignore paths, wildcard
 * expressions, credentials, malformed values and non-HTTPS origins.
 */
function configuredHttpsOrigins(...values: (string | undefined)[]): string[] {
  const origins = new Set<string>();
  for (const raw of values) {
    for (const entry of (raw ?? "").split(",")) {
      if (!entry.trim()) continue;
      try {
        const url = new URL(entry.trim());
        if (url.protocol !== "https:" || url.username || url.password) continue;
        if (url.pathname !== "/" || url.search || url.hash) continue;
        origins.add(url.origin);
      } catch {
        // Ignore invalid deployment input; the policy remains same-origin.
      }
    }
  }
  return [...origins];
}

function websocketOrigins(origins: string[]): string[] {
  return origins.map((origin) => "wss://" + new URL(origin).host);
}

/**
 * Content Security Policy for pages served directly by Express (VPS setup).
 * API, client and uploaded-media origins are configured explicitly; arbitrary
 * https: and wss: source expressions are never allowed.
 */
export const securityHeaders = (req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => {
  const clientOrigins = configuredHttpsOrigins(process.env.CLIENT_URL);
  const apiOrigins = configuredHttpsOrigins(process.env.PUBLIC_URL, process.env.RENDER_EXTERNAL_URL);
  const mediaOrigins = configuredHttpsOrigins(process.env.CSP_MEDIA_ORIGINS);
  const socketOrigins = websocketOrigins([...new Set([...clientOrigins, ...apiOrigins])]);

  const directives = {
    defaultSrc: ["'self'"],
    baseUri: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'self'"],
    formAction: ["'self'"],
    scriptSrc: [
      "'self'",
      "https://checkout.razorpay.com",
      "https://maps.googleapis.com",
      "https://maps.gstatic.com",
      "https://accounts.google.com/gsi/client",
    ],
    scriptSrcAttr: ["'none'"],
    // GIS injects a temporary inline DOM button while its account-aware iframe
    // loads. Permit those inline styles, otherwise the fallback logo/text can
    // render at its raw SVG size under production CSP.
    styleSrc: ["'self'", "'unsafe-inline'", "https://accounts.google.com/gsi/style", "https://fonts.googleapis.com"],
    styleSrcAttr: ["'unsafe-inline'"],
    imgSrc: [
      "'self'", "data:", "blob:", ...apiOrigins, ...mediaOrigins,
      "https://maps.googleapis.com", "https://mapsresources-pa.googleapis.com", "https://maps.gstatic.com", "https://keyhole-pa.googleapis.com",
      "https://khmdb0.google.com", "https://khmdb0.googleapis.com", "https://khmdb1.google.com", "https://khmdb1.googleapis.com",
      "https://khm.google.com", "https://khm.googleapis.com", "https://khm0.google.com", "https://khm0.googleapis.com", "https://khm1.google.com", "https://khm1.googleapis.com",
      "https://khms0.google.com", "https://khms0.googleapis.com", "https://khms1.google.com", "https://khms1.googleapis.com",
      "https://khms2.google.com", "https://khms2.googleapis.com", "https://khms3.google.com", "https://khms3.googleapis.com",
      "https://geo0.ggpht.com", "https://geo1.ggpht.com", "https://geo2.ggpht.com", "https://geo3.ggpht.com",
      "https://lh3.ggpht.com", "https://lh4.ggpht.com", "https://lh5.ggpht.com", "https://lh6.ggpht.com",
      "https://lh3.googleusercontent.com", "https://lh4.googleusercontent.com", "https://lh5.googleusercontent.com", "https://lh6.googleusercontent.com",
      "https://server.arcgisonline.com", "https://*.basemaps.cartocdn.com",
    ],
    fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
    connectSrc: [
      "'self'", ...apiOrigins, ...clientOrigins, ...socketOrigins,
      "https://maps.googleapis.com", "https://mapsresources-pa.googleapis.com", "https://maps.gstatic.com", "https://keyhole-pa.googleapis.com", "https://places.googleapis.com",
      "https://api.razorpay.com", "https://checkout.razorpay.com",
      "https://googleapis.l.google.com", "https://clients.l.google.com", "https://maps.l.google.com", "https://mt.l.google.com", "https://khm.l.google.com", "https://csi.gstatic.com",
      "https://accounts.google.com/gsi/",
    ],
    // Project map embeds redirect between maps.google.com and www.google.com.
    // Keep both exact origins allowed; Maps APIs remain separately restricted in connectSrc.
    frameSrc: ["'self'", "https://checkout.razorpay.com", "https://api.razorpay.com", "https://accounts.google.com/gsi/", "https://maps.google.com", "https://www.google.com"],
    mediaSrc: ["'self'", "data:", "blob:", ...apiOrigins, ...mediaOrigins],
    workerSrc: ["'self'", "blob:"],
    upgradeInsecureRequests: [],
  };

  return helmet({
    contentSecurityPolicy: { directives },
    crossOriginOpenerPolicy: {
      // The app is an SPA: visitors can load the homepage with same-origin
      // and navigate to login/signup without another document response. Keep
      // OAuth popup communication available on every HTML route.
      policy: "same-origin-allow-popups",
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })(req, res, next);
};

// ── User-uploaded files (/uploads) ─────────────────────────────────────────
// Uploads are served from the app's own origin, so a file that a browser
// renders as a page (HTML, SVG, XML) would run its script as truviventures.com
// and could read the signed-in user's token. Every file is therefore served
// with nosniff (the browser must trust the extension's type, never guess) and
// a script-free CSP. Only images, PDFs and audio/video open inline; anything
// else is forced to download.
const INLINE_UPLOAD_EXT = new Set([
  ".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif",
  ".pdf",
  ".mp3", ".m4a", ".aac", ".wav", ".ogg", ".oga", ".weba",
  ".mp4", ".webm", ".mov", ".ogv",
]);

// No script, no plugins, no network; `sandbox` additionally gives the document
// an opaque origin, so even a slipped-through file can't touch the app's
// storage or cookies. Chrome refuses to show PDFs in a sandboxed document, so
// PDFs get the same policy minus `sandbox` (the PDF viewer doesn't run page
// script on our origin).
const UPLOAD_CSP = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'";

export function setUploadHeaders(res: { setHeader(name: string, value: string): unknown }, filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (ext === ".pdf") {
    res.setHeader("Content-Security-Policy", UPLOAD_CSP);
    return;
  }
  res.setHeader("Content-Security-Policy", `${UPLOAD_CSP}; sandbox`);
  // SVGs still render inside <img> tags (which never run script); opened
  // directly they're sandboxed by the CSP above. Everything else that isn't
  // a plain image/PDF/media file downloads instead of rendering.
  if (!INLINE_UPLOAD_EXT.has(ext) && ext !== ".svg") {
    res.setHeader("Content-Disposition", "attachment");
  }
}

/**
 * The visitor's real IP. Behind Cloudflare, req.ip can be a Cloudflare edge
 * address shared by many visitors, which would make per-IP limits throttle
 * everyone together — so prefer the CF-Connecting-IP header Cloudflare sets.
 * (A client that bypasses Cloudflare could fake it, but that only lets it
 * dodge a limit, never lock out other people.)
 */
function clientIp(req: AuthedRequest): string {
  const cf = req.headers["cf-connecting-ip"];
  const ip = typeof cf === "string" && cf.trim() ? cf.trim() : req.ip ?? "";
  return ipKeyGenerator(ip);
}

/** Rate-limit key: the signed-in user when available, else the client IP. */
function userOrIp(req: AuthedRequest): string {
  return req.user?.userId ?? clientIp(req);
}

const makeLimiter = (limit: number, windowMs = 60_000) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => userOrIp(req as AuthedRequest),
    message: { error: "Too many requests — please slow down and try again shortly." },
  });

// Spec §9 limits.
export const askLimiter = makeLimiter(10); // 10/min per user
export const verifyLimiter = makeLimiter(5); // 5/min
export const ingestLimiter = makeLimiter(100); // 100/min (admin bulk uploads)
export const adminLimiter = makeLimiter(60); // general admin CRUD

// ── Auth / OTP limiters ────────────────────────────────────────────────────
// Apply BOTH an IP/network limit and an identity limit. A single strict IP
// limit makes unrelated users on the same office/home/mobile network throttle
// one another, while identity-only limits are too easy to evade with many
// throwaway email addresses. The combination protects both usability and cost.
function authIdentityOrIp(req: AuthedRequest): string {
  if (req.user?.userId) return `user:${req.user.userId}`;
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (email) return `email:${email}`;
  return `ip:${clientIp(req)}`;
}

const loginNetworkLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientIp(req as AuthedRequest),
  message: {
    error: "Too many sign-in attempts from this network. Please wait a few minutes and try again.",
    code: "LOGIN_RATE_LIMITED",
  },
});
const loginIdentityLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => authIdentityOrIp(req as AuthedRequest),
  message: {
    error: "Sign-in is temporarily paused after several attempts for this account. Please wait a few minutes before trying again.",
    code: "LOGIN_RATE_LIMITED",
  },
});
export const loginLimiter = [loginNetworkLimiter, loginIdentityLimiter];

const otpSendNetworkLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientIp(req as AuthedRequest),
  message: { error: "Too many verification codes were requested from this network. Please try again later." },
});
const otpSendIdentityLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 6,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => authIdentityOrIp(req as AuthedRequest),
  message: { error: "Too many verification codes were requested for this account. Please wait or try again later." },
});
export const otpSendLimiter = [otpSendNetworkLimiter, otpSendIdentityLimiter];

const otpVerifyNetworkLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => clientIp(req as AuthedRequest),
  message: { error: "Too many code-verification attempts from this network. Please wait before retrying." },
});
const otpVerifyIdentityLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => authIdentityOrIp(req as AuthedRequest),
  message: { error: "Too many code-verification attempts for this account. Please wait before retrying." },
});
export const otpVerifyLimiter = [otpVerifyNetworkLimiter, otpVerifyIdentityLimiter];

// ── AI chat usage guard ───────────────────────────────────────────────────
// Every Ask Truvi / Sales Copilot message is a paid model call. Keyed by the
// signed-in user (the route requires login), so one account — or a script
// using it — can't run up the bill. Far above what a person types.
export const aiChatLimiter = makeLimiter(10); // 10 messages / minute
export const aiChatDailyLimiter = makeLimiter(150, 24 * 60 * 60_000); // 150 messages / day

// ── Public enquiry / landing-page forms ────────────────────────────────────
// Open to anonymous visitors (and the enquiry form accepts a file), so cap
// per-IP volume: plenty for a real person, useless for flooding the inbox or
// filling the server's disk.
export const enquiryLimiter = makeLimiter(20, 60 * 60_000); // 20 submissions / hour

// Signed-in privacy and support submissions: discourage spam without blocking normal account use.
export const complianceSubmissionLimiter = makeLimiter(5, 60 * 60_000); // 5 cases / hour per account
