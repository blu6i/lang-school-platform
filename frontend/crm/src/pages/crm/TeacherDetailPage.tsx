import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Edit3,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  addTeacherQualification,
  AvailabilityMatrix,
  BackBreadcrumb,
  Button,
  changeTeacherStatus,
  type ChangeTeacherStatusPayload,
  DataTable,
  type DataTableColumn,
  type DateRangeValue,
  deleteTeacherQualification,
  extractApiError,
  FilterChip,
  formatPhoneDisplay,
  formatPhoneMask,
  formatUserFullName,
  getCurrentWeekDateRange,
  getTeacherAvailability,
  getTeacherById,
  getTeacherGroups,
  Input,
  MultiSelectFilterField,
  normalizePhone,
  parseRuDateToIso,
  StatusBadge,
  type StatusBadgeStatus,
  type StudyGroupItem,
  TableFilterMenu,
  type TeacherQualification,
  type TeacherQualificationInput,
  updateTeacher,
  updateTeacherQualification,
  useAuth,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  TeacherQualificationModal,
  TeacherStatusModal,
} from "../../components/TeacherModals";

type DetailTabId = "passport" | "availability" | "groups";

/**
 * Преобразует локальный объект Date в строку формата YYYY-MM-DD.
 *
 * @param d Локальная дата.
 */
function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Форматирует ISO-дату в русскоязычный формат (ДД.ММ.ГГГГ).
 *
 * @param iso Дата в формате ISO.
 */
function formatDateRu(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU");
}

/**
 * Форматирует ISO-дату и время в русскоязычное представление (ДД.ММ.ГГГГ, ЧЧ:ММ).
 *
 * @param iso Дата и время в формате ISO.
 */
