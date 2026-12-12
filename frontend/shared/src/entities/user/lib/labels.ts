import type { StatusBadgeStatus } from "../../../shared/ui/status-badge";
import type { ClientListItem, UserRole } from "../types";

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Руководитель",
  manager: "Администратор",
  methodist: "Методист",
  teacher: "Преподаватель",
  student: "Ученик",
  user: "Пользователь",
};

/**
 * Возвращает локализованное название роли пользователя на русском языке.
 *
 * @param role Системный код роли пользователя.
 */
export function formatUserRole(role: UserRole): string {
  return USER_ROLE_LABELS[role];
}

export interface ClientLifecycleBadge {
  /** Статус бейджа для компонента `StatusBadge`. */
  status: StatusBadgeStatus;
  /** Локализованная подпись статуса клиента. */
  label: string;
}

/**
 * Возвращает статус и подпись бейджа для жизненного цикла клиента или представителя.
 *
 * @param status Статус жизненного цикла клиента.
 */
export function getClientLifecycleBadge(
  status: ClientListItem["lifecycle_status"],
): ClientLifecycleBadge {
  if (status === "active") {
    return { status: "active", label: "Активный" };
  }
  if (status === "archived") {
    return { status: "archived", label: "В архиве" };
  }
  if (status === "alumni") {
    return { status: "completed", label: "Выпускник" };
  }
  if (status === "lead") {
    return { status: "in_progress", label: "Новый" };
  }
  return { status: "draft", label: "Черновик" };
}
