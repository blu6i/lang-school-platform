export interface AuthLoadingScreenProps {
  message?: string;
}

/** Полноэкранный индикатор загрузки состояния авторизации. */
export function AuthLoadingScreen({
  message = "Загрузка...",
}: AuthLoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-[var(--surface-canvas,#f6f4ef)] text-[14px] text-[var(--text-secondary,#4a5568)]"
    >
      {message}
    </div>
  );
}
