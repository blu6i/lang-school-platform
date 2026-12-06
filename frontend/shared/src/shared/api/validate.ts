import type { z } from "zod";

/**
 * Проверяет ответ API по Zod-схеме и возвращает провалидированные данные.
 * @param schema Zod-схема ожидаемого контракта ответа.
 * @param data Сырые данные, полученные от сервера.
 * @param endpoint Путь эндпоинта для диагностического сообщения об ошибке.
 */
export function parseApiResponse<T>(
  schema: z.ZodType<T>,
  data: unknown,
  endpoint: string,
): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(`Invalid API response contract: ${endpoint}`);
  }
  return result.data;
}
