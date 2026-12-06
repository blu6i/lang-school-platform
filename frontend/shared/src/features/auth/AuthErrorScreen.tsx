import { Button } from "../../shared/ui/button";

export interface AuthErrorScreenProps {
  onRetry: () => void;
}

/** Экран ошибки загрузки профиля пользователя с кнопкой повторной попытки. */
export function AuthErrorScreen({ onRetry }: AuthErrorScreenProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--surface-canvas,#f6f4ef)] p-6 font-['Inter',sans-serif]">
      <section className="w-full max-w-[460px] space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-white p-8 text-center shadow-[0px_4px_8px_rgba(26,32,44,0.06)]">
        <h1 className="text-[20px] font-semibold text-[var(--text-primary,#1a202c)]">
          Не удалось загрузить профиль
        </h1>
        <p className="text-[14px] leading-[20px] text-[var(--text-secondary,#4a5568)]">
          Сервис временно недоступен. Повторите попытку, не вводя данные повторно.
        </p>
        <Button type="button" variant="primary" size="md" onClick={onRetry}>
          Повторить
        </Button>
      </section>
    </div>
  );
}
