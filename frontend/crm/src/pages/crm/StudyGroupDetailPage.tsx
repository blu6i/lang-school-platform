import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, ArrowRightLeft, BookOpen, Lock, LockOpen, Plus, Trash2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { StudyGroupJournalTab } from "../../components/StudyGroupJournalTab";
import { StudyGroupSchedulesTab } from "../../components/StudyGroupSchedulesTab";
import {
  addGroupMember,
  AnchoredDropdown,
  ArchiveButton,
  archiveStudyGroup,
  Button,
  closeStudyGroupEnrollment,
  DataTable,
  type DataTableColumn,
  EntityActionButton,
  extractApiError,
  formatAgeRu,
  formatIsoDateRu,
  formatIsoDateTimeRu,
  formatLessonTitle,
  formatPhoneDisplay,
  getGroupMembers,
  getStudyGroupDetail,
  type GroupMemberItem,
  type GroupScheduleSlotItem,
  openStudyGroupEnrollment,
  PersonShortName,
  removeGroupMember,
  RowActionsMenu,
  RowActionsTrigger,
  StatusBadge,
  type StatusBadgeStatus,
  useAuth,
  useToast,
} from "@lang-school/shared";

import {
  AddGroupMemberModal,
  GroupArchiveModal,
  GroupEnrollmentModal,
  RemoveGroupMemberModal,
} from "../../components/StudyGroupModals";

type GroupTabId = "passport" | "members" | "schedules" | "journal";

