import { PropertyItem, StatusBadge, useDictionaries } from "@lang-school/shared";

export function StaffAndDictionariesPage() {
  const { languages, levels, classrooms, studyFormats, isLoading } = useDictionaries();

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold text-[var(--text-primary,#1a202c)]">
        Сотрудники и справочники
      </h2>
      <p className="text-sm text-[var(--text-secondary,#4a5568)]">
        Управление преподавателями, менеджерами и справочниками платформы.
      </p>
      {isLoading ? (
        <p className="text-sm text-[var(--text-muted,#718096)]">
          Загрузка справочников...
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
          <PropertyItem label="Языки" className="w-full justify-between">
            <StatusBadge
              status="active"
              showLeadingIcon={false}
              label={String(languages.data?.length ?? 0)}
            />
          </PropertyItem>
          <PropertyItem label="Уровни" className="w-full justify-between">
            <StatusBadge
              status="open_set"
              showLeadingIcon={false}
              label={String(levels.data?.length ?? 0)}
            />
          </PropertyItem>
          <PropertyItem label="Кабинеты" className="w-full justify-between">
            <StatusBadge
              status="in_progress"
              showLeadingIcon={false}
              label={String(classrooms.data?.length ?? 0)}
            />
          </PropertyItem>
          <PropertyItem label="Форматы" className="w-full justify-between">
            <StatusBadge
              status="enrolled"
              showLeadingIcon={false}
              label={String(studyFormats.data?.length ?? 0)}
            />
          </PropertyItem>
        </div>
      )}
    </section>
  );
}
