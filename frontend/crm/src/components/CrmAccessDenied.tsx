import { Link } from "react-router-dom";

/**
 * Экран-заглушка при отсутствии у роли пользователя прав на просмотр раздела CRM.
 */
export function CrmAccessDenied() {
  return (
    <section className="mx-auto max-w-2xl space-y-3 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-white p-8 text-center">
      <h2 className="text-[20px] font-semibold text-[var(--text-primary,#1a202c)]">
        Нет доступа к разделу
      </h2>
      <p className="text-[14px] leading-[20px] text-[var(--text-secondary,#4a5568)]">
        У вашей роли нет разрешения на просмотр этого раздела CRM.
      </p>
      <Link
        to="/"
        className="inline-flex text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
      >
        Вернуться на рабочий стол
      </Link>
    </section>
  );
}
