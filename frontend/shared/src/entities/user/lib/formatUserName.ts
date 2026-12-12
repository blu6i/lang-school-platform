export interface FullNameSource {
  full_name?: string | null;
  last_name?: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  email?: string | null;
}

/**
 * Извлекает полное ФИО из строки или объекта пользователя с откатом на email или fallback.
 *
 * @param source Строка с ФИО либо объект пользователя.
 * @param fallback Значение по умолчанию, если имя и email отсутствуют.
 */
export function resolveUserFullName(
  source: string | FullNameSource | null | undefined,
  fallback = "—",
): string {
  if (!source) return fallback;
  if (typeof source === "string") {
    return source.trim() || fallback;
  }
  const parts = [source.last_name, source.first_name, source.middle_name]
    .map((part) => part?.trim())
    .filter(Boolean);
  if (parts.length > 0) {
    return parts.join(" ");
  }
  if (source.full_name?.trim()) {
    return source.full_name.trim();
  }
  return source.email?.trim() || fallback;
}

/**
 * Форматирует полное имя пользователя (ФИО) с откатом на email или значение по умолчанию.
 *
 * @param user Объект с частями ФИО и email пользователя.
 * @param fallback Значение по умолчанию, если имя и email отсутствуют.
 */
export function formatUserFullName(
  user: FullNameSource | null | undefined,
  fallback = "Пользователь",
): string {
  return resolveUserFullName(user, fallback);
}

/**
 * Форматирует ФИО в сокращённый вид «Фамилия И. О.» из строки или объекта пользователя.
 *
 * @param source Строка с полным ФИО либо объект пользователя с отдельными полями.
 * @param fallback Значение по умолчанию, если имя и email отсутствуют.
 */
export function formatUserShortName(
  source: string | FullNameSource | null | undefined,
  fallback = "—",
): string {
  if (!source) return fallback;

  if (typeof source === "string") {
    const trimmed = source.trim();
    if (!trimmed) return fallback;
    const parts = trimmed.split(/\s+/);
    if (parts.length === 1) return parts[0];
    const [lastName, firstName, middleName] = parts;
    const initials = [firstName, middleName]
      .filter(Boolean)
      .map((part) => `${part.charAt(0).toUpperCase()}.`)
      .join(" ");
    return initials ? `${lastName} ${initials}` : lastName;
  }

  const last = source.last_name?.trim();
  const first = source.first_name?.trim();
  const middle = source.middle_name?.trim();

  if (last) {
    const initials = [first, middle]
      .filter(Boolean)
      .map((part) => `${part!.charAt(0).toUpperCase()}.`)
      .join(" ");
    return initials ? `${last} ${initials}` : last;
  }

  if (first || middle) {
    return [first, middle].filter(Boolean).join(" ");
  }

  if (source.full_name?.trim()) {
    return formatUserShortName(source.full_name, fallback);
  }

  return source.email?.trim() || fallback;
}
