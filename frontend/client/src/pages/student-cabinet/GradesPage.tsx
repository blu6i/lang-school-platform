import { InDevelopmentStub } from "@lang-school/shared";

export function GradesPage() {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Успеваемость
      </h2>
      <InDevelopmentStub
        title="Раздел «Успеваемость» в разработке"
        description="Посещаемость занятий, оценки и комментарии преподавателя."
      />
    </section>
  );
}
