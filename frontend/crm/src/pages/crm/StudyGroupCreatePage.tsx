import * as React from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { AlertCircle, Calendar, CheckCircle2, Info } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  BackBreadcrumb,
  Button,
  checkStudyGroupCollisions,
  createStudyGroup,
  extractApiError,
  getBellSchedules,
  getNextStudyGroupCode,
  getStudyGroupOccupiedSlots,
  getStudyPlans,
  getTeachers,
  type GroupSlotInput,
  Input,
  parseRuDateToIso,
  SlotBuilder,
  type SlotBuilderDayRow,
  Tooltip,
  useDebouncedValue,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import { GroupCreateConfirmModal } from "../../components/StudyGroupModals";

const WEEKDAYS = [
  { key: "0", weekday: 0, label: "ПН", short: "Пн" },
  { key: "1", weekday: 1, label: "ВТ", short: "Вт" },
  { key: "2", weekday: 2, label: "СР", short: "Ср" },
  { key: "3", weekday: 3, label: "ЧТ", short: "Чт" },
  { key: "4", weekday: 4, label: "ПТ", short: "Пт" },
  { key: "5", weekday: 5, label: "СБ", short: "Сб" },
  { key: "6", weekday: 6, label: "ВС", short: "Вс" },
] as const;

/**
 * Вычисляет ориентировочную дату окончания курса по дате старта, числу занятий и слотам недели.
 *
 * @param startIso Дата начала занятий в формате YYYY-MM-DD.
 * @param lessonsCount Общее количество занятий по учебному плану.
 * @param slots Выбранные слоты расписания по дням недели.
 */
function computeEstimatedEndDate(
  startIso: string,
  lessonsCount: number,
  slots: GroupSlotInput[],
): string | null {
  if (!startIso || lessonsCount <= 0 || slots.length === 0) return null;
  const [y, m, d] = startIso.split("-").map(Number);
  if (!y || !m || !d) return null;

  const countsByWeekday = new Map<number, number>();
  for (const s of slots) {
    countsByWeekday.set(s.weekday, (countsByWeekday.get(s.weekday) ?? 0) + 1);
  }

  let remaining = lessonsCount;
  const cur = new Date(y, m - 1, d);
  for (let i = 0; i < 365 * 5; i += 1) {
    // JS getDay(): 0=Sun..6=Sat -> Python weekday(): 0=Mon..6=Sun
    const pyWeekday = (cur.getDay() + 6) % 7;
    const daySlotsCount = countsByWeekday.get(pyWeekday) ?? 0;
    if (daySlotsCount > 0) {
      remaining -= daySlotsCount;
      if (remaining <= 0) {
        const yy = cur.getFullYear();
        const mm = String(cur.getMonth() + 1).padStart(2, "0");
        const dd = String(cur.getDate()).padStart(2, "0");
        return `${dd}.${mm}.${yy}`;
      }
    }
    cur.setDate(cur.getDate() + 1);
  }
  return null;
}

