import { timingSafeEqual } from "node:crypto";
import { OAuth2Client } from "google-auth-library";

const googleOAuthClient = new OAuth2Client();

export class GoogleSigningKeysUnavailable extends Error {
  constructor() {
    super("Google signing keys are unavailable");
    this.name = "GoogleSigningKeysUnavailable";
  }
}

function isGoogleVerificationUnavailable(error: unknown): boolean {
  const details = error as {
    code?: unknown;
    status?: unknown;
    response?: { status?: unknown };
  } | null;
  const status = Number(details?.response?.status ?? details?.status);
  const code = String(details?.code ?? "");
  return status === 429 || status >= 500 || [
    "ECONNRESET",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "ENOTFOUND",
    "EAI_AGAIN",
  ].includes(code);
}

/** Verify a Google Identity Services ID token and the nonce for this login page. */
export async function verifyGoogleIdToken(
  token: string,
  audience: string,
  expectedNonce: string,
): Promise<{ email: string; subject: string; name?: string }> {
  let payload;
  try {
    const ticket = await googleOAuthClient.verifyIdToken({ idToken: token, audience });
    payload = ticket.getPayload();
  } catch (error) {
    if (isGoogleVerificationUnavailable(error)) throw new GoogleSigningKeysUnavailable();
    throw new Error("Google credential is invalid");
  }

  if (
    !payload ||
    typeof payload.email !== "string" ||
    payload.email_verified !== true ||
    typeof payload.sub !== "string" ||
    !payload.sub
  ) {
    throw new Error("Google account email is not verified");
  }

  const actualNonce = typeof payload.nonce === "string" ? Buffer.from(payload.nonce) : Buffer.alloc(0);
  const expectedNonceBytes = Buffer.from(expectedNonce);
  if (
    actualNonce.length !== expectedNonceBytes.length ||
    !timingSafeEqual(actualNonce, expectedNonceBytes)
  ) {
    throw new Error("Google credential nonce is invalid");
  }

  return {
    email: payload.email,
    subject: payload.sub,
    ...(payload.name ? { name: payload.name } : {}),
  };
}
