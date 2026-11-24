import { InDevelopmentStub } from "@lang-school/shared";

export function SchedulePage() {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Моё расписание
      </h2>
      <InDevelopmentStub
        title="Раздел «Моё расписание» в разработке"
        description="Расписание предстоящих занятий, аудитории и ссылки на онлайн-уроки."
      />
    </section>
  );
}
