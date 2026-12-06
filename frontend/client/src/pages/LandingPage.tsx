import { BookOpen, Globe, GraduationCap, Phone, Users } from "lucide-react";
import { useNavigate } from "react-router-dom";

import {
  Button,
  StatusBadge,
  useLanguages,
  useLevels,
  useStudyFormats,
} from "@lang-school/shared";

import { GuestApplicationSection } from "../components/GuestApplicationSection";

/** Публичная посадочная страница языковой школы с описанием программ, форматов обучения и формой заявки. */
export function LandingPage() {
  const navigate = useNavigate();
  const languages = useLanguages();
  const levels = useLevels();
  const studyFormats = useStudyFormats();

  const scrollToForm = () => {
    document
      .getElementById("feedback-form")
      ?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-[var(--surface-canvas,#f6f4ef)] text-[var(--text-primary,#1a202c)]">
      {/* Public Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)]/95 px-6 py-4 backdrop-blur lg:px-16">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-[34px] items-center justify-center rounded-[8px] bg-[var(--brand-primary,#2d5a4c)] text-[15px] font-bold text-white">
              ЯШ
            </div>
            <span className="text-[17px] font-semibold text-[var(--text-primary,#1a202c)]">
              Языковая школа
            </span>
          </div>

          <nav className="hidden items-center gap-6 text-[14px] font-medium text-[var(--text-secondary,#4a5568)] md:flex">
            <a href="#programs" className="hover:text-[var(--text-primary,#1a202c)]">
              Программы
            </a>
            <a href="#formats" className="hover:text-[var(--text-primary,#1a202c)]">
              Форматы
            </a>
            <a
              href="#feedback-form"
              className="hover:text-[var(--text-primary,#1a202c)]"
            >
              Оставить заявку
            </a>
          </nav>

          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2 lg:flex">
              <Phone className="size-4 text-[var(--text-secondary,#4a5568)]" />
              <span className="text-[14px] font-semibold">
                +7 (495) 123-45-67
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate("/login")}
            >
              Войти в кабинет
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-16 lg:px-16 lg:py-20">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-10 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-5">
            <StatusBadge
              status="open_set"
              label="Набор в группы открыт · Осень–Зима"
            />
            <h1 className="text-[36px] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--text-primary,#1a202c)] sm:text-[44px]">
              Изучайте иностранные языки в удобном темпе и формате
            </h1>
            <p className="text-[16px] leading-[1.6] text-[var(--text-secondary,#4a5568)]">
              Курсы для взрослых, подростков и детей от уровня A1 до C2.
              Небольшие группы до 6 человек, опытные преподаватели, отслеживание
              прогресса и сертификат по окончании обучения.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button variant="primary" size="lg" onClick={scrollToForm}>
                Оставить заявку на обучение
              </Button>
              <Button
                variant="tertiary"
                size="lg"
                onClick={() => navigate("/login")}
              >
                Личный кабинет ученика
              </Button>
            </div>
          </div>

          <div className="grid w-full grid-cols-2 gap-4 lg:max-w-[420px]">
            <div className="rounded-[14px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-5">
              <Users className="mb-3 size-6 text-[var(--brand-primary,#2d5a4c)]" />
              <p className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
                до 6 чел.
              </p>
              <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                в мини-группах для живой практики
              </p>
            </div>
            <div className="rounded-[14px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-5">
              <Globe className="mb-3 size-6 text-[var(--brand-primary,#2d5a4c)]" />
              <p className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
                {languages.data?.length ?? 5}+ языков
              </p>
              <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                программы для любых целей
              </p>
            </div>
            <div className="rounded-[14px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-5">
              <BookOpen className="mb-3 size-6 text-[var(--brand-primary,#2d5a4c)]" />
              <p className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
                A1 – C2
              </p>
              <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                уровни по шкале CEFR
              </p>
            </div>
            <div className="rounded-[14px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-5">
              <GraduationCap className="mb-3 size-6 text-[var(--brand-primary,#2d5a4c)]" />
              <p className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
                Сертификат
              </p>
              <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                по итогам завершения курса
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Programs & Formats */}
      <section
        id="programs"
        className="border-b border-[var(--border-subtle,#ebe8df)] px-6 py-14 lg:px-16"
      >
        <div className="mx-auto max-w-6xl space-y-8">
          <div className="space-y-2">
            <h2 className="text-[26px] font-bold text-[var(--text-primary,#1a202c)]">
              Направления и форматы обучения
            </h2>
            <p className="text-[15px] text-[var(--text-secondary,#4a5568)]">
              Выберите язык, уровень подготовки и удобный формат занятий.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-3 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
              <h3 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Доступные языки
              </h3>
              <div className="flex flex-wrap gap-2">
                {(languages.data ?? []).map((lang) => (
                  <StatusBadge
                    key={lang.id}
                    status="active"
                    showLeadingIcon={false}
                    label={lang.name}
                  />
                ))}
              </div>
              <h4 className="pt-2 text-[14px] font-medium text-[var(--text-secondary,#4a5568)]">
                Уровни подготовки
              </h4>
              <div className="flex flex-wrap gap-2">
                {(levels.data ?? []).map((lvl) => (
                  <StatusBadge
                    key={lvl.id}
                    status="draft"
                    showLeadingIcon={false}
                    label={`${lvl.code} · ${lvl.name}`}
                  />
                ))}
              </div>
            </div>

            <div
              id="formats"
              className="space-y-3 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6"
            >
              <h3 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Форматы обучения
              </h3>
              <div className="flex flex-wrap gap-2">
                {(studyFormats.data ?? []).map((fmt) => (
                  <StatusBadge
                    key={fmt.id}
                    status="open_set"
                    showLeadingIcon={false}
                    label={fmt.name}
                  />
                ))}
              </div>
              <p className="pt-2 text-[14px] leading-[1.5] text-[var(--text-secondary,#4a5568)]">
                Очные занятия в оборудованных аудиториях, онлайн-уроки с
                преподавателем или гибридный формат. Запишитесь на бесплатную
                консультацию ниже — мы подберём оптимальное расписание.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Guest Application Form Section */}
      <section className="bg-[var(--surface-card-base,white)] px-6 py-16 lg:px-16">
        <GuestApplicationSection />
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-canvas,#f6f4ef)] px-6 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
        © {new Date().getFullYear()} Языковая школа · График работы: Пн–Сб,
        09:00–21:00
      </footer>
    </div>
  );
}
