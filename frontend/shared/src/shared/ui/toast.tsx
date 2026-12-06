import * as React from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

import { cn } from "../lib/utils";

export type ToastVariant = "error" | "success" | "info";

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  notify: (message: string, variant?: ToastVariant, title?: string) => void;
  error: (message: string, title?: string) => void;
  success: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

/** Провайдер контекста всплывающих уведомлений (toast) с автоматическим скрытием. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = React.useCallback(
    (message: string, variant: ToastVariant = "info", title?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, message, variant, title }]);
      window.setTimeout(() => {
        removeToast(id);
      }, 5000);
    },
    [removeToast],
  );

  const value = React.useMemo<ToastContextValue>(
    () => ({
      notify,
      error: (msg, title) => notify(msg, "error", title ?? "Ошибка"),
      success: (msg, title) => notify(msg, "success", title ?? "Готово"),
      info: (msg, title) => notify(msg, "info", title),
    }),
    [notify],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-full max-w-[380px] flex-col gap-2.5"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-[12px] border p-4 shadow-[0px_10px_28px_rgba(26,32,44,0.14)] transition-all",
              t.variant === "error" &&
                "border-[var(--border-error,#f5c6cb)] bg-[var(--status-canceled-bg,#fdf0ed)] text-[var(--status-canceled-fg,#c0392b)]",
              t.variant === "success" &&
                "border-[#a7d7be] bg-[var(--status-live-bg,#ebf5f0)] text-[var(--status-live-fg,#1e6b4d)]",
              t.variant === "info" &&
                "border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] text-[var(--text-primary,#1a202c)]",
            )}
          >
            {t.variant === "error" ? (
              <AlertCircle className="mt-0.5 size-5 shrink-0" />
            ) : t.variant === "success" ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            ) : (
              <Info className="mt-0.5 size-5 shrink-0 text-[var(--brand-primary,#2d5a4c)]" />
            )}

            <div className="min-w-0 flex-1 space-y-0.5">
              {t.title && (
                <p className="text-[13px] font-semibold leading-[18px]">
                  {t.title}
                </p>
              )}
              <p className="break-words text-[13px] leading-[18px] opacity-95">
                {t.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => removeToast(t.id)}
              aria-label="Закрыть уведомление"
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] opacity-70 hover:bg-black/5 hover:opacity-100 cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** Хук доступа к методам показа всплывающих уведомлений (`notify`, `error`, `success`, `info`). */
export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
