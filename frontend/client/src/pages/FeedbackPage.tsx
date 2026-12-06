import { Phone } from "lucide-react";
import { Link } from "react-router-dom";

import { GuestApplicationSection } from "../components/GuestApplicationSection";

/** Публичная страница обратной связи и подачи гостевой заявки на обучение. */
export function FeedbackPage() {
  return (
    <div className="min-h-screen bg-[var(--surface-canvas,#f6f4ef)] text-[var(--text-primary,#1a202c)]">
      <header className="border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-4 lg:px-16">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex size-[34px] items-center justify-center rounded-[8px] bg-[var(--brand-primary,#2d5a4c)] text-[15px] font-bold text-white">
              ЯШ
            </div>
            <span className="text-[17px] font-semibold text-[var(--text-primary,#1a202c)]">
              Языковая школа
            </span>
          </Link>

          <div className="flex items-center gap-5">
            <div className="hidden items-center gap-3 sm:flex">
              <Phone className="size-4 text-[var(--text-secondary,#4a5568)]" />
              <span className="text-[14px] font-semibold">
                +7 (495) 123-45-67
              </span>
              <span className="text-[13px] text-[var(--text-muted,#718096)]">
                Пн–Сб, 09:00–21:00
              </span>
            </div>
            <Link
              to="/login"
              className="text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
            >
              Личный кабинет
            </Link>
          </div>
        </div>
      </header>

      <main className="bg-[var(--surface-card-base,white)] px-6 py-14 lg:px-16">
        <GuestApplicationSection />
      </main>
    </div>
  );
}