/** Страница создания новой учебной группы с выбором учебного плана, преподавателя и расписания. */
export function StudyGroupCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { classrooms } = useDictionaries();

  const [code, setCode] = React.useState("");
  const [codeManuallyEdited, setCodeManuallyEdited] = React.useState(false);
  const [studyPlanId, setStudyPlanId] = React.useState("");
  const [teacherId, setTeacherId] = React.useState("");
  const [classroomId, setClassroomId] = React.useState("");
  const [startDateInput, setStartDateInput] = React.useState("");
  const [selectedSlots, setSelectedSlots] = React.useState<GroupSlotInput[]>([]);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [isEnrollmentOpen, setIsEnrollmentOpen] = React.useState(true);

  const studyPlansQuery = useQuery({
    queryKey: ["study-plans", "active-for-group"],
    queryFn: () => getStudyPlans({ status: "active", page_size: 100 }),
  });

  const teachersQuery = useQuery({
    queryKey: ["teachers", "active-for-group"],
    queryFn: () => getTeachers({ status: "active", page_size: 100 }),
  });

  const bellSchedulesQuery = useQuery({
    queryKey: ["dictionaries", "bell-schedules"],
    queryFn: getBellSchedules,
  });

  const studyPlans = React.useMemo(
    () => studyPlansQuery.data?.results ?? [],
    [studyPlansQuery.data],
  );
  const teachers = React.useMemo(
    () => teachersQuery.data?.results ?? [],
    [teachersQuery.data],
  );
  const activeClassrooms = React.useMemo(
    () => (classrooms.data ?? []).filter((c) => c.is_active),
    [classrooms.data],
  );
  const bellSlots = React.useMemo(
    () =>
      (bellSchedulesQuery.data ?? [])
        .filter((b) => b.is_active)
        .sort((a, b) => a.lesson_number - b.lesson_number),
    [bellSchedulesQuery.data],
  );

  const selectedPlan = React.useMemo(
    () => studyPlans.find((p) => String(p.id) === studyPlanId) ?? null,
    [studyPlans, studyPlanId],
  );

  React.useEffect(() => {
    if (!studyPlanId) return;
    let cancelled = false;
    void getNextStudyGroupCode(Number(studyPlanId))
      .then((res) => {
        if (!cancelled && !codeManuallyEdited) {
          setCode(res.code);
        }
      })
      .catch(() => {
        // Не блокируем ввод кода вручную при ошибке подсказки.
      });
    return () => {
      cancelled = true;
    };
  }, [studyPlanId, codeManuallyEdited]);

  const startIso = React.useMemo(() => {
    const trimmed = startDateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    return parseRuDateToIso(trimmed) ?? "";
  }, [startDateInput]);

  const localEstimatedEndDateRu = React.useMemo(() => {
    if (!selectedPlan || selectedSlots.length === 0 || !startIso) return null;
    return computeEstimatedEndDate(
      startIso,
      selectedPlan.lessons_count ?? 0,
      selectedSlots,
    );
  }, [selectedPlan, selectedSlots, startIso]);

  const canCheckOccupiedSlots = Boolean(startIso && (teacherId || classroomId));
  const occupiedParams = React.useMemo(
    () => ({
      start_date: startIso,
      end_date: localEstimatedEndDateRu
        ? parseRuDateToIso(localEstimatedEndDateRu)
        : undefined,
      default_teacher_id: teacherId ? Number(teacherId) : undefined,
      default_classroom_id: classroomId ? Number(classroomId) : undefined,
      enabled: canCheckOccupiedSlots,
    }),
    [
      startIso,
      localEstimatedEndDateRu,
      teacherId,
      classroomId,
      canCheckOccupiedSlots,
    ],
  );
  const debouncedOccupied = useDebouncedValue(occupiedParams, 200);

  const occupiedSlotsQuery = useQuery({
    queryKey: [
      "study-group-occupied-slots",
      debouncedOccupied.start_date,
      debouncedOccupied.default_teacher_id ?? "",
      debouncedOccupied.default_classroom_id ?? "",
      debouncedOccupied.end_date ?? "",
    ],
    queryFn: () =>
      getStudyGroupOccupiedSlots({
        start_date: debouncedOccupied.start_date,
        end_date: debouncedOccupied.end_date,
        default_teacher_id: debouncedOccupied.default_teacher_id,
        default_classroom_id: debouncedOccupied.default_classroom_id,
      }),
    enabled: debouncedOccupied.enabled,
    placeholderData: keepPreviousData,
  });

  const canCheckCollisions = Boolean(
    studyPlanId &&
      teacherId &&
      classroomId &&
      startIso &&
      selectedSlots.length > 0,
  );
  const slotsSignature = React.useMemo(
    () =>
      selectedSlots
        .map((s) => `${s.weekday}:${s.bell_slot_id}`)
        .sort()
        .join(","),
    [selectedSlots],
  );
  const collisionParams = React.useMemo(
    () => ({
      study_plan_id: Number(studyPlanId),
      default_teacher_id: Number(teacherId),
      default_classroom_id: Number(classroomId),
      start_date: startIso,
      slots: selectedSlots,
      slotsSignature,
      enabled: canCheckCollisions,
    }),
    [
      studyPlanId,
      teacherId,
      classroomId,
      startIso,
      selectedSlots,
      slotsSignature,
      canCheckCollisions,
    ],
  );
  const debouncedCollision = useDebouncedValue(collisionParams, 200);

  const collisionQuery = useQuery({
    queryKey: [
      "study-group-collision-check",
      debouncedCollision.study_plan_id,
      debouncedCollision.default_teacher_id,
      debouncedCollision.default_classroom_id,
      debouncedCollision.start_date,
      debouncedCollision.slotsSignature,
    ],
    queryFn: () =>
      checkStudyGroupCollisions({
        study_plan_id: debouncedCollision.study_plan_id,
        default_teacher_id: debouncedCollision.default_teacher_id,
        default_classroom_id: debouncedCollision.default_classroom_id,
        start_date: debouncedCollision.start_date,
        slots: debouncedCollision.slots,
      }),
    enabled: debouncedCollision.enabled,
    placeholderData: keepPreviousData,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      createStudyGroup({
        code: code.trim(),
        study_plan_id: Number(studyPlanId),
        default_teacher_id: Number(teacherId),
        default_classroom_id: Number(classroomId),
        start_date: startIso,
        slots: selectedSlots,
        lifecycle_status: "open_set",
        is_enrollment_open: isEnrollmentOpen,
      }),
    onSuccess: (created) => {
      toast.success("Учебная группа успешно создана.");
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["study-groups"] });
      navigate(`/groups/${created.id}`);
    },
    onError: (err) => {
      setConfirmOpen(false);
      toast.error(extractApiError(err, "Не удалось создать учебную группу."));
    },
  });

  const occupiedSet = React.useMemo(
    () =>
      new Set(
        canCheckOccupiedSlots
          ? (occupiedSlotsQuery.data?.occupied_slots ?? []).map(
              (s) => `${s.weekday}:${s.bell_slot_id}`,
            )
          : [],
      ),
    [canCheckOccupiedSlots, occupiedSlotsQuery.data],
  );

  const selectedHasPreOccupied = React.useMemo(
    () =>
      selectedSlots.some((s) =>
        occupiedSet.has(`${s.weekday}:${s.bell_slot_id}`),
      ),
    [selectedSlots, occupiedSet],
  );

  const slotRows: SlotBuilderDayRow[] = React.useMemo(() => {
    const selectedSet = new Set(
      selectedSlots.map((s) => `${s.weekday}:${s.bell_slot_id}`),
    );
    const collisionSet = new Set(
      canCheckCollisions
        ? (collisionQuery.data?.collisions ?? []).map(
            (c) => `${c.weekday}:${c.bell_slot_id}`,
          )
        : [],
    );

    return WEEKDAYS.map((day) => {
      const daySelected = selectedSlots.some((s) => s.weekday === day.weekday);
      const slots = bellSlots.map((bs) => {
        const key = `${day.weekday}:${bs.id}`;
        const isSelected = selectedSet.has(key);
        const hasCollision = isSelected && collisionSet.has(key);
        const isPreOccupied = occupiedSet.has(key);
        return {
          id: String(bs.id),
          timeRange: `${bs.start_time.slice(0, 5)}–${bs.end_time.slice(0, 5)}`,
          state: (hasCollision || isPreOccupied
            ? "occupied"
            : isSelected
              ? "selected"
              : "available") as "occupied" | "selected" | "available",
          selected: isSelected,
          clickable: true,
        };
      });
      const dayConflict = slots.some(
        (s) => s.selected && s.state === "occupied",
      );
      return {
        dayKey: day.key,
        dayLabel: day.label,
        daySelected,
        dayConflict,
        slots,
      };
    });
  }, [bellSlots, selectedSlots, canCheckCollisions, collisionQuery.data, occupiedSet]);

  const handleSlotToggle = (dayKey: string, slotId: string) => {
    const weekday = Number(dayKey);
    const bellSlotId = Number(slotId);
    setSelectedSlots((prev) => {
      const exists = prev.some(
        (s) => s.weekday === weekday && s.bell_slot_id === bellSlotId,
      );
      if (exists) {
        return prev.filter(
          (s) => !(s.weekday === weekday && s.bell_slot_id === bellSlotId),
        );
      }
      return [...prev, { weekday, bell_slot_id: bellSlotId }];
    });
  };

  const estimatedEndDateRu = React.useMemo(() => {
    if (localEstimatedEndDateRu) return localEstimatedEndDateRu;
    const serverEnd = collisionQuery.data?.end_date;
    if (serverEnd && /^\d{4}-\d{2}-\d{2}$/.test(serverEnd)) {
      return serverEnd.split("-").reverse().join(".");
    }
    return null;
  }, [localEstimatedEndDateRu, collisionQuery.data?.end_date]);

  const groupedCollisions = React.useMemo(() => {
    const raw = collisionQuery.data?.collisions ?? [];
    const map = new Map<
      string,
      {
        key: string;
        date: string;
        weekday_label: string;
        start_time: string;
        end_time: string;
        details: string[];
      }
    >();
    for (const c of raw) {
      const key = `${c.date}:${c.bell_slot_id}`;
      const existing = map.get(key);
      if (existing) {
        if (!existing.details.includes(c.detail)) {
          existing.details.push(c.detail);
        }
      } else {
        map.set(key, {
          key,
          date: c.date,
          weekday_label: c.weekday_label,
          start_time: c.start_time,
          end_time: c.end_time,
          details: [c.detail],
        });
      }
    }
    return Array.from(map.values());
  }, [collisionQuery.data]);

  const selectedTeacher = teachers.find((t) => String(t.id) === teacherId);
  const selectedClassroom = activeClassrooms.find(
    (c) => String(c.id) === classroomId,
  );
  const hasCollisions = Boolean(collisionQuery.data?.has_collisions);
  const isCollisionSyncPending =
    canCheckCollisions &&
    (collisionParams !== debouncedCollision || collisionQuery.isFetching);
  const canOpenConfirm = Boolean(
    code.trim() &&
      studyPlanId &&
      teacherId &&
      classroomId &&
      startIso &&
      selectedSlots.length > 0 &&
      !isCollisionSyncPending &&
      !hasCollisions,
  );

  const periodSlotsSummary = React.useMemo(() => {
    const sorted = [...selectedSlots].sort(
      (a, b) => a.weekday - b.weekday || a.bell_slot_id - b.bell_slot_id,
    );
    return sorted
      .map((s) => {
        const day = WEEKDAYS.find((d) => d.weekday === s.weekday)?.short ?? "";
        const bs = bellSlots.find((b) => b.id === s.bell_slot_id);
        return bs
          ? `${day} ${bs.start_time.slice(0, 5)}–${bs.end_time.slice(0, 5)}`
          : day;
      })
      .join(", ");
  }, [selectedSlots, bellSlots]);

  return (
    <section className="space-y-5">
      <div className="space-y-2">
        <BackBreadcrumb
          backTo="/groups"
          backLabel="Учебные группы"
          currentLabel="Создание новой учебной группы"
        />
        <h1 className="text-[24px] font-bold tracking-tight text-[#1a202c]">
          Создание новой учебной группы
        </h1>
      </div>

      {/* Block 1: Identification and Study Plan */}
      <div className="space-y-4 rounded-[12px] border border-[#ebe8df] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#1a202c]">
          1. Идентификация и учебный план
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Код / название группы"
            required
            maxLength={64}
            value={code}
            onChange={(e) => {
              setCodeManuallyEdited(true);
              setCode(e.target.value);
            }}
            placeholder="Выберите учебный план для автогенерации..."
          />
          <Input
            fieldType="select"
            label="Учебный план"
            required
            value={studyPlanId}
            onChange={(e) => {
              setCodeManuallyEdited(false);
              setStudyPlanId(e.target.value);
            }}
            placeholder="Выберите учебный план"
            options={studyPlans.map((p) => ({
              value: String(p.id),
              label: `${p.name} [${p.code}]`,
            }))}
          />
        </div>

        {selectedPlan && (
          <div className="space-y-2.5 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <span className="text-[12px] font-semibold text-[#2d5a4c]">
              Спецификация выбранного учебного плана
            </span>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[#718096]">Язык и уровень</span>
                <span className="text-[14px] font-semibold text-[#1a202c]">
                  {selectedPlan.language_name} · {selectedPlan.level_name} (
                  {selectedPlan.level_code})
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[#718096]">
                  Возрастная группа
                </span>
                <span className="text-[14px] font-semibold text-[#1a202c]">
                  {selectedPlan.age_category_name} (
                  {selectedPlan.age_category_from}–
                  {selectedPlan.age_category_to} лет)
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[#718096]">
                  Академический объём
                </span>
                <span className="text-[14px] font-semibold text-[#1a202c]">
                  {selectedPlan.lessons_count} уроков
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[#718096]">
                  Лимит наполнения
                </span>
                <span className="text-[14px] font-semibold text-[#1a202c]">
                  {selectedPlan.max_students ?? 12} мест
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Block 2: Resources & Schedule Grid */}
      <div className="space-y-4 rounded-[12px] border border-[#ebe8df] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#1a202c]">
          2. Назначение ресурсов и сетка расписания
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Input
            fieldType="select"
            label="Основной преподаватель"
            required
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            placeholder="Выберите преподавателя"
            options={teachers.map((t) => ({
              value: String(t.id),
              label:
                t.full_name ||
                [t.last_name, t.first_name, t.middle_name]
                  .filter(Boolean)
                  .join(" "),
            }))}
          />
          <Input
            fieldType="select"
            label="Аудитория по умолчанию"
            required
            value={classroomId}
            onChange={(e) => setClassroomId(e.target.value)}
            placeholder="Выберите аудиторию"
            options={activeClassrooms.map((c) => ({
              value: String(c.id),
              label: c.name,
            }))}
          />
          <Input
            fieldType="date"
            label="Старт занятий"
            required
            value={startDateInput}
            onChange={(e) => setStartDateInput(e.target.value)}
            supportingText="Формат: ДД.ММ.ГГГГ"
          />
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[13px] font-medium leading-[18px] text-[#4a5568]">
                Рассчитанный конец занятий
              </span>
              <Tooltip
                content="Рассчитывается автоматически: выберите план, дату старта и слоты"
                placement="top-end"
              >
                <span
                  tabIndex={0}
                  className="inline-flex cursor-help items-center text-[#718096] hover:text-[#2d5a4c] focus:outline-none"
                  aria-label="Информация о расчёте даты окончания"
                >
                  <Info className="size-3.5" />
                </span>
              </Tooltip>
            </div>
            <div className="flex h-[40px] items-center gap-2 rounded-[8px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] px-3 text-[14px] font-medium">
              <Calendar className="size-4 shrink-0 text-[#718096]" />
              <span
                className={
                  estimatedEndDateRu ? "text-[#1a202c]" : "text-[#718096]"
                }
              >
                {estimatedEndDateRu ?? "ДД.ММ.ГГГГ"}
              </span>
            </div>
            <span className="text-[12px] leading-[16px] text-[#718096]">
              Формат: ДД.ММ.ГГГГ
            </span>
          </div>
        </div>

        <SlotBuilder
          title="Дни недели и временные слоты:"
          rows={slotRows}
          onSlotToggle={handleSlotToggle}
        />

        {!canCheckCollisions && selectedHasPreOccupied && (
          <div className="space-y-1 rounded-[10px] border border-[#c0392b]/40 bg-[#fdf2f2] p-4">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#c0392b]">
              <AlertCircle className="size-4 shrink-0" />
              <span>Выбраны занятые слоты</span>
            </div>
            <p className="text-[13px] text-[#9b2c2c]">
              В выбранное время у преподавателя или аудитории уже есть занятия
              или периоды отсутствия. Укажите учебный план, преподавателя,
              аудиторию и дату старта для детальной проверки коллизий.
            </p>
          </div>
        )}

        {canCheckCollisions && collisionQuery.data && (
          hasCollisions ? (
            <div className="space-y-2 rounded-[10px] border border-[#c0392b]/40 bg-[#fdf2f2] p-4">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#c0392b]">
                <AlertCircle className="size-4 shrink-0" />
                <span>Обнаружены коллизии в расписании</span>
              </div>
              <ul className="max-h-[260px] list-disc space-y-1 overflow-y-auto pl-5 pr-1 text-[13px] text-[#9b2c2c]">
                {groupedCollisions.map((c) => (
                  <li key={c.key}>
                    <strong>
                      {c.date.split("-").reverse().join(".")} ({c.weekday_label}){" "}
                      {c.start_time}–{c.end_time}
                    </strong>
                    : {c.details.join(" ")}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-[10px] border border-[#2d5a4c]/30 bg-[#ebf5f0] p-4 text-[#1e6b4d]">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <span className="text-[14px] font-semibold">
                  Коллизий в расписании не обнаружено
                </span>
                <span className="text-[13px]">
                  Преподаватель и аудитория полностью свободны на весь период с{" "}
                  {startDateInput} по {estimatedEndDateRu ?? "—"}.
                </span>
              </div>
            </div>
          )
        )}
      </div>

      <div className="flex justify-end gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate("/groups")}
        >
          Отмена
        </Button>
        <Button
          type="button"
          disabled={!canOpenConfirm}
          onClick={() => setConfirmOpen(true)}
        >
          Создать группу
        </Button>
      </div>

      <GroupCreateConfirmModal
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        code={code.trim()}
        studyPlanLabel={
          selectedPlan ? `${selectedPlan.name} [${selectedPlan.code}]` : ""
        }
        teacherName={selectedTeacher?.full_name ?? ""}
        classroomName={selectedClassroom?.name ?? ""}
        periodLabel={`${startDateInput} — ${estimatedEndDateRu ?? "—"} (${periodSlotsSummary})`}
        isEnrollmentOpen={isEnrollmentOpen}
        onEnrollmentOpenChange={setIsEnrollmentOpen}
        loading={createMutation.isPending}
        onConfirm={() => createMutation.mutate()}
      />
    </section>
  );
}
