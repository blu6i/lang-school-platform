import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Copy, ExternalLink, Filter } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AnchoredDropdown,
  ArchiveButton,
  archiveStudyPlan,
  Button,
  CollapseToggleButton,
  extractApiError,
  formatLessonsCount,
  FilterChip,
  getStudyPlanById,
  getStudyPlanGroups,
  Input,
  MultiSelectFilterField,
  padTwo,
  StatusBadge,
  type StudyGroupItem,
  TableFilterMenu,
  useToast,
} from "@lang-school/shared";

import {
  StudyPlanArchiveModal,
  StudyPlanCopyModal,
} from "../../components/StudyPlanModals";

type DetailTab = "passport" | "lessons" | "groups";

const GROUP_STATUS_LABELS: Record<string, string> = {
  open_set: "Формируется",
  active: "Идёт обучение",
  completed: "Завершена",
  archived: "В архиве",
};

/**
 * Преобразует строковый статус учебной группы в поддерживаемый статус компонента StatusBadge.
 *
 * @param status Код статуса учебной группы.
 */
function mapGroupBadgeStatus(
  status: string,
): "active" | "in_progress" | "completed" | "archived" {
  if (status === "active") return "active";
  if (status === "open_set") return "in_progress";
  if (status === "completed") return "completed";
  return "archived";
}

