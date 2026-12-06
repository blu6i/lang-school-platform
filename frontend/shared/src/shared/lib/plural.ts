/**
 * Форматирует количество уроков с корректным склонением существительного в русском языке.
 * @param count Количество уроков.
 */
export function formatLessonsCount(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${count} уроков`;
  if (mod10 === 1) return `${count} урок`;
  if (mod10 >= 2 && mod10 <= 4) return `${count} урока`;
  return `${count} уроков`;
}

/**
 * Форматирует возраст в годах с корректным русскоязычным склонением.
 * @param age Возраст в полных годах или пустое значение.
 * @param fallback Запасная строка для пустого значения (по умолчанию `"—"`).
 */
export function formatAgeRu(
  age: number | null | undefined,
  fallback = "—",
): string {
  if (age === null || age === undefined) return fallback;
  const mod100 = age % 100;
  const mod10 = age % 10;
  if (mod100 >= 11 && mod100 <= 19) return `${age} лет`;
  if (mod10 === 1) return `${age} год`;
  if (mod10 >= 2 && mod10 <= 4) return `${age} года`;
  return `${age} лет`;
}
