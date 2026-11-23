import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import {
  type ApplicationStatus,
  Button,
  getApplicationById,
  Input,
  PropertyItem,
  StatusBadge,
  type StatusBadgeStatus,
  transitionApplicationStatus,
  updateApplication,
  useLanguages,
  useLevels,
  useRelationTypes,
} from "@lang-school/shared";

import { GroupSelectModal } from "../../components/GroupSelectModal";

const STATUS_TO_BADGE: Record<ApplicationStatus, StatusBadgeStatus> = {
  new: "new",
  in_progress: "in_progress",
  approved: "enrolled",
  enrolled: "enrolled",
  rejected: "rejected",
  canceled: "archived",
};

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  new: "Новая",
  in_progress: "В работе",
  approved: "Одобрена (клиент создан)",
  enrolled: "Зачислен",
  rejected: "Отказ",
  canceled: "Отменена",
};

export function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const appId = Number(id);
  const queryClient = useQueryClient();

  const languages = useLanguages();
  const levels = useLevels();
  const relationTypes = useRelationTypes();

  const [groupModalOpen, setGroupModalOpen] = React.useState(false);
  const [newStatus, setNewStatus] = React.useState<ApplicationStatus>("in_progress");
  const [statusComment, setStatusComment] = React.useState("");
  const [rejectionReason, setRejectionReason] = React.useState("");
  const [feedbackMsg, setFeedbackMsg] = React.useState<string | null>(null);

  const appQuery = useQuery({
    queryKey: ["admissions", "application", appId],
    queryFn: () => getApplicationById(appId),
    enabled: Number.isFinite(appId) && appId > 0,
  });

  React.useEffect(() => {
    if (appQuery.data) {
      setNewStatus(appQuery.data.current_status);
    }
  }, [appQuery.data]);

  const updateGroupMutation = useMutation({
    mutationFn: (groupId: number) =>
      updateApplication(appId, { target_group_id: groupId }),
    onSuccess: () => {
      setFeedbackMsg("Учебная группа обновлена.");
      void queryClient.invalidateQueries({
        queryKey: ["admissions", "application", appId],
      });
    },
  });

  const transitionMutation = useMutation({
    mutationFn: () =>
      transitionApplicationStatus(appId, {
        new_status: newStatus,
        description: statusComment.trim(),
        rejection_reason:
          newStatus === "rejected" ? rejectionReason.trim() : "",
      }),
    onSuccess: () => {
      setStatusComment("");
      setRejectionReason("");
      setFeedbackMsg("Статус заявки обновлён.");
      void queryClient.invalidateQueries({
        queryKey: ["admissions", "application", appId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["admissions", "applications"],
      });
    },
  });

  if (appQuery.isLoading) {
    return (
      <p className="text-[14px] text-[var(--text-muted,#718096)]">
        Загрузка заявки...
      </p>
    );
  }

  const app = appQuery.data;
  if (!app) {
    return (
      <div className="space-y-3">
        <Link
          to="/applications"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
        >
          <ArrowLeft className="size-4" />К списку заявок
        </Link>
        <p className="text-[14px] text-[var(--status-canceled-fg,#c0392b)]">
          Заявка не найдена.
        </p>
      </div>
    );
  }

  const applicant = app.guest_applicant;
  const child = app.target_guest_child;
  const isMinor = Boolean(child || app.target_client_child);

  const applicantFullName = applicant
    ? [applicant.last_name, applicant.first_name, applicant.middle_name]
        .filter(Boolean)
        .join(" ")
    : `Клиент #${app.client_applicant ?? "—"}`;

  const childFullName = child
    ? [child.last_name, child.first_name, child.middle_name]
        .filter(Boolean)
        .join(" ")
    : null;

  const langName =
    languages.data?.find((l) => l.id === app.target_language)?.name ??
    `Язык #${app.target_language}`;
  const levelObj = levels.data?.find((l) => l.id === app.target_level);
  const levelLabel = levelObj
    ? `${levelObj.code} — ${levelObj.name}`
    : "Не указан";
  const relationName = child
    ? relationTypes.data?.find((r) => r.id === child.relation_type)?.name ??
      `Родство #${child.relation_type}`
    : null;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/applications"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary,#4a5568)] hover:text-[var(--text-primary,#1a202c)]"
          >
            <ArrowLeft className="size-4" />
            Заявки
          </Link>
          <span className="text-[var(--text-muted,#718096)]">/</span>
          <h1 className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
            Заявка № {app.id}
          </h1>
          <StatusBadge
            status={STATUS_TO_BADGE[app.current_status] ?? "new"}
            label={STATUS_LABELS[app.current_status] ?? app.current_status}
          />
          <StatusBadge
            status={isMinor ? "open_set" : "draft"}
            showLeadingIcon={false}
            label={isMinor ? "Несовершеннолетний" : "Взрослый"}
          />
        </div>
      </div>

      {/* Related applications banner (154:1133) */}
      {app.related_applications.length > 0 && (
        <div className="flex flex-col gap-2 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--status-warning-bg,#fdf6ed)] p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--status-warning-fg,#b86b1b)]">
            <AlertTriangle className="size-4 shrink-0" />
            <span>
              Заявки с тем же телефоном и почтой ({applicant?.phone ?? "—"} ·{" "}
              {applicant?.email || "—"})
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {app.related_applications.map((rel) => (
              <Link
                key={rel.id}
                to={`/applications/${rel.id}`}
                className="inline-flex items-center gap-2 rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-primary,#1a202c)] hover:border-[var(--brand-primary,#2d5a4c)]"
              >
                <span>Заявка № {rel.id}</span>
                <StatusBadge
                  status={STATUS_TO_BADGE[rel.current_status] ?? "new"}
                  label={STATUS_LABELS[rel.current_status] ?? rel.current_status}
                />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Card 1: Данные клиента / представителя и ребёнка */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
            {isMinor
              ? "Данные законного представителя и ребёнка"
              : "Данные клиента и контакты"}
          </h2>
          <StatusBadge
            status={app.has_existing_client ? "active" : "draft"}
            showLeadingIcon={false}
            label={
              app.has_existing_client
                ? "Клиент найден в базе"
                : "Клиента нет в базе"
            }
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label={isMinor ? "ФИО представителя" : "ФИО заявителя"}
            value={applicantFullName}
            locked
            readOnly
          />
          <Input
            label="Контактный телефон"
            fieldType="phone"
            value={applicant?.phone?.replace(/^\+7/, "") ?? ""}
            locked
            readOnly
          />
          <Input
            label="Электронная почта (Email)"
            fieldType="email"
            value={applicant?.email ?? ""}
            locked
            readOnly
          />
        </div>

        {child && (
          <div className="grid grid-cols-1 gap-4 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-4 sm:grid-cols-3">
            <Input
              label="ФИО ребёнка"
              value={childFullName ?? ""}
              locked
              readOnly
            />
            <Input
              label="Дата рождения ребёнка"
              fieldType="date"
              value={child.birth_date}
              locked
              readOnly
            />
            <Input
              label="Кем приходится представитель"
              value={relationName ?? ""}
              locked
              readOnly
            />
          </div>
        )}
      </div>

      {/* Card 2: Детали обращения */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
          Детали обращения и учебные потребности
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Выбранный язык" value={langName} locked readOnly />
          <Input
            label="Самооценка уровня знаний"
            value={levelLabel}
            locked
            readOnly
          />
        </div>
        <div className="space-y-1">
          <p className="text-[13px] font-medium text-[var(--text-secondary,#4a5568)]">
            Комментарий и пожелания студента
          </p>
          <div className="rounded-[8px] border border-dashed border-[var(--border-input,#d9d5ca)] bg-[var(--surface-card-subtle,#faf9f5)] px-3 py-2.5 text-[14px] text-[var(--text-primary,#1a202c)]">
            {app.client_description || "Комментарий не оставлен."}
          </div>
        </div>
      </div>

      {/* Card 3: Подбор группы */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
            Подбор группы и распределение
          </h2>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => setGroupModalOpen(true)}
            leadingIcon={<Users className="size-4" />}
          >
            {app.target_group ? "Выбрать другую группу" : "Выбрать группу"}
          </Button>
        </div>

        {app.target_group_name ? (
          <PropertyItem label="Назначенная группа">
            <StatusBadge status="open_set" label={app.target_group_name} />
          </PropertyItem>
        ) : (
          <p className="text-[14px] text-[var(--text-muted,#718096)]">
            Группа ещё не выбрана. Нажмите «Выбрать группу», чтобы подобрать
            подходящее расписание.
          </p>
        )}
      </div>

      {/* Card 4: Обработка статуса и история изменений */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
          Обработка статуса и история изменений ({app.audits.length})
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PropertyItem label="Текущий статус" className="w-full justify-between">
            <StatusBadge
              status={STATUS_TO_BADGE[app.current_status] ?? "new"}
              label={STATUS_LABELS[app.current_status] ?? app.current_status}
            />
          </PropertyItem>

          <Input
            label="Новый статус"
            fieldType="select"
            value={newStatus}
            onChange={(e) =>
              setNewStatus(e.target.value as ApplicationStatus)
            }
            options={[
              { value: "new", label: "Новая" },
              { value: "in_progress", label: "В работе" },
              { value: "approved", label: "Одобрена (создать клиента)" },
              { value: "rejected", label: "Отказ" },
            ]}
          />
        </div>

        {newStatus === "rejected" && (
          <Input
            label="Причина отказа"
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Укажите причину отказа..."
          />
        )}

        <div className="space-y-1.5">
          <label className="text-[13px] font-medium text-[var(--text-secondary,#4a5568)]">
            Комментарий к изменению статуса или заметка
          </label>
          <textarea
            rows={2}
            value={statusComment}
            onChange={(e) => setStatusComment(e.target.value)}
            placeholder="Заметка сохранится в истории вместе с выбранным статусом..."
            className="w-full rounded-[var(--radius-md,8px)] border border-[var(--border-input,#d9d5ca)] bg-[var(--surface-input,white)] px-3 py-2 text-[14px] text-[var(--text-primary,#1a202c)] outline-none focus:border-2 focus:border-[var(--border-focus,#2d5a4c)]"
          />
        </div>

        {feedbackMsg && (
          <p className="text-[13px] text-[var(--status-live-fg,#1e6b4d)]">
            {feedbackMsg}
          </p>
        )}

        <div className="flex justify-end">
          <Button
            variant="primary"
            size="md"
            loading={transitionMutation.isPending}
            onClick={() => transitionMutation.mutate()}
          >
            Сохранить статус
          </Button>
        </div>

        {app.audits.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-[var(--border-subtle,#ebe8df)] pt-4">
            {app.audits.map((audit) => (
              <div
                key={audit.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[var(--surface-card-subtle,#faf9f5)] px-3 py-2 text-[13px]"
              >
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status={
                      STATUS_TO_BADGE[audit.new_status as ApplicationStatus] ??
                      "draft"
                    }
                    label={
                      STATUS_LABELS[audit.new_status as ApplicationStatus] ??
                      audit.new_status
                    }
                  />
                  <span className="text-[var(--text-primary,#1a202c)]">
                    {audit.description || audit.rejection_reason || "Без комментария"}
                  </span>
                </div>
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  {new Date(audit.changed_at).toLocaleString("ru-RU")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <GroupSelectModal
        open={groupModalOpen}
        onOpenChange={setGroupModalOpen}
        selectedGroupId={app.target_group}
        onSelect={(group) => updateGroupMutation.mutate(group.id)}
      />
    </div>
  );
}
