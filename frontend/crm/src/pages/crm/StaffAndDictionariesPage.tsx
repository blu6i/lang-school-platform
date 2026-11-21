import { useDictionaries } from "@lang-school/shared";

export function StaffAndDictionariesPage() {
  const { languages, levels, classrooms, studyFormats, isLoading } = useDictionaries();

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Сотрудники и справочники</h2>
      <p className="text-sm text-slate-600">
        Управление преподавателями, менеджерами и справочниками платформы.
      </p>
      {isLoading ? (
        <p className="text-sm text-slate-500">Загрузка справочников...</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
          <div className="rounded-md border border-slate-200 p-3">
            Языки: {languages.data?.length ?? 0}
          </div>
          <div className="rounded-md border border-slate-200 p-3">
            Уровни: {levels.data?.length ?? 0}
          </div>
          <div className="rounded-md border border-slate-200 p-3">
            Кабинеты: {classrooms.data?.length ?? 0}
          </div>
          <div className="rounded-md border border-slate-200 p-3">
            Форматы: {studyFormats.data?.length ?? 0}
          </div>
        </div>
      )}
    </section>
  );
}