/** Страница карточки учебной группы с паспортом, составом, расписанием и журналом. */
export function StudyGroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const groupId = Number(id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasRole } = useAuth();

  const canManage = hasRole(["admin", "manager"]);
  const isAdmin = hasRole(["admin"]);

  const [activeTab, setActiveTab] = React.useState<GroupTabId>("passport");
  const [focusScheduleId, setFocusScheduleId] = React.useState<number | null>(
    null,
  );
  const [journalFocusScheduleId, setJournalFocusScheduleId] = React.useState<
    number | null
  >(null);
  const [journalInitialSearch, setJournalInitialSearch] = React.useState<
    string | undefined
  >(undefined);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [enrollmentModalMode, setEnrollmentModalMode] = React.useState<
    "open" | "close" | null
  >(null);

  // Members tab state
  const [membersSearch, setMembersSearch] = React.useState("");
  const [addMemberOpen, setAddMemberOpen] = React.useState(false);
  const [removeMember, setRemoveMember] = React.useState<GroupMemberItem | null>(
    null,
  );
  const [memberActionsMenu, setMemberActionsMenu] = React.useState<{
    member: GroupMemberItem;
    anchorEl: HTMLElement;
  } | null>(null);

  const groupQuery = useQuery({
    queryKey: ["study-group", groupId],
    queryFn: () => getStudyGroupDetail(groupId),
    enabled: Number.isFinite(groupId) && groupId > 0,
  });

  const membersQuery = useQuery({
    queryKey: ["study-group", groupId, "members", membersSearch.trim()],
    queryFn: () =>
      getGroupMembers(groupId, {
        search: membersSearch.trim() || undefined,
      }),
    enabled: Number.isFinite(groupId) && groupId > 0 && activeTab === "members",
  });

  const invalidateGroup = () => {
    void queryClient.invalidateQueries({ queryKey: ["study-group", groupId] });
    void queryClient.invalidateQueries({ queryKey: ["study-groups"] });
  };

  const archiveMutation = useMutation({
    mutationFn: () => archiveStudyGroup(groupId),
    onSuccess: () => {
      toast.success("Учебная группа перенесена в архив.");
      setArchiveOpen(false);
      invalidateGroup();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось архивировать группу."));
    },
  });

  const enrollmentMutation = useMutation({
    mutationFn: (mode: "open" | "close") =>
      mode === "open"
        ? openStudyGroupEnrollment(groupId)
        : closeStudyGroupEnrollment(groupId),
    onSuccess: (_data, mode) => {
      toast.success(
        mode === "open" ? "Набор в группу открыт." : "Набор в группу закрыт.",
      );
      setEnrollmentModalMode(null);
      invalidateGroup();
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось изменить статус набора группы."),
      );
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: (clientId: number) => addGroupMember(groupId, clientId),
    onSuccess: () => {
      toast.success("Ученик зачислен в группу.");
      setAddMemberOpen(false);
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "members"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["group", groupId, "eligible-clients"],
      });
      invalidateGroup();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось зачислить ученика."));
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: number) => removeGroupMember(groupId, memberId),
    onSuccess: () => {
      toast.success("Ученик исключён из группы.");
      setRemoveMember(null);
      void queryClient.invalidateQueries({
        queryKey: ["study-group", groupId, "members"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["group", groupId, "eligible-clients"],
      });
      invalidateGroup();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось исключить ученика."));
    },
  });

  if (groupQuery.isLoading) {
    return (
      <div className="rounded-[12px] border border-[#ebe8df] bg-white p-8 text-center text-[14px] text-[#718096]">
        Загрузка паспорта учебной группы...
      </div>
    );
  }

  if (groupQuery.isError || !groupQuery.data) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-[12px] border border-[#ebe8df] bg-white p-8 text-center">
        <p className="text-[15px] font-medium text-[#1a202c]">
          Учебная группа не найдена или доступ ограничен.
        </p>
        <Link to="/groups">
          <Button variant="outline">К списку групп</Button>
        </Link>
      </div>
    );
  }

  const group = groupQuery.data;
  const groupCode = group.code || group.name;
  const isArchived = group.lifecycle_status === "archived";
  const isCompleted = group.lifecycle_status === "completed";
  const isEnrollmentOpen =
    !isArchived && !isCompleted && group.is_enrollment_open !== false;

  // Group schedule slots by weekday (0..6)
  const slotsByDay = new Map<number, { label: string; items: GroupScheduleSlotItem[] }>();
  for (const slot of group.schedule_slots ?? []) {
    const entry = slotsByDay.get(slot.weekday) ?? {
      label: slot.weekday_label.toUpperCase(),
      items: [],
    };
    entry.items.push(slot);
    slotsByDay.set(slot.weekday, entry);
  }

  const members = membersQuery.data?.results ?? [];
  const membersColumns: DataTableColumn<GroupMemberItem>[] = [
    {
      key: "full_name",
      header: "ФИО ученика",
      render: (row) => (
        <Link
          to={`/clients/${row.client_id}`}
          className="font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
        >
          <PersonShortName name={row.full_name} />
        </Link>
      ),
    },
    {
      key: "age",
      header: "Возраст",
      render: (row) => (
        <span className="text-[var(--text-primary,#1a202c)]">
          {formatAgeRu(row.age)}
        </span>
      ),
    },
    {
      key: "representative_phone",
      header: "Телефон представителя",
      render: (row) => (
        <span className="text-[var(--text-primary,#1a202c)]">
          {row.representative_phone
            ? formatPhoneDisplay(row.representative_phone)
            : "—"}
        </span>
      ),
    },
    {
      key: "enrolled_at",
      header: "Дата зачисления",
      render: (row) => (
        <span className="text-[var(--text-primary,#1a202c)]">
          {formatIsoDateRu(row.enrolled_at)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Статус",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge
            status={
              !row.is_active
                ? "archived"
                : row.is_access_blocked
                  ? "error"
                  : "active"
            }
            label={
              !row.is_active
                ? "Исключён"
                : row.is_access_blocked
                  ? "Доступ заблокирован"
                  : "Активен"
            }
          />
        </div>
      ),
    },
    {
      key: "actions",
      header: "Действия",
      widthMode: "hug",
      align: "right",
      render: (row) => (
        <RowActionsTrigger
          onClick={(e) => {
            e.stopPropagation();
            setMemberActionsMenu({
              member: row,
              anchorEl: e.currentTarget,
            });
          }}
        />
      ),
    },
  ];

  return (
    <section className="space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] font-bold tracking-tight text-[#1a202c]">
              {groupCode}
            </h1>
            <StatusBadge
              status={
                group.lifecycle_status === "active"
                  ? "active"
                  : group.lifecycle_status === "open_set"
                    ? "in_progress"
                    : group.lifecycle_status === "completed"
                      ? "completed"
                      : "archived"
              }
              label={
                group.lifecycle_status === "active"
                  ? "Идёт обучение"
                  : group.lifecycle_status === "open_set"
                    ? "Формируется"
                    : group.lifecycle_status === "completed"
                      ? "Завершена"
                      : "В архиве"
              }
            />
            <StatusBadge
              status={isEnrollmentOpen ? "open_set" : "error"}
              label={isEnrollmentOpen ? "Набор открыт" : "Набор закрыт"}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && !isArchived && !isCompleted && (
              isEnrollmentOpen ? (
                <EntityActionButton
                  variant="danger"
                  leadingIcon={<Lock className="size-3.5" />}
                  onClick={() => setEnrollmentModalMode("close")}
                >
                  Закрыть набор
                </EntityActionButton>
              ) : (
                <EntityActionButton
                  variant="success"
                  leadingIcon={<LockOpen className="size-3.5" />}
                  onClick={() => setEnrollmentModalMode("open")}
                >
                  Открыть набор
                </EntityActionButton>
              )
            )}
            {isAdmin && !isArchived && (
              <ArchiveButton onClick={() => setArchiveOpen(true)} />
            )}
          </div>
        </div>
      </div>

      {/* Pill Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "passport", label: "Паспорт группы" },
            {
              id: "members",
              label: `Ученики (${group.enrolled_count}/${group.capacity})`,
            },
            { id: "schedules", label: "Расписание занятий" },
            { id: "journal", label: "Успеваемость и посещения" },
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

      {/* Инфобар архивации отображается на каждой вкладке */}
      {isArchived && (
        <div className="rounded-[10px] border border-[#dce3ec] bg-[#f4f6f9] px-4 py-3 text-[13px] text-[#4a5568]">
          Группа в архиве: любые действия с группой заблокированы.
        </div>
      )}

      {activeTab === "passport" && (
        <div className="space-y-5">
          {/* Card 1: Basic Info */}
          <div className="space-y-5 rounded-[12px] border border-[#ebe8df] bg-white p-6">
            <h2 className="text-[16px] font-semibold text-[#1a202c]">
              Основные сведения о группе
            </h2>

            <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-4">
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">Название группы</span>
                <span className="text-[14px] font-medium text-[#1a202c]">
                  {groupCode}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">
                  Учебный план (УМК)
                </span>
                {group.study_plan ? (
                  <Link
                    to={`/study-plans/${group.study_plan}`}
                    className="inline-flex items-center gap-1 text-[14px] font-medium text-[#2d5a4c] hover:underline"
                  >
                    <span>{group.study_plan_name || `УМК #${group.study_plan}`}</span>
                    <ArrowRight className="size-3.5" />
                  </Link>
                ) : (
                  <span className="text-[14px] font-medium text-[#1a202c]">—</span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">Язык и уровень</span>
                <span className="text-[14px] font-medium text-[#1a202c]">
                  {[group.language_name, group.level_name || group.level_code]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">
                  Возрастная группа
                </span>
                <span className="text-[14px] font-medium text-[#1a202c]">
                  {group.age_category_name || group.age_category || "—"}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">
                  Академический объём
                </span>
                <span className="text-[14px] font-medium text-[#1a202c]">
                  {group.lessons_count} уроков
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">Кол-во учеников</span>
                <span className="text-[14px] font-medium text-[#1a202c]">
                  {group.enrolled_count} / {group.capacity} учеников
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">
                  Закреплённый преподаватель
                </span>
                {group.default_teacher ? (
                  <Link
                    to={`/teachers/${group.default_teacher}`}
                    className="text-[14px] font-medium text-[#2d5a4c] hover:underline"
                  >
                    {group.teacher_name || "Преподаватель"}
                  </Link>
                ) : (
                  <span className="text-[14px] font-medium text-[#1a202c]">
                    Не назначен
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#718096]">
                  Закреплённая аудитория
                </span>
                {group.default_classroom ? (
                  <Link
                    to={`/classrooms/${group.default_classroom}`}
                    className="text-[14px] font-medium text-[#2d5a4c] hover:underline"
                  >
                    {group.classroom_name}
                    {group.classroom_floor !== null &&
                    group.classroom_floor !== undefined
                      ? ` (${group.classroom_floor} эт.)`
                      : ""}
                  </Link>
                ) : (
                  <span className="text-[14px] font-medium text-[#1a202c]">
                    Не назначена
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Card 2: Bound Schedule Slots */}
          <div className="space-y-4 rounded-[12px] border border-[#ebe8df] bg-white p-6">
            <h2 className="text-[16px] font-semibold text-[#1a202c]">
              Расписание занятий (ПН–ВС)
            </h2>

            <div className="flex flex-col gap-[8px] rounded-[10px] border border-[#ebe8df] bg-[#fbfaf7] px-[14px] py-[12px]">
              <span className="text-[12px] font-medium leading-normal text-[#737875]">
                Дни недели и временные слоты:
              </span>
              {slotsByDay.size === 0 ? (
                <p className="text-[13px] text-[#718096]">
                  Слоты расписания не привязаны ({group.schedule_summary || "—"}).
                </p>
              ) : (
                <div className="flex flex-col gap-[8px]">
                  {Array.from(slotsByDay.entries()).map(([weekday, info]) => (
                    <div key={weekday} className="flex w-full items-center gap-[6px]">
                      <span className="inline-flex h-[28px] w-[36px] shrink-0 items-center justify-center rounded-[6px] bg-[#2d5a4c] text-[11px] font-semibold text-white">
                        {info.label}
                      </span>
                      <div
                        className="grid flex-1 gap-[6px] overflow-x-auto"
                        style={{
                          gridTemplateColumns: `repeat(${Math.max(info.items.length, 1)}, minmax(100px, 1fr))`,
                        }}
                      >
                        {info.items.map((slot) => (
                          <div
                            key={slot.id}
                            className="flex h-[28px] items-center justify-center rounded-[6px] bg-[#2d5a4c] px-3 text-[11px] font-semibold text-white"
                          >
                            {slot.start_time}–{slot.end_time}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Rescheduled lessons info (if any) */}
          {group.rescheduled_lessons.length > 0 && (
            <div className="space-y-3 rounded-[12px] border border-[#d69e2e]/50 bg-[#fefcbf]/30 p-6">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="size-4 text-[#b7791f]" />
                <h2 className="text-[16px] font-semibold text-[#975a16]">
                  Перенесённые занятия ({group.rescheduled_lessons.length})
                </h2>
              </div>
              <div className="space-y-2">
                {group.rescheduled_lessons.map((item) => (
                  <div
                    key={item.schedule_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#ebe8df] bg-white px-4 py-3 text-[13px]"
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#1a202c]">
                          {formatLessonTitle(item.lesson_number, item.topic)}
                        </span>
                        {item.is_order_violated && (
                          <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#d69e2e]/50 bg-[#fefcbf]/70 px-2 py-0.5 text-[11px] font-medium text-[#975a16]">
                            <AlertTriangle className="size-3 shrink-0" />
                            <span>Нарушен порядок уроков</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[12px] text-[#718096]">
                        Новое время: {formatIsoDateTimeRu(item.scheduled_start_at)} ·{" "}
                        {item.classroom_name || "—"} · {item.teacher_name || "—"}
                      </span>
                      {item.previous_scheduled_start && (
                        <span className="text-[12px] text-[#718096]">
                          Ранее: {formatIsoDateTimeRu(item.previous_scheduled_start)} ·{" "}
                          {item.previous_classroom_name || "—"}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      {item.description && (
                        <span className="text-[12px] text-[#4a5568]">
                          Причина: {item.description}
                        </span>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-[#2d5a4c]"
                        onClick={() => {
                          setFocusScheduleId(item.schedule_id);
                          setActiveTab("schedules");
                        }}
                      >
                        <span>Перейти к уроку</span>
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "members" && (
        <div className="space-y-4">
          <DataTable<GroupMemberItem>
            data={members}
            columns={membersColumns}
            getRowKey={(row) => String(row.id)}
            headerTitle={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  Состав группы ({group.enrolled_count} из {group.capacity}{" "}
                  учеников)
                </span>
              </div>
            }
            searchValue={membersSearch}
            onSearchChange={setMembersSearch}
            searchPlaceholder="Поиск по ФИО ученика..."
            totalItems={members.length}
            emptyText={
              membersQuery.isLoading
                ? "Загрузка состава группы..."
                : "В группе пока нет учеников."
            }
          />

          {!isArchived && !isCompleted && !isEnrollmentOpen && (
            <div className="flex items-center gap-2.5 rounded-[10px] border border-[#f5c6cb] bg-[#fdf0ed] px-4 py-3 text-[13px] text-[#c0392b]">
              <Lock className="size-4 shrink-0" />
              <span>
                Набор в группу закрыт — добавление новых учеников заблокировано.
              </span>
            </div>
          )}

          {canManage && !isArchived && !isCompleted && (
            <div className="flex justify-end">
              <Button
                disabled={!isEnrollmentOpen || group.enrolled_count >= group.capacity}
                onClick={() => setAddMemberOpen(true)}
              >
                <Plus className="h-4 w-4" />
                Добавить ученика
              </Button>
            </div>
          )}
        </div>
      )}

      {activeTab === "schedules" && (
        <StudyGroupSchedulesTab
          groupId={groupId}
          isArchived={isArchived || isCompleted}
          canManage={canManage}
          onOpenInJournal={(scheduleId) => {
            setJournalInitialSearch("");
            setJournalFocusScheduleId(scheduleId ?? null);
            setActiveTab("journal");
          }}
          focusScheduleId={focusScheduleId}
          onFocusScheduleHandled={() => setFocusScheduleId(null)}
        />
      )}

      {activeTab === "journal" && (
        <StudyGroupJournalTab
          groupId={groupId}
          initialSearch={journalInitialSearch}
          onInitialSearchApplied={() => setJournalInitialSearch(undefined)}
          focusScheduleId={journalFocusScheduleId}
        />
      )}

      <AnchoredDropdown
        open={Boolean(memberActionsMenu)}
        anchorEl={memberActionsMenu?.anchorEl ?? null}
        onClose={() => setMemberActionsMenu(null)}
        align="right"
      >
        {memberActionsMenu && (
          <RowActionsMenu
            title="Действия с учеником"
            onClose={() => setMemberActionsMenu(null)}
            actions={[
              {
                id: "journal",
                label: "В журнал",
                icon: <BookOpen className="h-4 w-4" />,
                onClick: () => {
                  const target = memberActionsMenu.member;
                  setMemberActionsMenu(null);
                  setJournalFocusScheduleId(null);
                  setJournalInitialSearch(target.full_name);
                  setActiveTab("journal");
                },
              },
              {
                id: "remove",
                label: "Исключить из группы",
                icon: <Trash2 className="h-4 w-4" />,
                variant: "danger",
                disabled:
                  !canManage ||
                  isArchived ||
                  isCompleted ||
                  !memberActionsMenu.member.is_active,
                onClick: () => {
                  const target = memberActionsMenu.member;
                  setMemberActionsMenu(null);
                  setRemoveMember(target);
                },
              },
            ]}
          />
        )}
      </AnchoredDropdown>

      <GroupArchiveModal
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        group={group}
        loading={archiveMutation.isPending}
        onConfirm={() => archiveMutation.mutate()}
      />

      {enrollmentModalMode && (
        <GroupEnrollmentModal
          open
          onOpenChange={(open) => {
            if (!open) setEnrollmentModalMode(null);
          }}
          group={group}
          mode={enrollmentModalMode}
          loading={enrollmentMutation.isPending}
          onConfirm={() => enrollmentMutation.mutate(enrollmentModalMode)}
        />
      )}

      <AddGroupMemberModal
        open={addMemberOpen}
        onOpenChange={setAddMemberOpen}
        groupId={groupId}
        loading={addMemberMutation.isPending}
        onSelect={(client) => addMemberMutation.mutate(client.id)}
      />

      <RemoveGroupMemberModal
        open={Boolean(removeMember)}
        onOpenChange={(open) => {
          if (!open) setRemoveMember(null);
        }}
        member={removeMember}
        groupCode={groupCode}
        loading={removeMemberMutation.isPending}
        onConfirm={() => {
          if (removeMember) removeMemberMutation.mutate(removeMember.id);
        }}
      />
    </section>
  );
}
