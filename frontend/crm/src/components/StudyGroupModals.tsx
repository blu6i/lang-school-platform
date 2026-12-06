import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Search, UserPlus } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  type EligibleClientItem,
  formatPhoneDisplay,
  getEligibleGroupClients,
  type GroupMemberItem,
  Input,
  StatusBadge,
  type StudyGroupDetail,
} from "@lang-school/shared";

/**
 * Форматирует возраст в годах с корректным русским склонением или возвращает «—».
 *
 * @param age Возраст ученика в полных годах.
 */
function formatAgeRu(age: number | null | undefined): string {
  if (age === null || age === undefined) return "—";
  const mod100 = age % 100;
  const mod10 = age % 10;
  if (mod100 >= 11 && mod100 <= 19) return `${age} лет`;
  if (mod10 === 1) return `${age} год`;
  if (mod10 >= 2 && mod10 <= 4) return `${age} года`;
  return `${age} лет`;
}

export interface GroupCreateConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  code: string;
  studyPlanLabel: string;
  teacherName: string;
  classroomName: string;
  periodLabel: string;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения создания учебной группы с предупреждением о фиксации параметров.
 */
export function GroupCreateConfirmModal({
  open,
  onOpenChange,
  code,
  studyPlanLabel,
  teacherName,
  classroomName,
  periodLabel,
  loading = false,
  onConfirm,
}: GroupCreateConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[560px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Подтверждение создания группы</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <span className="text-[15px] font-semibold text-[#1a202c]">
              {code} · {studyPlanLabel}
            </span>
            <span className="text-[13px] text-[#718096]">
              Преподаватель: {teacherName} · Аудитория: {classroomName}
            </span>
            <span className="text-[13px] text-[#718096]">
              Период: {periodLabel}
            </span>
          </div>

          <div className="flex items-start gap-3 rounded-[10px] border border-[#d69e2e]/50 bg-[#fefcbf]/40 p-4">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#b7791f]" />
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-[#975a16]">
                Внимание: дальнейшее редактирование будет недоступно
              </span>
              <span className="text-[13px] text-[#975a16]">
                После подтверждения создания группы изменить учебный план и базовые
                параметры группы будет невозможно.
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Отмена
            </Button>
            <Button type="button" onClick={onConfirm} disabled={loading}>
              {loading ? "Создание..." : "Подтвердить и создать"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface GroupArchiveModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group: StudyGroupDetail;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения переноса учебной группы в архив.
 */
export function GroupArchiveModal({
  open,
  onOpenChange,
  group,
  loading = false,
  onConfirm,
}: GroupArchiveModalProps) {
  const statusLabel =
    group.lifecycle_status === "active"
      ? "В работе"
      : group.lifecycle_status === "open_set"
        ? "Набор открыт"
        : "В архиве";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[560px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Архивация учебной группы</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <span className="text-[15px] font-semibold text-[#1a202c]">
              {group.code || group.name} · {group.language_name} —{" "}
              {group.level_name || group.level_code}
            </span>
            <span className="text-[13px] text-[#718096]">
              Преподаватель: {group.teacher_name || "Не назначен"} · Учеников:{" "}
              {group.enrolled_count} / {group.capacity}
            </span>
            <span className="text-[13px] text-[#718096]">
              Проведено занятий: {group.completed_lessons_count} из{" "}
              {group.lessons_count} · Статус: {statusLabel}
            </span>
          </div>

          <div className="flex items-start gap-3 rounded-[10px] border border-[#d69e2e]/50 bg-[#fefcbf]/40 p-4">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#b7791f]" />
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-[#975a16]">
                Группа будет перенесена в архив
              </span>
              <span className="text-[13px] text-[#975a16]">
                Новые занятия и зачисления станут недоступны. Историю посещений и
                оценок можно будет просматривать в архиве.
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={onConfirm}
              disabled={loading}
            >
              {loading ? "Архивация..." : "Перенести в архив"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface AddGroupMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: number;
  loading?: boolean;
  onSelect: (client: EligibleClientItem) => void;
}

/**
 * Модальное окно поиска и добавления подходящего ученика в состав учебной группы.
 */
export function AddGroupMemberModal({
  open,
  onOpenChange,
  groupId,
  loading = false,
  onSelect,
}: AddGroupMemberModalProps) {
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const eligibleQuery = useQuery({
    queryKey: ["group", groupId, "eligible-clients", search.trim()],
    queryFn: () =>
      getEligibleGroupClients(groupId, {
        search: search.trim() || undefined,
      }),
    enabled: open && groupId > 0,
  });

  const ageFrom = eligibleQuery.data?.age_from;
  const ageTo = eligibleQuery.data?.age_to;
  const candidates = eligibleQuery.data?.results ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[620px]">
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Добавить ученика в группу</DialogTitle>
          </DialogHeader>

          <p className="text-[13px] text-[#718096]">
            {ageFrom !== null && ageFrom !== undefined && ageTo !== null && ageTo !== undefined
              ? `Отображаются активные ученики, подходящие по возрастной категории (${ageFrom}–${ageTo} лет).`
              : "Отображаются активные ученики, ещё не состоящие в этой группе."}
          </p>

          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по ФИО или номеру телефона..."
            leadingIcon={<Search className="size-4 text-[#718096]" />}
          />

          <div className="flex max-h-[320px] flex-col gap-2.5 overflow-y-auto pr-1">
            {eligibleQuery.isLoading ? (
              <div className="py-6 text-center text-[13px] text-[#718096]">
                Поиск подходящих учеников...
              </div>
            ) : candidates.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#faf9f5] px-4 py-6 text-center text-[13px] text-[#718096]">
                Подходящие активные ученики не найдены.
              </div>
            ) : (
              candidates.map((client) => (
                <button
                  key={client.id}
                  type="button"
                  disabled={loading}
                  onClick={() => onSelect(client)}
                  className="flex cursor-pointer items-center justify-between gap-4 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] px-4 py-3 text-left transition-colors hover:border-[#2d5a4c] hover:bg-[#ebf5f0]/40 disabled:opacity-60"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[14px] font-semibold text-[#1a202c]">
                      {client.full_name}
                    </span>
                    <span className="text-[12px] text-[#718096]">
                      {client.phone ? formatPhoneDisplay(client.phone) : "Телефон не указан"}
                      {client.age !== null ? ` · ${formatAgeRu(client.age)}` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status="active" label="Активный" />
                    <UserPlus className="size-4 text-[#2d5a4c]" />
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Отмена
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface RemoveGroupMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: GroupMemberItem | null;
  groupCode: string;
  loading?: boolean;
  onConfirm: () => void;
}

/**
 * Модальное окно подтверждения исключения ученика из состава учебной группы.
 */
export function RemoveGroupMemberModal({
  open,
  onOpenChange,
  member,
  groupCode,
  loading = false,
  onConfirm,
}: RemoveGroupMemberModalProps) {
  if (!member) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[540px]">
        <div className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>Исключить ученика из группы</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <span className="text-[15px] font-semibold text-[#1a202c]">
              {member.full_name}
              {member.age !== null ? ` · ${formatAgeRu(member.age)}` : ""}
            </span>
            <span className="text-[13px] text-[#718096]">
              Группа: {groupCode}
            </span>
          </div>

          <div className="flex items-start gap-3 rounded-[10px] border border-[#d69e2e]/50 bg-[#fefcbf]/40 p-4">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#b7791f]" />
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold text-[#975a16]">
                Ученик будет отчислен из состава группы
              </span>
              <span className="text-[13px] text-[#975a16]">
                Место в группе освободится, а доступ к будущим занятиям прекратится.
                История оценок сохранится в журнале.
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Отмена
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={onConfirm}
              disabled={loading}
            >
              {loading ? "Исключение..." : "Исключить ученика"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