/** Страница карточки учебного плана с паспортом, перечнем уроков и связанными группами. */
export function StudyPlanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const planId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = React.useState<DetailTab>("passport");
  const [expandedLessons, setExpandedLessons] = React.useState<
    Record<number, boolean>
  >({});

  // Groups tab filters
  const [groupSearch, setGroupSearch] = React.useState("");
  const [groupStatusFilter, setGroupStatusFilter] = React.useState<string[]>(
    [],
  );
  const [draftGroupStatus, setDraftGroupStatus] = React.useState<string[]>([]);
  const [groupFilterAnchor, setGroupFilterAnchor] =
    React.useState<HTMLElement | null>(null);

  const [archiveModalOpen, setArchiveModalOpen] = React.useState(false);
  const [copyModalOpen, setCopyModalOpen] = React.useState(false);

  const planQuery = useQuery({
    queryKey: ["education", "study-plans", "detail", planId],
    queryFn: () => getStudyPlanById(planId),
    enabled: Number.isFinite(planId) && planId > 0,
  });

  const groupsQuery = useQuery({
    queryKey: [
      "education",
      "study-plans",
      "groups",
      planId,
      { groupSearch, groupStatusFilter },
    ],
    queryFn: () =>
      getStudyPlanGroups(planId, {
        search: groupSearch.trim() || undefined,
        status: groupStatusFilter.length
          ? groupStatusFilter.join(",")
          : undefined,
      }),
    enabled:
      Number.isFinite(planId) && planId > 0 && activeTab === "groups",
  });

  // Expand the first lesson by default once plan loads.
  React.useEffect(() => {
    const firstLesson = planQuery.data?.lessons[0];
    if (firstLesson) {
      setExpandedLessons((prev) =>
        Object.keys(prev).length === 0 ? { [firstLesson.id]: true } : prev,
      );
    }
  }, [planQuery.data]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({
      queryKey: ["education", "study-plans"],
    });
  };

  const archiveMutation = useMutation({
    mutationFn: () => archiveStudyPlan(planId),
    onSuccess: () => {
      toast.success("Учебный план перенесён в архив.");
      setArchiveModalOpen(false);
      invalidateAll();
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось архивировать учебный план."),
      );
    },
  });

  if (planQuery.isLoading) {
    return (
      <section className="rounded-[16px] border border-[#ebe8df] bg-white p-8 text-center text-[14px] text-[#737875]">
        Загрузка учебного плана...
      </section>
    );
  }

  if (planQuery.isError || !planQuery.data) {
    return (
      <section className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white p-8 text-center">
        <p className="text-[14px] text-[#c0392b]">
          Не удалось загрузить учебный план.
        </p>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() => navigate("/study-plans")}
        >
          Вернуться к списку
        </Button>
      </section>
    );
  }

  const plan = planQuery.data;
  const attachedGroups: StudyGroupItem[] = groupsQuery.data?.results ?? [];

  const toggleLesson = (lessonId: number) => {
    setExpandedLessons((prev) => ({ ...prev, [lessonId]: !prev[lessonId] }));
  };

  return (
    <section className="space-y-5 pb-10">
      {/* Header */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <Link
            to="/study-plans"
            className="inline-flex items-center gap-1.5 font-medium text-[#2d5a4c] transition-colors hover:underline"
          >
            <ArrowLeft className="size-3.5" />
            Учебные планы
          </Link>
          <span className="text-[#999c99]">/</span>
          <span className="text-[#737875]">{plan.name}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] font-bold leading-tight text-[#1c211f]">
              {plan.name}
            </h1>
            <span className="inline-flex h-[28px] items-center rounded-full border border-[#ebe8df] bg-[#faf9f5] px-2.5 text-[12px] font-semibold text-[#718096]">
              {plan.code}
            </span>
            <StatusBadge
              status={plan.is_active ? "active" : "archived"}
              label={plan.is_active ? "Активный" : "В архиве"}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leadingIcon={<Copy className="size-3.5" />}
              onClick={() => setCopyModalOpen(true)}
            >
              Сделать копию
            </Button>
            {plan.is_active && (
              <ArchiveButton onClick={() => setArchiveModalOpen(true)} />
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={activeTab === "passport" ? "primary" : "secondary"}
          onClick={() => setActiveTab("passport")}
        >
          Паспорт учебного плана
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "lessons" ? "primary" : "secondary"}
          onClick={() => setActiveTab("lessons")}
        >
          План уроков ({plan.lessons_count})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === "groups" ? "primary" : "secondary"}
          onClick={() => setActiveTab("groups")}
        >
          Прикрепленные группы ({plan.groups_count})
        </Button>
      </div>

      {/* Tab 1: Паспорт учебного плана */}
      {activeTab === "passport" && (
        <div className="space-y-5">
          <div className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white px-6 py-5">
            <h2 className="text-[16px] font-semibold text-[#1c211f]">
              Основные параметры учебного плана
            </h2>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#737875]">Язык</span>
                <span className="text-[14px] font-medium text-[#1c211f]">
                  {plan.language_name}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#737875]">Уровень</span>
                <span className="text-[14px] font-medium text-[#1c211f]">
                  {plan.level_name} ({plan.level_code})
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#737875]">
                  Возрастная категория
                </span>
                <span className="text-[14px] font-medium text-[#1c211f]">
                  {plan.age_category_name} ({plan.age_category_from}–
                  {plan.age_category_to})
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#737875]">
                  Макс. учащихся в группе
                </span>
                <span className="text-[14px] font-medium text-[#1c211f]">
                  {plan.max_students !== null
                    ? `${plan.max_students} чел.`
                    : "Не указано"}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#737875]">
                  Объём программы
                </span>
                <span className="text-[14px] font-medium text-[#1c211f]">
                  {formatLessonsCount(plan.lessons_count)}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[#737875]">Статус</span>
                <span className="text-[14px] font-medium text-[#1c211f]">
                  {plan.is_active ? "Активный" : "В архиве"}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1 rounded-[10px] bg-[#fbfaf7] px-3.5 py-3">
              <span className="text-[12px] font-medium text-[#737875]">
                Описание учебного плана
              </span>
              <p className="whitespace-pre-wrap text-[13px] leading-[19px] text-[#2e3330]">
                {plan.description || "Описание не указано."}
              </p>
            </div>
          </div>

          <div className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white px-6 py-5">
            <h2 className="text-[16px] font-semibold text-[#1c211f]">
              Требования к оснащённости кабинета
            </h2>

            {plan.equipment.length === 0 ? (
              <p className="rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] px-4 py-5 text-center text-[13px] text-[#737875]">
                Требования к оснащённости не указаны.
              </p>
            ) : (
              <div className="overflow-hidden rounded-[10px] border border-[#ebe8df]">
                {plan.equipment.map((item, idx) => (
                  <div
                    key={item.id}
                    className={
                      idx < plan.equipment.length - 1
                        ? "flex items-center justify-between gap-3 border-b border-[#ebe8df] px-4 py-3"
                        : "flex items-center justify-between gap-3 px-4 py-3"
                    }
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[12px] font-semibold text-[#737875]">
                        {padTwo(idx + 1)}
                      </span>
                      <span className="truncate text-[13px] font-medium text-[#1c211f]">
                        {item.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-[12px] text-[#737875]">
                      {item.code}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: План уроков */}
      {activeTab === "lessons" && (
        <div className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white px-6 py-5">
          <h2 className="text-[16px] font-semibold text-[#1c211f]">
            Поурочный план ({formatLessonsCount(plan.lessons.length)})
          </h2>

          {plan.lessons.length === 0 ? (
            <p className="rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] px-4 py-6 text-center text-[13px] text-[#737875]">
              В учебном плане нет добавленных уроков.
            </p>
          ) : (
            <div className="space-y-3">
              {plan.lessons.map((lesson) => {
                const isExpanded = Boolean(expandedLessons[lesson.id]);
                return (
                  <div
                    key={lesson.id}
                    className="space-y-3 rounded-[12px] border border-[#ebe8df] bg-[#fcfbf9] px-4.5 py-3.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p
                        className={
                          isExpanded
                            ? "min-w-0 flex-1 text-[14px] font-semibold text-[#1c211f]"
                            : "min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[14px] font-semibold text-[#1c211f] [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]"
                        }
                        title={lesson.topic}
                      >
                        Урок № {padTwo(lesson.lesson_number)} · {lesson.topic}
                      </p>
                      <CollapseToggleButton
                        collapsed={!isExpanded}
                        onClick={() => toggleLesson(lesson.id)}
                      />
                    </div>

                    {isExpanded && (
                      <div className="space-y-3 pt-1">
                        {lesson.description && (
                          <p className="whitespace-pre-wrap text-[13px] leading-[19px] text-[#404542]">
                            {lesson.description}
                          </p>
                        )}

                        {lesson.links.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[12px] font-medium text-[#737875]">
                              Материалы:
                            </span>
                            {lesson.links.map((link) => (
                              <a
                                key={link.id}
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-[28px] items-center gap-1.5 rounded-full border border-[#ebe8df] bg-[#faf9f5] px-2.5 text-[12px] font-semibold text-[#2d5a4c] transition-colors hover:border-[#2d5a4c] hover:bg-white"
                              >
                                <span>{link.title}</span>
                                <ExternalLink className="size-3" />
                              </a>
                            ))}
                          </div>
                        )}

                        {lesson.homeworks.length > 0 && (
                          <div className="space-y-2 rounded-[8px] border border-[#ebe8df] bg-white px-3.5 py-2.5">
                            <p className="text-[12px] font-semibold text-[#2d5a4c]">
                              Домашние задания ({lesson.homeworks.length})
                            </p>
                            {lesson.homeworks.map((hw, hwIdx) => (
                              <div
                                key={hw.id}
                                className="space-y-1 text-[13px] text-[#1c211f]"
                              >
                                <p className="font-medium">
                                  {hwIdx + 1}. {hw.title}
                                </p>
                                {hw.description && (
                                  <p className="whitespace-pre-wrap pl-4 text-[12px] text-[#404542]">
                                    {hw.description}
                                  </p>
                                )}
                                {hw.links.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pl-4 pt-0.5">
                                    {hw.links.map((link) => (
                                      <a
                                        key={link.id}
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2d5a4c] hover:underline"
                                      >
                                        <span>{link.title}</span>
                                        <ExternalLink className="size-3" />
                                      </a>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {lesson.checkpoints.length > 0 && (
                          <div className="space-y-2 rounded-[8px] border border-[#ebe8df] bg-white px-3.5 py-2.5">
                            <p className="text-[12px] font-semibold text-[#2d5a4c]">
                              Контрольные точки ({lesson.checkpoints.length})
                            </p>
                            {lesson.checkpoints.map((cp, cpIdx) => (
                              <div
                                key={cp.id}
                                className="space-y-1 text-[13px] text-[#1c211f]"
                              >
                                <p className="font-medium">
                                  {cpIdx + 1}. {cp.title}
                                </p>
                                {cp.description && (
                                  <p className="whitespace-pre-wrap pl-4 text-[12px] text-[#404542]">
                                    {cp.description}
                                  </p>
                                )}
                                {cp.links.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pl-4 pt-0.5">
                                    {cp.links.map((link) => (
                                      <a
                                        key={link.id}
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2d5a4c] hover:underline"
                                      >
                                        <span>{link.title}</span>
                                        <ExternalLink className="size-3" />
                                      </a>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Прикрепленные группы */}
      {activeTab === "groups" && (
        <div className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#1c211f]">
              Прикрепленные учебные группы ({plan.groups_count})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-[260px]">
                <Input
                  placeholder="Поиск по группе..."
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                size="md"
                leadingIcon={<Filter className="size-4" />}
                onClick={(e) => {
                  setDraftGroupStatus(groupStatusFilter);
                  setGroupFilterAnchor(
                    groupFilterAnchor ? null : e.currentTarget,
                  );
                }}
              >
                Фильтры
              </Button>
            </div>
          </div>

          {groupStatusFilter.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {groupStatusFilter.map((st) => (
                <FilterChip
                  key={`grp-st-${st}`}
                  label="Статус"
                  value={GROUP_STATUS_LABELS[st] ?? st}
                  onRemove={() =>
                    setGroupStatusFilter((prev) =>
                      prev.filter((item) => item !== st),
                    )
                  }
                />
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-[10px] border border-[#ebe8df]">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ebe8df] bg-[#faf9f5] text-[12px] font-medium text-[#737875]">
                  <th className="px-4 py-2.5">Название группы</th>
                  <th className="px-4 py-2.5">Преподаватель</th>
                  <th className="px-4 py-2.5">Аудитория</th>
                  <th className="px-4 py-2.5">Заполняемость</th>
                  <th className="px-4 py-2.5">Статус</th>
                  <th className="px-4 py-2.5 text-right" />
                </tr>
              </thead>
              <tbody>
                {groupsQuery.isLoading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-[13px] text-[#737875]"
                    >
                      Загрузка групп...
                    </td>
                  </tr>
                ) : attachedGroups.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-6 text-center text-[13px] text-[#737875]"
                    >
                      Прикреплённые группы не найдены.
                    </td>
                  </tr>
                ) : (
                  attachedGroups.map((group) => (
                    <tr
                      key={group.id}
                      className="border-b border-[#ebe8df] text-[13px] last:border-b-0"
                    >
                      <td className="px-4 py-3 font-semibold text-[#2d5a4c]">
                        {group.name}
                      </td>
                      <td className="px-4 py-3 text-[#1c211f]">
                        {group.teacher_name || "Не назначен"}
                      </td>
                      <td className="px-4 py-3 text-[#1c211f]">
                        {group.classroom_name || "Не назначена"}
                      </td>
                      <td className="px-4 py-3 text-[#1c211f]">
                        {group.enrolled_count} / {group.capacity}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={mapGroupBadgeStatus(group.lifecycle_status)}
                          label={
                            GROUP_STATUS_LABELS[group.lifecycle_status] ??
                            group.lifecycle_status
                          }
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-[#2d5a4c]"
                          onClick={() => navigate(`/groups/${group.id}`)}
                        >
                          <span>К группе</span>
                          <ArrowRight className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <AnchoredDropdown
            open={Boolean(groupFilterAnchor)}
            anchorEl={groupFilterAnchor}
            onClose={() => setGroupFilterAnchor(null)}
            align="right"
          >
            <TableFilterMenu
              title="Фильтры групп"
              onClose={() => setGroupFilterAnchor(null)}
              onReset={() => {
                setDraftGroupStatus([]);
                setGroupStatusFilter([]);
                setGroupFilterAnchor(null);
              }}
              onApply={() => {
                setGroupStatusFilter(draftGroupStatus);
                setGroupFilterAnchor(null);
              }}
            >
              <MultiSelectFilterField
                label="Статус группы"
                placeholder="Все статусы"
                selectAllLabel="Выбрать все статусы"
                selectedValues={draftGroupStatus}
                onChange={setDraftGroupStatus}
                options={[
                  { value: "open_set", label: "Формируется" },
                  { value: "active", label: "Идёт обучение" },
                  { value: "completed", label: "Завершена" },
                  { value: "archived", label: "В архиве" },
                ]}
              />
            </TableFilterMenu>
          </AnchoredDropdown>
        </div>
      )}

      <StudyPlanArchiveModal
        open={archiveModalOpen}
        onOpenChange={setArchiveModalOpen}
        plan={plan}
        loading={archiveMutation.isPending}
        onConfirm={() => archiveMutation.mutate()}
      />

      <StudyPlanCopyModal
        open={copyModalOpen}
        onOpenChange={setCopyModalOpen}
        plan={plan}
        onConfirm={() => {
          setCopyModalOpen(false);
          navigate(`/study-plans/new?copyFrom=${plan.id}`);
        }}
      />
    </section>
  );
}
