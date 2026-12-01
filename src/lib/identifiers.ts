/**
 * Normalisation of phone numbers and mobile-money identifiers.
 * Shared by browser (instant feedback) and server (authoritative).
 * Default country is Somaliland/Somalia (+252).
 */
export const MOBILE_MONEY_PROVIDERS = ["zaad", "edahab", "evcplus", "bank", "other"] as const;
export type MobileMoneyProvider = (typeof MOBILE_MONEY_PROVIDERS)[number];

export function normalizePhone(input: string, defaultCc = "252"): string | null {
  let s = input.trim().replace(/[\s().\-/]/g, "");
  if (!s) return null;
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (!s.startsWith("+")) {
    if (!/^\d+$/.test(s)) return null;
    if (s.startsWith(defaultCc) && s.length >= 11) s = `+${s}`;
    else if (s.startsWith("0")) s = `+${defaultCc}${s.slice(1)}`;
    else s = `+${defaultCc}${s}`;
  }
  return /^\+[1-9]\d{6,14}$/.test(s) ? s : null;
}

/** Wallets that are addressed by phone number are stored in E.164 form. */
export function normalizeAccount(provider: MobileMoneyProvider, input: string): string | null {
  if (provider === "zaad" || provider === "edahab" || provider === "evcplus") return normalizePhone(input);
  const s = input
    .trim()
    .toUpperCase()
    .replace(/[\s.\-/]/g, "");
  return /^[0-9A-Z+]{4,34}$/.test(s) ? s : null;
}

/** For display in staff screens: keep country code and last 3 digits visible. */
export function maskIdentifier(v: string): string {
  if (v.length <= 6) return "•".repeat(v.length);
  return `${v.slice(0, 4)}${"•".repeat(Math.max(0, v.length - 7))}${v.slice(-3)}`;
}
