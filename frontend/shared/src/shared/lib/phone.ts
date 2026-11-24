/**
 * Strips a Russian country/national prefix (`+7`, `7`, or `8`) from a phone
 * string and returns the 10-digit national number, or `null` if the input is
 * empty, uses a non-`+7` international prefix, or does not contain 10 digits.
 */
export function extractPhoneDigits(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let source = trimmed;
  const hasExplicitPlus = trimmed.startsWith("+");
  if (hasExplicitPlus) {
    if (!trimmed.startsWith("+7")) {
      return null;
    }
    source = trimmed.slice(2);
  }

  let digits = source.replace(/\D/g, "");
  if (!hasExplicitPlus && digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    digits = digits.slice(1);
  }

  return digits.length === 10 ? digits : null;
}

/**
 * Normalizes a Russian phone number into E.164 `+7XXXXXXXXXX` format for API
 * requests, or returns `null` when the input is empty or invalid.
 */
export function normalizePhone(raw: string): string | null {
  const digits = extractPhoneDigits(raw);
  return digits ? `+7${digits}` : null;
}

/**
 * Formats a phone input value as `(XXX) XXX-XX-XX` without silently
 * truncating invalid-length numbers or stripping non-`+7` country codes.
 */
export function formatPhoneMask(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const hasExplicitPlus = trimmed.startsWith("+");
  if (hasExplicitPlus && !trimmed.startsWith("+7")) {
    return raw;
  }

  const source = hasExplicitPlus ? trimmed.slice(2) : trimmed;
  let digits = source.replace(/\D/g, "");

  if (!hasExplicitPlus && digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    digits = digits.slice(1);
  }

  if (digits.length > 10) {
    return raw;
  }

  if (!digits) return "";
  const p1 = digits.slice(0, 3);
  const p2 = digits.slice(3, 6);
  const p3 = digits.slice(6, 8);
  const p4 = digits.slice(8, 10);
  let out = `(${p1}`;
  if (p1.length === 3) out += ")";
  if (p2) out += ` ${p2}`;
  if (p3) out += `-${p3}`;
  if (p4) out += `-${p4}`;
  return out;
}
