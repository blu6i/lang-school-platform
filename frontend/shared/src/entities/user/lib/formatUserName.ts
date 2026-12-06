export interface FullNameSource {
  last_name?: string | null;
  first_name?: string | null;
  middle_name?: string | null;
  email?: string | null;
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
  if (!user) return fallback;
  const parts = [user.last_name, user.first_name, user.middle_name].filter(
    Boolean,
  );
  return parts.join(" ") || user.email || fallback;
}
