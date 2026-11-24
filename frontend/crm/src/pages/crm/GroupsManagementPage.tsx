import { InDevelopmentStub } from "@lang-school/shared";

export function GroupsManagementPage() {
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Управление группами
      </h2>
      <InDevelopmentStub
        title="Раздел «Управление группами» в разработке"
        description="Создание учебных групп, назначение преподавателей, кабинетов и расписания."
      />
    </section>
  );
}
