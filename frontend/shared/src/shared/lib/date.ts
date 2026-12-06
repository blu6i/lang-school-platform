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
