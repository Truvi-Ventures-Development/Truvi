/**
 * Read Gemini configuration defensively.
 *
 * Values may be pasted into Hostinger/VPS environment settings with wrapping
 * quotes or trailing whitespace. Never log or return the key itself.
 */
export function getGeminiKey(): { key: string | undefined; sanitized: boolean } {
  const raw = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!raw) return { key: undefined, sanitized: false };
  const cleaned = raw.trim().replace(/^["']+|["']+$/g, "");
  return { key: cleaned || undefined, sanitized: cleaned !== raw };
}
