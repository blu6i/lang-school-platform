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
 * Форматирует ISO-дату в русскоязычный формат `ДД.ММ.ГГГГ`.
 * @param value Строка даты в формате ISO или пустое значение.
 * @param fallback Запасная строка для пустого значения (по умолчанию `"—"`).
 */
export function formatIsoDateRu(
  value: string | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("ru-RU");
}

/**
 * Форматирует ISO-дату и время в русскоязычное представление `ДД.ММ.ГГГГ, ЧЧ:ММ`.
 * @param value Строка даты и времени в формате ISO или пустое значение.
 * @param fallback Запасная строка для пустого значения (по умолчанию `"—"`).
 */
export function formatIsoDateTimeRu(
  value: string | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Преобразует календарную дату формата `YYYY-MM-DD` в строку `ДД.ММ.ГГГГ` без учёта часового пояса.
 * @param value Календарная дата в формате `YYYY-MM-DD` или пустое значение.
 * @param fallback Запасная строка для пустого значения (по умолчанию `"—"`).
 */
export function formatIsoCalendarDateRu(
  value: string | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

/**
 * Дополняет целое число ведущим нулём до двух знаков.
 * @param value Исходное число.
 */
export function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

export interface FormatTimeRangeOptions {
  /** Разделитель между временем начала и окончания (по умолчанию `"–"`). */
  separator?: string;
  /** Запасная строка при некорректной дате (по умолчанию `""`). */
  fallback?: string;
}

/**
 * Форматирует временной интервал между двумя ISO-метками в строку `ЧЧ:ММ<separator>ЧЧ:ММ`.
 * @param startIso Время начала интервала в формате ISO.
 * @param endIso Время окончания интервала в формате ISO.
 * @param options Настройки разделителя и запасного значения.
 */
export function formatTimeRange(
  startIso: string,
  endIso: string,
  options: FormatTimeRangeOptions = {},
): string {
  const { separator = "–", fallback = "" } = options;
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return fallback;
  }
  const formatTime = (date: Date) =>
    date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  return `${formatTime(start)}${separator}${formatTime(end)}`;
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

/**
 * Форматирует ISO-дату в русскоязычный формат `ДД.ММ.ГГГГ`.
 * @param value Строка даты в формате ISO или пустое значение.
 * @param fallback Запасная строка для пустого значения (по умолчанию `"—"`).
 */
export function formatIsoDateRu(
  value: string | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("ru-RU");
}

/**
 * Форматирует ISO-дату и время в русскоязычное представление `ДД.ММ.ГГГГ, ЧЧ:ММ`.
 * @param value Строка даты и времени в формате ISO или пустое значение.
 * @param fallback Запасная строка для пустого значения (по умолчанию `"—"`).
 */
export function formatIsoDateTimeRu(
  value: string | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Преобразует календарную дату формата `YYYY-MM-DD` в строку `ДД.ММ.ГГГГ` без учёта часового пояса.
 * @param value Календарная дата в формате `YYYY-MM-DD` или пустое значение.
 * @param fallback Запасная строка для пустого значения (по умолчанию `"—"`).
 */
export function formatIsoCalendarDateRu(
  value: string | null | undefined,
  fallback = "—",
): string {
  if (!value) return fallback;
  const parts = value.split("-");
  if (parts.length !== 3) return value;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

/**
 * Дополняет целое число ведущим нулём до двух знаков.
 * @param value Исходное число.
 */
export function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

export interface FormatTimeRangeOptions {
  /** Разделитель между временем начала и окончания (по умолчанию `"–"`). */
  separator?: string;
  /** Запасная строка при некорректной дате (по умолчанию `""`). */
  fallback?: string;
}

/**
 * Форматирует временной интервал между двумя ISO-метками в строку `ЧЧ:ММ<separator>ЧЧ:ММ`.
 * @param startIso Время начала интервала в формате ISO.
 * @param endIso Время окончания интервала в формате ISO.
 * @param options Настройки разделителя и запасного значения.
 */
export function formatTimeRange(
  startIso: string,
  endIso: string,
  options: FormatTimeRangeOptions = {},
): string {
  const { separator = "–", fallback = "" } = options;
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return fallback;
  }
  const formatTime = (date: Date) =>
    date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  return `${formatTime(start)}${separator}${formatTime(end)}`;
}