function formatDateTimeRu(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Форматирует возраст в годах с корректным русскоязычным склонением.
 *
 * @param age Возраст в полных годах или null.
 */
function formatAgeRu(age: number | null): string {
  if (age === null) return "—";
  const mod100 = age % 100;
  const mod10 = age % 10;
  if (mod100 >= 11 && mod100 <= 19) return `${age} лет`;
  if (mod10 === 1) return `${age} год`;
  if (mod10 >= 2 && mod10 <= 4) return `${age} года`;
  return `${age} лет`;
}

/**
 * Форматирует ISO-дату в короткий заголовок дня недели на русском языке.
 *
 * @param isoDate Дата в формате YYYY-MM-DD.
 */
function formatDayHeaderRu(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Страница карточки преподавателя с паспортом, занятостью и назначенными группами. */
export function TeacherDetailPage() {
  const { id } = useParams<{ id: string }>();
  const teacherId = Number(id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasRole } = useAuth();
  const { languages, levels } = useDictionaries();
  const languagesList = React.useMemo(() => languages.data ?? [], [languages.data]);
  const levelsList = React.useMemo(() => levels.data ?? [], [levels.data]);

  const canManage = hasRole(["admin", "manager"]);

  const [activeTab, setActiveTab] = React.useState<DetailTabId>("passport");

  // Block-level edit state for personal & contact info
  const [editingPersonal, setEditingPersonal] = React.useState(false);
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");

  // Modals
  const [statusModalOpen, setStatusModalOpen] = React.useState(false);
  const [qualModal, setQualModal] = React.useState<{
    mode: "create" | "edit";
    item?: TeacherQualification;
  } | null>(null);

  // Availability filters
  const defaultWeek = React.useMemo(() => getCurrentWeekDateRange(), []);
  const [dateRange, setDateRange] = React.useState<DateRangeValue>(defaultWeek);
  const dateFrom = dateRange.start ? toIsoDateLocal(dateRange.start) : "";
  const dateTo = dateRange.end ? toIsoDateLocal(dateRange.end) : "";

  // Groups filters
  const [groupsSearch, setGroupsSearch] = React.useState("");
  const [groupsFilterOpen, setGroupsFilterOpen] = React.useState(false);
  const [groupsStatusFilters, setGroupsStatusFilters] = React.useState<string[]>([]);

  const teacherQuery = useQuery({
    queryKey: ["teacher", teacherId],
    queryFn: () => getTeacherById(teacherId),
    enabled: Number.isFinite(teacherId) && teacherId > 0,
  });

  const availabilityQuery = useQuery({
    queryKey: ["teacher", teacherId, "availability", dateFrom, dateTo],
    queryFn: () =>
      getTeacherAvailability(teacherId, {
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
    enabled:
      Number.isFinite(teacherId) &&
      teacherId > 0 &&
      activeTab === "availability",
  });

  const groupsQuery = useQuery({
    queryKey: ["teacher", teacherId, "groups", groupsSearch.trim()],
    queryFn: () =>
      getTeacherGroups(teacherId, {
        search: groupsSearch.trim() || undefined,
        page_size: 100,
      }),
    enabled:
      Number.isFinite(teacherId) && teacherId > 0 && activeTab === "groups",
  });

  const invalidateTeacher = () => {
    void queryClient.invalidateQueries({ queryKey: ["teacher", teacherId] });
    void queryClient.invalidateQueries({ queryKey: ["teachers"] });
  };

  const startEditingPersonal = () => {
    const t = teacherQuery.data;
    if (!t) return;
    setLastName(t.last_name);
    setFirstName(t.first_name);
    setMiddleName(t.middle_name ?? "");
    setBirthDate(t.birth_date ? formatDateRu(t.birth_date) : "");
    setPhone(t.phone ? formatPhoneMask(t.phone) : "");
    setEmail(t.email ?? "");
    setEditingPersonal(true);
  };

  const updatePersonalMutation = useMutation({
    mutationFn: (payload: Parameters<typeof updateTeacher>[1]) =>
      updateTeacher(teacherId, payload),
    onSuccess: () => {
      toast.success("Персональные данные обновлены.");
      setEditingPersonal(false);
      invalidateTeacher();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось сохранить изменения."));
    },
  });

  const statusMutation = useMutation({
    mutationFn: (payload: ChangeTeacherStatusPayload) =>
      changeTeacherStatus(teacherId, payload),
    onSuccess: () => {
      toast.success("Статус преподавателя обновлён.");
      setStatusModalOpen(false);
      invalidateTeacher();
      void queryClient.invalidateQueries({
        queryKey: ["teacher", teacherId, "availability"],
      });
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось изменить статус."));
    },
  });

  const saveQualificationMutation = useMutation({
    mutationFn: async ({
      mode,
      qualificationId,
      payload,
    }: {
      mode: "create" | "edit";
      qualificationId?: number;
      payload: TeacherQualificationInput;
    }) => {
      if (mode === "edit" && qualificationId) {
        return updateTeacherQualification(teacherId, qualificationId, payload);
      }
      return addTeacherQualification(teacherId, payload);
    },
    onSuccess: () => {
      toast.success("Языковая компетенция сохранена.");
      setQualModal(null);
      invalidateTeacher();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось сохранить компетенцию."));
    },
  });

  const deleteQualificationMutation = useMutation({
    mutationFn: (qualificationId: number) =>
      deleteTeacherQualification(teacherId, qualificationId),
    onSuccess: () => {
      toast.success("Языковая компетенция удалена.");
      invalidateTeacher();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось удалить компетенцию."));
    },
  });

  const handleSavePersonal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastName.trim() || !firstName.trim()) {
      toast.error("Укажите фамилию и имя преподавателя.");
      return;
    }
    const isoBirthDate = parseRuDateToIso(birthDate);
    if (!isoBirthDate) {
      toast.error("Укажите корректную дату рождения в формате ДД.ММ.ГГГГ.");
      return;
    }
    const normalizedPhone = normalizePhone(phone) ?? "";
    if (!/^\+7\d{10}$/.test(normalizedPhone)) {
      toast.error("Введите корректный российский номер телефона.");
      return;
    }
    updatePersonalMutation.mutate({
      last_name: lastName.trim(),
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      birth_date: isoBirthDate,
      phone: normalizedPhone,
      email: email.trim() || null,
    });
  };

  if (teacherQuery.isLoading) {
    return (
      <div className="rounded-[12px] border border-[#ebe8df] bg-white p-8 text-center text-[14px] text-[#718096]">
        Загрузка профиля преподавателя...
      </div>
    );
  }

  if (teacherQuery.isError || !teacherQuery.data) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-[12px] border border-[#ebe8df] bg-white p-8 text-center">
        <p className="text-[15px] font-medium text-[#1a202c]">
          Преподаватель не найден или доступ ограничен.
        </p>
        {canManage && (
          <Link to="/teachers">
            <Button variant="outline">Вернуться к списку</Button>
          </Link>
        )}
      </div>
    );
  }

  const teacher = teacherQuery.data;
  const teacherName = teacher.full_name || formatUserFullName(teacher);
  const groups = groupsQuery.data?.results ?? [];
  const filteredGroups =
    groupsStatusFilters.length > 0
      ? groups.filter((g) => groupsStatusFilters.includes(g.lifecycle_status))
      : groups;

  const groupsColumns: DataTableColumn<StudyGroupItem>[] = [
    {
      key: "name",
      header: "Группа",
      render: (row) => (
        <span className="font-medium text-[var(--text-primary,#1a202c)]">
          {row.name}
        </span>
      ),
    },
    {
      key: "language_level",
      header: "Язык и уровень",
      render: (row) => (
        <span className="text-[var(--text-secondary,#4a5568)]">
          {[row.language_name, row.level_code].filter(Boolean).join(" · ") || "—"}
        </span>
      ),
    },
    {
      key: "schedule",
      header: "Расписание",
      render: (row) => (
        <span className="text-[var(--text-secondary,#4a5568)]">
          {row.schedule_summary || "Не указано"}
        </span>
      ),
    },
    {
      key: "students",
      header: "Ученики",
      render: (row) => (
        <span className="font-medium text-[var(--text-primary,#1a202c)]">
          {row.enrolled_count ?? 0} / {row.capacity}
        </span>
      ),
    },
    {
      key: "status",
      header: "Статус",
      render: (row) => (
        <StatusBadge status={row.lifecycle_status as StatusBadgeStatus} />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        {canManage && (
          <BackBreadcrumb
            backTo="/teachers"
            backLabel="Преподаватели"
            currentLabel={teacherName}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] font-bold tracking-tight text-[#1a202c]">
              {teacherName}
            </h1>
            <StatusBadge status={teacher.status} />
          </div>

          {canManage && (
            <Button variant="outline" onClick={() => setStatusModalOpen(true)}>
              <RefreshCw className="h-4 w-4" />
              Изменить статус
            </Button>
          )}
        </div>
      </div>

      {/* Pill Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "passport", label: "Паспорт" },
            { id: "availability", label: "Расписание уроков" },
            { id: "groups", label: "Список групп" },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={
                active
                  ? "cursor-pointer rounded-[8px] bg-[#2d5a4c] px-4 py-2 text-[13px] font-medium text-white transition-colors"
                  : "cursor-pointer rounded-[8px] border border-[#ebe8df] bg-white px-4 py-2 text-[13px] font-medium text-[#4a5568] transition-colors hover:border-[#d9d5ca] hover:text-[#1a202c]"
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "passport" && (
        <div className="flex flex-col gap-5">
          {teacher.active_unavailability && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#b86b1b]/30 bg-[#fdf6ed] px-5 py-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-[14px] font-semibold text-[#8c4f11]">
                  {teacher.active_unavailability.unavailability_type === "sick_leave"
                    ? "Действующий больничный"
                    : "Действующий отпуск"}
                  :{" "}
                  {formatDateTimeRu(teacher.active_unavailability.unavailable_from)}{" "}
                  —{" "}
                  {formatDateTimeRu(teacher.active_unavailability.unavailable_to)}
                </span>
                {teacher.active_unavailability.description && (
                  <span className="text-[13px] text-[#718096]">
                    {teacher.active_unavailability.description}
                  </span>
                )}
              </div>
              {canManage && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setStatusModalOpen(true)}
                >
                  Обновить период
                </Button>
              )}
            </div>
          )}

          {/* Block 1: Personal & contact info (own Edit button per block rule) */}
          <section className="flex flex-col gap-5 rounded-[12px] border border-[#ebe8df] bg-white p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[16px] font-semibold text-[#1a202c]">
                Персональные и контактные данные
              </h2>
              {canManage && !editingPersonal && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={startEditingPersonal}
                >
                  <Edit3 className="h-4 w-4" />
                  Редактировать
                </Button>
              )}
            </div>

            {editingPersonal ? (
              <form onSubmit={handleSavePersonal} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Input
                    label="Фамилия"
                    required
                    maxLength={48}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                  <Input
                    label="Имя"
                    required
                    maxLength={48}
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                  <Input
                    label="Отчество"
                    maxLength={64}
                    value={middleName}
                    onChange={(e) => setMiddleName(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Input
                    label="Дата рождения"
                    required
                    fieldType="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    supportingText="Формат: ДД.ММ.ГГГГ"
                  />
                  <Input
                    label="Телефон"
                    required
                    fieldType="phone"
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneMask(e.target.value))}
                  />
                  <Input
                    label="Email"
                    fieldType="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingPersonal(false)}
                    disabled={updatePersonalMutation.isPending}
                  >
                    Отмена
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={updatePersonalMutation.isPending}
                  >
                    {updatePersonalMutation.isPending
                      ? "Сохранение..."
                      : "Сохранить"}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#718096]">Фамилия</span>
                  <span className="text-[14px] font-medium text-[#1a202c]">
                    {teacher.last_name || "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#718096]">Имя</span>
                  <span className="text-[14px] font-medium text-[#1a202c]">
                    {teacher.first_name || "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#718096]">Отчество</span>
                  <span className="text-[14px] font-medium text-[#1a202c]">
                    {teacher.middle_name || "—"}
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#718096]">Дата рождения</span>
                  <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#1a202c]">
                    <Calendar className="size-4 text-[#718096]" />
                    {teacher.birth_date ? formatDateRu(teacher.birth_date) : "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#718096]">Возраст</span>
                  <span className="text-[14px] font-medium text-[#1a202c]">
                    {formatAgeRu(teacher.age)}
                  </span>
                </div>
                <div className="hidden sm:block" />

                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#718096]">
                    Основной телефон
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#1a202c]">
                    <Phone className="size-4 text-[#718096]" />
                    {teacher.phone ? formatPhoneDisplay(teacher.phone) : "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[#718096]">
                    Электронная почта
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#1a202c]">
                    <Mail className="size-4 text-[#718096]" />
                    {teacher.email || "Не указана"}
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* Block 2: Language qualifications */}
          <section className="flex flex-col gap-4 rounded-[12px] border border-[#ebe8df] bg-white p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[16px] font-semibold text-[#1a202c]">
                Квалификационные и языковые компетенции
              </h2>
              {canManage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setQualModal({ mode: "create" })}
                >
                  <Plus className="h-4 w-4" />
                  Добавить компетенцию
                </Button>
              )}
            </div>

            {teacher.qualifications.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] px-4 py-6 text-center text-[13px] text-[#718096]">
                Языковые компетенции пока не добавлены.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {teacher.qualifications.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5]/60 px-4 py-3"
                  >
                    <span className="min-w-[180px] text-[14px] font-semibold text-[#1a202c]">
                      {q.language_name}
                    </span>
                    <span className="text-[13px] font-medium text-[#2d5a4c]">
                      {q.level_code} — {q.level_name}
                    </span>
                    {canManage && (
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setQualModal({ mode: "edit", item: q })
                          }
                          title="Изменить уровень"
                        >
                          <Edit3 className="h-4 w-4 text-[#4a5568]" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={deleteQualificationMutation.isPending}
                          onClick={() =>
                            deleteQualificationMutation.mutate(q.id)
                          }
                          title="Удалить компетенцию"
                        >
                          <Trash2 className="h-4 w-4 text-[#c0392b]" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === "availability" && (
        <AvailabilityMatrix
          dates={availabilityQuery.data?.dates ?? []}
          rows={availabilityQuery.data?.rows ?? []}
          legendItems={[
            {
              label: "Занятие",
              swatchClassName: "size-3 rounded-[3px] bg-[#2d5a4c]",
            },
            {
              label: "Свободное окно",
              swatchClassName:
                "size-3 rounded-[3px] border border-[#63b88c] bg-[#eaf7f0]",
            },
            {
              label: "Отпуск / Больничный",
              swatchClassName:
                "size-3 rounded-[3px] border border-[#c7c2b8] bg-[#efece6]",
            },
          ]}
          dateRange={dateRange}
          onDateRangeChange={(range) => {
            if (range.start) {
              setDateRange({
                start: range.start,
                end: range.end ?? range.start,
              });
            }
          }}
          onSelectCurrentWeek={(range) => {
            if (range.start && range.end) {
              setDateRange(range);
            }
          }}
          isLoading={availabilityQuery.isLoading}
          isError={availabilityQuery.isError}
          errorText={
            availabilityQuery.isError
              ? extractApiError(
                  availabilityQuery.error,
                  "Не удалось загрузить сетку доступности.",
                )
              : undefined
          }
        />
      )}

      {activeTab === "groups" && (
        <DataTable<StudyGroupItem>
          data={filteredGroups}
          columns={groupsColumns}
          getRowKey={(row) => String(row.id)}
          headerTitle={`Прикрепленные учебные группы (${filteredGroups.length})`}
          searchValue={groupsSearch}
          onSearchChange={setGroupsSearch}
          searchPlaceholder="Поиск по группе..."
          onFilterClick={() => setGroupsFilterOpen((prev) => !prev)}
          filterOpen={groupsFilterOpen}
          onFilterClose={() => setGroupsFilterOpen(false)}
          filterMenu={
            <TableFilterMenu
              onClose={() => setGroupsFilterOpen(false)}
              onReset={() => setGroupsStatusFilters([])}
              onApply={() => setGroupsFilterOpen(false)}
            >
              <MultiSelectFilterField
                label="Статус группы"
                placeholder="Все статусы"
                selectAllLabel="Выбрать все статусы"
                selectedValues={groupsStatusFilters}
                onChange={setGroupsStatusFilters}
                options={[
                  { value: "open_set", label: "Открыт набор" },
                  { value: "active", label: "Активные" },
                  { value: "archived", label: "В архиве" },
                ]}
              />
            </TableFilterMenu>
          }
          filterChips={
            groupsStatusFilters.length > 0 ? (
              <FilterChip
                label="Статус"
                value={groupsStatusFilters
                  .map((st) =>
                    st === "open_set"
                      ? "Открыт набор"
                      : st === "active"
                        ? "Активные"
                        : "В архиве",
                  )
                  .join(", ")}
                onRemove={() => setGroupsStatusFilters([])}
              />
            ) : undefined
          }
          totalItems={filteredGroups.length}
          emptyText={
            groupsQuery.isLoading
              ? "Загрузка групп..."
              : "Закреплённые группы не найдены."
          }
        />
      )}

      <TeacherStatusModal
        open={statusModalOpen}
        onOpenChange={setStatusModalOpen}
        teacherName={teacherName}
        currentStatus={teacher.status}
        initialFrom={teacher.active_unavailability?.unavailable_from}
        initialTo={teacher.active_unavailability?.unavailable_to}
        initialDescription={teacher.active_unavailability?.description}
        isSubmitting={statusMutation.isPending}
        onSubmit={(payload) => statusMutation.mutate(payload)}
      />

      <TeacherQualificationModal
        open={Boolean(qualModal)}
        onOpenChange={(open) => {
          if (!open) setQualModal(null);
        }}
        title={
          qualModal?.mode === "edit"
            ? "Изменить языковую компетенцию"
            : "Добавить языковую компетенцию"
        }
        languages={languagesList}
        levels={levelsList}
        excludedLanguageIds={teacher.qualifications.map((q) => q.language)}
        initialValue={
          qualModal?.item
            ? {
                language: qualModal.item.language,
                level: qualModal.item.level,
              }
            : null
        }
        isSubmitting={saveQualificationMutation.isPending}
        onSubmit={(payload) => {
          if (!qualModal) return;
          saveQualificationMutation.mutate({
            mode: qualModal.mode,
            qualificationId: qualModal.item?.id,
            payload,
          });
        }}
      />
    </div>
  );
}
