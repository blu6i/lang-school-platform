import type { UserRole } from "../types";

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: "Старший администратор",
  manager: "Менеджер",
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
