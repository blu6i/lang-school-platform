import axios from "axios";

interface ApiErrorData {
  code?: unknown;
  detail?: unknown;
  request_id?: unknown;
}

/**
 * Извлекает HTTP-статус ответа из ошибки Axios.
 * @param err Перехваченный объект ошибки.
 */
function getStatus(err: unknown): number | undefined {
  return axios.isAxiosError(err) ? err.response?.status : undefined;
}

/**
 * Извлекает тело ответа об ошибке API в виде объекта.
 * @param err Перехваченный объект ошибки.
 */
function getData(err: unknown): ApiErrorData | null {
  if (!axios.isAxiosError(err) || !err.response?.data) return null;
  const data: unknown = err.response.data;
  return data && typeof data === "object" ? (data as ApiErrorData) : null;
}

/**
 * Возвращает безопасное для показа пользователю сообщение об ошибке API.
 * @param err Перехваченный объект ошибки запроса.
 * @param fallback Резервное сообщение, если текст ошибки не удалось извлечь.
 */
export function extractApiError(err: unknown, fallback: string): string {
  const status = getStatus(err);
  if (status === 401) {
    if (axios.isAxiosError(err) && err.config?.url?.includes("/auth/login")) {
      return fallback;
    }
    return "Сессия завершена. Войдите снова.";
  }
  if (status === 403) return "У вас нет доступа к этой операции.";
  if (status === 404) return "Запрашиваемый объект не найден.";
  if (status === 409) return "Операция конфликтует с текущими данными.";
  if (status === 429) return "Слишком много запросов. Попробуйте позже.";
  if (status !== undefined && status >= 500) {
    return "Сервис временно недоступен. Попробуйте позже.";
  }

  const data = getData(err);
  if (!data) return fallback;

  const findMessage = (node: unknown): string | null => {
    if (typeof node === "string" && node.trim()) {
      return node;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        const msg = findMessage(item);
        if (msg) return msg;
      }
      return null;
    }
    if (node && typeof node === "object") {
      const record = node as Record<string, unknown>;
      if (typeof record.detail === "string" && record.detail.trim()) {
        return record.detail;
      }
      for (const [key, val] of Object.entries(record)) {
        if (key === "code" || key === "request_id") continue;
        const msg = findMessage(val);
        if (msg) return msg;
      }
    }
    return null;
  };

  return findMessage(data) ?? fallback;
}
