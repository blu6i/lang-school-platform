/**
 * Преобразует строку с датой в российском формате `ДД.ММ.ГГГГ` в календарную дату ISO (`ГГГГ-ММ-ДД`).
 * @param raw Исходная строка даты в формате `ДД.ММ.ГГГГ`.
 */
export function parseRuDateToIso(raw: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(raw.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (
    date.getFullYear() !== Number(year) ||
    date.getMonth() !== Number(month) - 1 ||
    date.getDate() !== Number(day)
  ) {
    return null;
  }
  return `${year}-${month}-${day}`;
}

/**
 * Форматирует локальный объект `Date` в календарную строку `YYYY-MM-DD` без смещения часового пояса.
 * @param date Локальная дата.
 */
export function toIsoDateLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
