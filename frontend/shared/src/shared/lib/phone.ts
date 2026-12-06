/**
 * Удаляет российский префикс (`+7`, `7` или `8`) и возвращает 10 цифр национального номера
 * либо `null`, если строка пуста, содержит иной международный код или неверную длину.
 * @param raw Исходная строка с номером телефона.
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
 * Приводит российский номер телефона к формату E.164 (`+7XXXXXXXXXX`) для запросов API
 * либо возвращает `null`, если ввод пустой или некорректный.
 * @param raw Исходная строка с номером телефона.
 */
export function normalizePhone(raw: string): string | null {
  const digits = extractPhoneDigits(raw);
  return digits ? `+7${digits}` : null;
}

/**
 * Форматирует вводимый номер телефона по маске `(XXX) XXX-XX-XX`, ограничивая его 10 цифрами
 * и отбрасывая префикс `+7`, `7` или `8` при вставке полного номера.
 * @param raw Текущее значение поля ввода телефона.
 */
export function formatPhoneMask(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  const isAlreadyMasked = trimmed.startsWith("(");
  const hasExplicitPlus7 = trimmed.startsWith("+7");
  if (trimmed.startsWith("+") && !hasExplicitPlus7) {
    return raw;
  }

  const source = hasExplicitPlus7 ? trimmed.slice(2) : trimmed;
  let digits = source.replace(/\D/g, "");

  if (
    !isAlreadyMasked &&
    !hasExplicitPlus7 &&
    digits.length >= 11 &&
    (digits.startsWith("7") || digits.startsWith("8"))
  ) {
    digits = digits.slice(1);
  }

  digits = digits.slice(0, 10);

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

/**
 * Форматирует номер телефона по фиксированному шаблону `(___) ___-__-__` с символом `_`
 * на месте незаполненных цифр и отбрасыванием префиксов `+7`, `7` или `8`.
 * @param raw Текущее значение номера телефона.
 */
export function formatPhoneMaskWithSlots(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("+") && !trimmed.startsWith("+7")) {
    return raw;
  }

  const isAlreadyMasked = trimmed.startsWith("(");
  const hasExplicitPlus7 = trimmed.startsWith("+7");
  const source = hasExplicitPlus7 ? trimmed.slice(2) : trimmed;
  let digits = source.replace(/\D/g, "");

  if (
    !isAlreadyMasked &&
    !hasExplicitPlus7 &&
    digits.length >= 11 &&
    (digits.startsWith("7") || digits.startsWith("8"))
  ) {
    digits = digits.slice(1);
  }

  digits = digits.slice(0, 10);
  const padded = digits.padEnd(10, "_");
  return `(${padded.slice(0, 3)}) ${padded.slice(3, 6)}-${padded.slice(6, 8)}-${padded.slice(8, 10)}`;
}

/**
 * Форматирует номер телефона для отображения в интерфейсе в режиме чтения.
 * @param raw Номер телефона из API или пользовательского ввода.
 * @param fallback Значение-заглушка при отсутствии номера.
 */
export function formatPhoneDisplay(raw: string | null | undefined, fallback = "—"): string {
  if (!raw) return fallback;
  const digits = extractPhoneDigits(raw);
  if (!digits) return raw;
  return `+7 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8, 10)}`;
}
