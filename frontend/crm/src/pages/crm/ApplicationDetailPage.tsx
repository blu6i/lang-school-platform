import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  Lock,
  Plus,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import {
  addApplicationNote,
  type ApplicationStatus,
  Button,
  createClientChild,
  createClientFromApplication,
  duplicateApplication,
  enrollApplication,
  formatPhoneMask,
  getApplicationById,
  Input,
  normalizePhone,
  releaseApplicationLock,
  StatusBadge,
  type StatusBadgeStatus,
  type StudyGroupItem,
  takeApplicationInWork,
  Textarea,
  Tooltip,
  transitionApplicationStatus,
  updateApplication,
  useToast,
} from "@lang-school/shared";

import {
  AddChildModal,
  ConfirmEnrollModal,
  CreateClientConfirmModal,
  DuplicateApplicationModal,
  SaveStatusConfirmModal,
  type SubjectOption,
  SubjectSelectModal,
  SwitchApplicationConfirmModal,
} from "../../components/ApplicationModals";
import { GroupSelectModal } from "../../components/GroupSelectModal";

const STATUS_TO_BADGE: Record<ApplicationStatus, StatusBadgeStatus> = {
  new: "new",
  in_review: "in_progress",
  on_hold: "on_hold",
  approved: "enrolled",
  rejected: "rejected",
  canceled: "archived",
};

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  new: "Новый",
  in_review: "В работе",
  on_hold: "Ожидание",
  approved: "Одобрен",
  rejected: "Отказ",
  canceled: "Отменён",
};

function formatAuditDescription(description: string): string {
  if (!description) return "Без комментария";
  return description.replace(
    /^Статус изменён на (new|in_review|on_hold|approved|rejected|canceled)\.$/,
    (_match, code: ApplicationStatus) => `Статус изменён на «${STATUS_LABELS[code]}».`,
  );
}

function toIsoDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(trimmed);
  if (!match) return null;
  const [, d, m, y] = match;
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  if (
    dt.getFullYear() !== Number(y) ||
    dt.getMonth() !== Number(m) - 1 ||
    dt.getDate() !== Number(d)
  ) {
    return null;
  }
  return `${y}-${m}-${d}`;
}

function calculateAgeFromIso(isoDate: string | null): number | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const today = new Date();
  let age = today.getFullYear() - y;
  if (
    today.getMonth() < m ||
    (today.getMonth() === m && today.getDate() < d)
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function extractApiError(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: unknown } })?.response?.data;
  if (!data || typeof data !== "object") return fallback;
  const record = data as Record<string, unknown>;
  if (typeof record.detail === "string") return record.detail;
  const messages: string[] = [];
  for (const [field, val] of Object.entries(record)) {
    if (Array.isArray(val)) {
      messages.push(`${field}: ${val.join(", ")}`);
    } else if (typeof val === "string") {
      messages.push(`${field}: ${val}`);
    }
  }
  return messages.length > 0 ? messages.join("; ") : fallback;
}

export function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const appId = Number(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  // Client draft fields (when client is not yet in DB — 135:7091)
  const [lastName, setLastName] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [middleName, setMiddleName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [birthDate, setBirthDate] = React.useState("");
  const [computedAge, setComputedAge] = React.useState<number | null>(null);

  // Subject & group selection
  const [selectedSubjectId, setSelectedSubjectId] = React.useState<number | null>(
    null,
  );
  const [selectedGroup, setSelectedGroup] =
    React.useState<StudyGroupItem | null>(null);

  // Status & note
  const [newStatus, setNewStatus] =
    React.useState<ApplicationStatus>("in_review");
  const [statusComment, setStatusComment] = React.useState("");

  // Modals
  const [createClientModalOpen, setCreateClientModalOpen] =
    React.useState(false);
  const [addChildModalOpen, setAddChildModalOpen] = React.useState(false);
  const [subjectModalOpen, setSubjectModalOpen] = React.useState(false);
  const [groupModalOpen, setGroupModalOpen] = React.useState(false);
  const [enrollModalOpen, setEnrollModalOpen] = React.useState(false);
  const [duplicateModalOpen, setDuplicateModalOpen] = React.useState(false);
  const [saveStatusModalOpen, setSaveStatusModalOpen] = React.useState(false);
  const [showAllRelated, setShowAllRelated] = React.useState(false);
  const [switchTargetId, setSwitchTargetId] = React.useState<number | null>(
    null,
  );

  const appQuery = useQuery({
    queryKey: ["admissions", "application", appId],
    queryFn: () => getApplicationById(appId),
    enabled: Number.isFinite(appId) && appId > 0,
    refetchOnMount: "always",
  });

  const app = appQuery.data;
  const matchedClient = app?.matched_client ?? null;

  React.useEffect(() => {
    if (!app) return;
    setNewStatus(app.current_status);

    if (app.matched_client) {
      const u = app.matched_client.user;
      setLastName(u.last_name ?? "");
      setFirstName(u.first_name ?? "");
      setMiddleName(u.middle_name ?? "");
      setPhone(u.primary_phone ?? "");
      setEmail(u.email ?? "");
      setBirthDate(u.birth_date ?? "");
      setComputedAge(
        app.matched_client.age ?? calculateAgeFromIso(u.birth_date),
      );

      if (app.target_client_child) {
        setSelectedSubjectId(app.target_client_child);
      } else if (selectedSubjectId === null) {
        setSelectedSubjectId(app.matched_client.id);
      }
    } else if (app.guest_applicant) {
      const g = app.guest_applicant;
      setLastName(g.last_name ?? "");
      setFirstName(g.first_name ?? "");
      setMiddleName(g.middle_name ?? "");
      setPhone(g.phone ?? "");
      setEmail(g.email ?? "");
      setBirthDate(g.birth_date ?? "");
      setComputedAge(calculateAgeFromIso(g.birth_date));
    }
  }, [app]);

  const handleBirthDateBlur = () => {
    const iso = toIsoDate(birthDate);
    setComputedAge(calculateAgeFromIso(iso));
  };

  const subjectOptions: SubjectOption[] = React.useMemo(() => {
    if (!matchedClient) return [];
    const parentName =
      [
        matchedClient.user.last_name,
        matchedClient.user.first_name,
        matchedClient.user.middle_name,
      ]
        .filter(Boolean)
        .join(" ") ||
      matchedClient.user.email ||
      matchedClient.user.primary_phone ||
      "Клиент";

    const list: SubjectOption[] = [
      {
        id: matchedClient.id,
        fullName: parentName,
        isChild: false,
        subtitle:
          matchedClient.age !== null
            ? `Клиент · ${matchedClient.age} лет`
            : "Клиент",
      },
    ];

    for (const rel of matchedClient.children ?? []) {
      list.push({
        id: rel.child_client,
        fullName: rel.child_name,
        isChild: true,
        subtitle: `Ребёнок (${rel.relation_type_name})`,
      });
    }
    return list;
  }, [matchedClient]);

  const currentSubject = React.useMemo(
    () =>
      subjectOptions.find((s) => s.id === selectedSubjectId) ??
      subjectOptions[0] ??
      null,
    [subjectOptions, selectedSubjectId],
  );

  const subjectAgeCategory: "adult" | "child" | undefined = React.useMemo(() => {
    if (!currentSubject) return undefined;
    if (currentSubject.isChild) return "child";
    if (matchedClient?.age !== null && matchedClient?.age !== undefined) {
      return matchedClient.age < 18 ? "child" : "adult";
    }
    return "adult";
  }, [currentSubject, matchedClient]);

  const invalidateApp = () => {
    void queryClient.invalidateQueries({
      queryKey: ["admissions", "application", appId],
    });
    void queryClient.invalidateQueries({
      queryKey: ["admissions", "applications"],
    });
  };

  const createClientMutation = useMutation({
    mutationFn: () => {
      const trimmedBirth = birthDate.trim();
      const isoBirth = toIsoDate(trimmedBirth);
      if (!isoBirth) {
        throw new Error("INVALID_BIRTH_DATE");
      }
      const normalizedPhone = normalizePhone(phone);
      if (phone.trim() && !normalizedPhone) {
        throw new Error("INVALID_PHONE");
      }
      return createClientFromApplication(appId, {
        is_child: false,
        last_name: lastName.trim(),
        first_name: firstName.trim(),
        middle_name: middleName.trim(),
        birth_date: isoBirth,
        phone: normalizedPhone,
        email: email.trim() || null,
      });
    },
    onSuccess: async (res) => {
      setCreateClientModalOpen(false);
      toast.success("Профиль клиента создан и привязан к заявке.");
      if (res.client?.id) {
        setSelectedSubjectId(res.client.id);
      }
      invalidateApp();
    },
    onError: (err: unknown) => {
      setCreateClientModalOpen(false);
      if (err instanceof Error && err.message === "INVALID_BIRTH_DATE") {
        toast.error("Укажите корректную дату рождения в формате ДД.ММ.ГГГГ.");
        return;
      }
      if (err instanceof Error && err.message === "INVALID_PHONE") {
        toast.error("Укажите корректный номер телефона (10 цифр).");
        return;
      }
      toast.error(extractApiError(err, "Не удалось создать профиль клиента."));
    },
  });

  const addChildMutation = useMutation({
    mutationFn: (payload: {
      last_name: string;
      first_name: string;
      middle_name: string;
      birth_date: string;
      relation_type_id: number;
    }) =>
      createClientChild(matchedClient!.id, {
        ...payload,
        application_id: appId,
      }),
    onSuccess: (childProfile) => {
      setAddChildModalOpen(false);
      setSelectedSubjectId(childProfile.id);
      toast.success("Ребёнок добавлен и выбран в качестве субъекта.");
      invalidateApp();
    },
    onError: (err: unknown) => {
      toast.error(
        extractApiError(err, "Не удалось добавить ребёнка к профилю клиента."),
      );
    },
  });

  const bindGroupMutation = useMutation({
    mutationFn: async (group: StudyGroupItem) => {
      await updateApplication(appId, { target_group_id: group.id });
      await addApplicationNote(appId, {
        description: `Подобрана учебная группа: ${group.name}`,
      });
      return group;
    },
    onSuccess: (group) => {
      setSelectedGroup(group);
      toast.success(`Группа ${group.name} привязана к заявке.`);
      invalidateApp();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось привязать учебную группу."));
    },
  });

  const enrollMutation = useMutation({
    mutationFn: () =>
      enrollApplication(appId, {
        group_id: selectedGroup?.id ?? app?.target_group,
        client_id: currentSubject?.id,
      }),
    onSuccess: () => {
      setEnrollModalOpen(false);
      toast.success("Субъект успешно зачислен в учебную группу.");
      invalidateApp();
    },
    onError: (err: unknown) => {
      setEnrollModalOpen(false);
      toast.error(
        extractApiError(err, "Не удалось зачислить субъекта в группу."),
      );
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: () => duplicateApplication(appId),
    onSuccess: (copy) => {
      setDuplicateModalOpen(false);
      toast.success(`Создана копия заявки № ${copy.id}.`);
      navigate(`/applications/${copy.id}`);
    },
    onError: (err: unknown) => {
      setDuplicateModalOpen(false);
      toast.error(extractApiError(err, "Не удалось создать копию заявки."));
    },
  });

  const takeInWorkMutation = useMutation({
    mutationFn: () => takeApplicationInWork(appId),
    onSuccess: () => {
      toast.success("Заявка взята в работу.");
      invalidateApp();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось взять заявку в работу."));
    },
  });

  const releaseLockMutation = useMutation({
    mutationFn: () => releaseApplicationLock(appId),
    onSuccess: () => {
      toast.success("Заявка освобождена.");
      invalidateApp();
    },
    onError: (err: unknown) => {
      toast.error(extractApiError(err, "Не удалось освободить заявку."));
    },
  });

  const saveStatusOrNoteMutation = useMutation({
    mutationFn: async (releaseLock: boolean) => {
      if (!app) return;
      if (newStatus === app.current_status && newStatus !== "on_hold") {
        if (!statusComment.trim()) return;
        return addApplicationNote(appId, { description: statusComment.trim() });
      }
      return transitionApplicationStatus(appId, {
        new_status: newStatus,
        description: statusComment.trim(),
        release_lock: releaseLock,
      });
    },
    onSuccess: (_data, releaseLock) => {
      setSaveStatusModalOpen(false);
      setStatusComment("");
      toast.success(
        releaseLock
          ? "Статус сохранён, заявка освобождена."
          : "Статус и заметка сохранены.",
      );
      invalidateApp();
    },
    onError: (err: unknown) => {
      setSaveStatusModalOpen(false);
      toast.error(extractApiError(err, "Не удалось обновить статус заявки."));
    },
  });

  if (appQuery.isLoading) {
    return (
      <p className="text-[14px] text-[var(--text-muted,#718096)]">
        Загрузка заявки...
      </p>
    );
  }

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

  const rawGuestName = app.guest_applicant
    ? [
        app.guest_applicant.last_name,
        app.guest_applicant.first_name,
        app.guest_applicant.middle_name,
      ]
        .filter(Boolean)
        .join(" ")
    : "—";

  const clientFullName =
    [lastName, firstName, middleName].filter(Boolean).join(" ") || rawGuestName;

  const canCreateClient =
    !matchedClient &&
    Boolean(lastName.trim() && firstName.trim() && (phone.trim() || email.trim()));

  const activeGroupId = selectedGroup?.id ?? app.target_group;
  const activeGroupName = selectedGroup?.name ?? app.target_group_name;
  const isReadonly = app.is_readonly;
  const isFinalStatus =
    app.current_status === "approved" ||
    app.current_status === "rejected" ||
    app.current_status === "canceled";
  const isRejecting =
    newStatus === "rejected" && app.current_status !== "rejected";
  const isSaveDisabled =
    isReadonly ||
    (newStatus === app.current_status && !statusComment.trim()) ||
    (isRejecting && !statusComment.trim());

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5 pb-10">
      {/* Top Header */}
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
            status="draft"
            showLeadingIcon={false}
            label="Запись на занятия"
          />
          {isReadonly && (
            <span className="inline-flex items-center rounded-full border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary,#4a5568)]">
              Только чтение
            </span>
          )}
        </div>

        {!isReadonly && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              loading={releaseLockMutation.isPending}
              onClick={() => releaseLockMutation.mutate()}
              leadingIcon={<Unlock className="size-4" />}
            >
              Освободить
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDuplicateModalOpen(true)}
              leadingIcon={<Copy className="size-4" />}
            >
              Создать копию
            </Button>
          </div>
        )}
      </div>

      {/* Readonly / Lock banner */}
      {isReadonly && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] px-4 py-3 ${
            app.can_take_in_work
              ? "bg-[var(--surface-card-subtle,#faf9f5)]"
              : "bg-[var(--status-warning-bg,#fdf6ed)]"
          }`}
        >
          <div className="flex items-center gap-2.5 text-[13px] font-medium text-[var(--text-primary,#1a202c)]">
            {app.can_take_in_work ? (
              <Eye className="size-4 shrink-0 text-[var(--text-secondary,#4a5568)]" />
            ) : (
              <Lock className="size-4 shrink-0 text-[var(--status-warning-fg,#b86b1b)]" />
            )}
            <span>
              {app.can_take_in_work
                ? "Режим просмотра. Заявка свободна — возьмите её в работу, чтобы редактировать."
                : `Режим просмотра. Заявку сейчас обрабатывает: ${app.locked_by_name ?? `Сотрудник #${app.locked_by}`}.`}
            </span>
          </div>

          {app.can_take_in_work && (
            <Button
              variant="primary"
              size="sm"
              loading={takeInWorkMutation.isPending}
              onClick={() => takeInWorkMutation.mutate()}
              leadingIcon={<Clock className="size-4" />}
            >
              Взять в работу
            </Button>
          )}
        </div>
      )}

      {/* Active related applications block (185:3514) */}
      {(() => {
        const terminalStatuses = new Set<ApplicationStatus>([
          "approved",
          "rejected",
          "canceled",
        ]);
        const activeRelated = app.related_applications.filter(
          (rel) => !terminalStatuses.has(rel.current_status),
        );
        if (activeRelated.length === 0) return null;

        const currentName =
          [lastName, firstName, middleName].filter(Boolean).join(" ") ||
          app.guest_applicant?.first_name ||
          `Заявка № ${app.id}`;

        const items = [
          ...(!terminalStatuses.has(app.current_status)
            ? [
                {
                  id: app.id,
                  current_status: app.current_status,
                  applicant_name: currentName,
                  isCurrent: true,
                },
              ]
            : []),
          ...activeRelated.map((rel) => ({
            id: rel.id,
            current_status: rel.current_status,
            applicant_name: rel.applicant_name || currentName,
            isCurrent: false,
          })),
        ];

        const visibleItems = showAllRelated ? items : items.slice(0, 3);
        const contactPhoneRaw =
          app.matched_client?.user.primary_phone ||
          app.guest_applicant?.phone ||
          "";
        const contactPhoneFormatted = formatPhoneMask(contactPhoneRaw);
        const contactLabel = contactPhoneFormatted
          ? `+7 ${contactPhoneFormatted}`
          : app.matched_client?.user.email ||
            app.guest_applicant?.email ||
            "—";

        return (
          <div className="flex flex-col gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--status-warning-bg,#fdf6ed)] px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-semibold leading-5 text-[var(--text-primary,#1a202c)]">
                Заявки с тем же телефоном ({contactLabel})
              </p>
              <StatusBadge status="new" label={`Всего: ${items.length}`} />
            </div>

            <div className="flex flex-col gap-2.5">
              {visibleItems.map((item) => {
                const badge = (
                  <StatusBadge
                    status={STATUS_TO_BADGE[item.current_status] ?? "new"}
                    label={
                      STATUS_LABELS[item.current_status] ?? item.current_status
                    }
                  />
                );

                if (item.isCurrent) {
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-3.5 py-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                          Заявка № {item.id}
                        </span>
                        <span className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                          {item.applicant_name}
                        </span>
                        {badge}
                      </div>
                      <span className="text-[12px] font-medium text-[var(--text-muted,#718096)]">
                        Текущая
                      </span>
                    </div>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSwitchTargetId(item.id)}
                    className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--brand-primary,#2d5a4c)]"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                        Заявка № {item.id}
                      </span>
                      <span className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                        {item.applicant_name}
                      </span>
                      {badge}
                    </div>
                    <span className="text-[12px] font-medium text-[var(--brand-primary,#2d5a4c)]">
                      Перейти →
                    </span>
                  </button>
                );
              })}
            </div>

            {items.length > 3 && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllRelated((prev) => !prev)}
                  trailingIcon={
                    showAllRelated ? (
                      <ChevronUp className="size-4" />
                    ) : (
                      <ChevronDown className="size-4" />
                    )
                  }
                >
                  {showAllRelated ? "Свернуть" : "Развернуть"}
                </Button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Card 1: Исходные данные заявки (135:7091) */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
            Исходные данные заявки
          </h2>
          <span className="text-[12px] text-[var(--text-muted,#718096)]">
            Форма обратной связи ·{" "}
            {new Date(app.submitted_at).toLocaleString("ru-RU")}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Имя в заявке (как указал клиент)"
            value={rawGuestName}
            locked
            readOnly
          />
          <Input
            label="Телефон"
            fieldType="phone"
            value={app.guest_applicant?.phone ?? ""}
            locked
            readOnly
          />
        </div>

        <div className="space-y-1">
          <p className="text-[13px] font-medium text-[var(--text-secondary,#4a5568)]">
            Комментарий из заявки
          </p>
          <div className="rounded-[8px] border border-dashed border-[var(--border-input,#d9d5ca)] bg-[var(--surface-card-subtle,#faf9f5)] px-3 py-2.5 text-[14px] text-[var(--text-primary,#1a202c)]">
            {app.client_description || "Комментарий не оставлен."}
          </div>
        </div>
      </div>

      {/* Card 2: Данные клиента и контакты (135:7091 / 245:2656 / 154:1133) */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
              Данные клиента и контакты
            </h2>
            <StatusBadge
              status={matchedClient ? "active" : "draft"}
              showLeadingIcon={false}
              label={
                matchedClient ? "Клиент есть в базе" : "Клиента нет в базе"
              }
            />
          </div>

          {matchedClient ? (
            <Link
              to={`/clients/${matchedClient.id}`}
              className="text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
            >
              Открыть профиль →
            </Link>
          ) : !isReadonly ? (
            <Button
              variant="primary"
              size="sm"
              disabled={!canCreateClient}
              onClick={() => setCreateClientModalOpen(true)}
              leadingIcon={<UserPlus className="size-4" />}
            >
              Создать профиль
            </Button>
          ) : null}
        </div>

        {isReadonly ? (
          <div className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Фамилия
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {lastName.trim() || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Имя
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {firstName.trim() || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Отчество
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {middleName.trim() || "—"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Контактный телефон
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {formatPhoneMask(phone)
                    ? `+7 ${formatPhoneMask(phone)}`
                    : "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Электронная почта (Email)
                </span>
                <span
                  className={`text-[14px] font-medium ${
                    email.trim()
                      ? "text-[var(--text-primary,#1a202c)]"
                      : "text-[var(--text-muted,#718096)]"
                  }`}
                >
                  {email.trim() || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Дата рождения и возраст
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {birthDate.trim()
                    ? computedAge !== null
                      ? `${birthDate.trim()} (${computedAge} лет)`
                      : birthDate.trim()
                    : "—"}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Row 1: ФИО */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Фамилия"
                required={!matchedClient}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                locked={Boolean(matchedClient)}
                readOnly={Boolean(matchedClient)}
                placeholder="Иванов"
              />
              <Input
                label="Имя"
                required={!matchedClient}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                locked={Boolean(matchedClient)}
                readOnly={Boolean(matchedClient)}
                placeholder="Иван"
              />
              <Input
                label="Отчество"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                locked={Boolean(matchedClient)}
                readOnly={Boolean(matchedClient)}
                placeholder="Иванович"
              />
            </div>

            {/* Row 2: Телефон и Email */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Контактный телефон"
                fieldType="phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                locked={Boolean(matchedClient)}
                readOnly={Boolean(matchedClient)}
              />
              <Input
                label="Электронная почта (Email)"
                fieldType="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                locked={Boolean(matchedClient)}
                readOnly={Boolean(matchedClient)}
              />
            </div>

            {/* Row 3: Дата рождения и Возраст */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Дата рождения"
                required={!matchedClient}
                fieldType="date"
                value={birthDate}
                onChange={(e) => {
                  setBirthDate(e.target.value);
                  const iso = toIsoDate(e.target.value);
                  if (iso) setComputedAge(calculateAgeFromIso(iso));
                }}
                onBlur={handleBirthDateBlur}
                locked={Boolean(matchedClient)}
                readOnly={Boolean(matchedClient)}
              />
              <Input
                label="Возраст"
                value={computedAge !== null ? `${computedAge} лет` : "—"}
                locked
                readOnly
              />
            </div>
          </>
        )}
      </div>

      {/* Card 3: Дети клиента (135:7091 / 154:1133 / 305:6495) */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
              Дети клиента
            </h2>
            {isReadonly && (
              <span className="inline-flex items-center rounded-full bg-[var(--surface-card-subtle,#faf9f5)] px-2 py-0.5 text-[12px] font-medium text-[var(--text-secondary,#4a5568)]">
                {matchedClient?.children.length ?? 0}
              </span>
            )}
          </div>
          {!isReadonly && (
            <Tooltip
              placement="left"
              content={
                !matchedClient ? "Создайте профиль клиента" : undefined
              }
            >
              <Button
                variant="tertiary"
                size="sm"
                disabled={!matchedClient}
                onClick={() => setAddChildModalOpen(true)}
                leadingIcon={<Plus className="size-4" />}
              >
                Добавить ребёнка
              </Button>
            </Tooltip>
          )}
        </div>

        {isReadonly ? (
          !matchedClient || matchedClient.children.length === 0 ? (
            <div className="rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-3.5 py-3 text-[13px] text-[var(--text-muted,#718096)]">
              Дети не добавлены.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {matchedClient.children.map((rel) => (
                <div
                  key={rel.id}
                  className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3"
                >
                  <div>
                    <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                      {rel.child_name}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted,#718096)]">
                      {rel.relation_type_name}
                    </p>
                  </div>
                  <Link
                    to={`/clients/${rel.child_client}`}
                    className="text-[12px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
                  >
                    Профиль →
                  </Link>
                </div>
              ))}
            </div>
          )
        ) : !matchedClient ? (
          <div className="rounded-[10px] border border-dashed border-[var(--border-input,#d9d5ca)] bg-[var(--surface-card-subtle,#faf9f5)] p-4 text-[13px] text-[var(--text-muted,#718096)]">
            Добавление детей доступно после создания профиля взрослого клиента.
          </div>
        ) : matchedClient.children.length === 0 ? (
          <p className="text-[13px] text-[var(--text-muted,#718096)]">
            У клиента пока нет привязанных детей.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {matchedClient.children.map((rel) => (
              <div
                key={rel.id}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3"
              >
                <div>
                  <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                    {rel.child_name}
                  </p>
                  <p className="text-[12px] text-[var(--text-muted,#718096)]">
                    {rel.relation_type_name}
                  </p>
                </div>
                <Link
                  to={`/clients/${rel.child_client}`}
                  className="text-[12px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
                >
                  Профиль →
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Card 4: Подбор группы и распределение / Учебная группа (305:6505) */}
      {isReadonly ? (
        <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
          <h2 className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
            Учебная группа
          </h2>
          {selectedGroup ? (
            <div className="rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3.5">
              <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                {selectedGroup.name}
                {selectedGroup.language_name
                  ? ` · ${selectedGroup.language_name}`
                  : ""}
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-secondary,#4a5568)]">
                {selectedGroup.teacher_name ?? "Преподаватель не назначен"} ·{" "}
                {selectedGroup.schedule_summary || "Расписание не задано"} ·{" "}
                {selectedGroup.enrolled_count} / {selectedGroup.capacity} мест
              </p>
            </div>
          ) : activeGroupName ? (
            <div className="rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3.5">
              <StatusBadge status="open_set" label={activeGroupName} />
            </div>
          ) : (
            <div className="rounded-[8px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3.5 text-[13px] text-[var(--text-secondary,#4a5568)]">
              Группа ещё не выбрана.
            </div>
          )}
        </div>
      ) : (
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
            Подбор группы и распределение
          </h2>
          <span className="text-[12px] text-[var(--text-muted,#718096)]">
            За 1 заявку можно записать только 1 субъекта
          </span>
        </div>

        {/* Subject selection */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-4">
          <div className="space-y-0.5">
            <p className="text-[12px] text-[var(--text-muted,#718096)]">
              Для кого подбирается группа
            </p>
            {currentSubject ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                  {currentSubject.fullName}
                </span>
                <StatusBadge
                  status={currentSubject.isChild ? "open_set" : "active"}
                  showLeadingIcon={false}
                  label={currentSubject.subtitle}
                />
              </div>
            ) : (
              <p className="text-[13px] text-[var(--text-muted,#718096)]">
                Субъект не выбран — сначала создайте профиль клиента
              </p>
            )}
          </div>

          <Tooltip
            placement="left"
            content={
              isReadonly
                ? "Возьмите заявку в работу для редактирования"
                : !matchedClient
                  ? "В текущей заявке нет активных субъектов"
                  : undefined
            }
          >
            <Button
              variant="secondary"
              size="sm"
              disabled={isReadonly || !matchedClient}
              onClick={() => setSubjectModalOpen(true)}
              leadingIcon={<UserCheck className="size-4" />}
            >
              Выбрать субъект
            </Button>
          </Tooltip>
        </div>

        {/* Group selection */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-4">
          <div className="space-y-1">
            <p className="text-[12px] text-[var(--text-muted,#718096)]">
              Учебная группа
            </p>
            {selectedGroup ? (
              <div>
                <p className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                  {selectedGroup.name}
                  {selectedGroup.language_name
                    ? ` · ${selectedGroup.language_name}`
                    : ""}
                </p>
                <p className="text-[12px] text-[var(--text-secondary,#4a5568)]">
                  {selectedGroup.teacher_name ?? "Преподаватель не назначен"} ·{" "}
                  {selectedGroup.schedule_summary || "Расписание не задано"} ·{" "}
                  {selectedGroup.enrolled_count} / {selectedGroup.capacity} мест
                </p>
              </div>
            ) : activeGroupName ? (
              <StatusBadge status="open_set" label={activeGroupName} />
            ) : (
              <p className="text-[13px] text-[var(--text-muted,#718096)]">
                {!matchedClient || !currentSubject
                  ? "Сначала создайте профиль и выберите субъекта"
                  : "Учебная группа не выбрана"}
              </p>
            )}
          </div>

          <Tooltip
            placement="left"
            content={
              isReadonly
                ? "Возьмите заявку в работу для редактирования"
                : !matchedClient || !currentSubject
                  ? "Не выбран субъект"
                  : undefined
            }
          >
            <Button
              variant="tertiary"
              size="sm"
              disabled={isReadonly || !matchedClient || !currentSubject}
              onClick={() => setGroupModalOpen(true)}
              leadingIcon={<Users className="size-4" />}
            >
              {activeGroupId ? "Выбрать другую группу" : "Выбрать группу"}
            </Button>
          </Tooltip>
        </div>

        <div className="flex items-center justify-end">
          <Tooltip
            placement="left"
            content={
              isReadonly
                ? "Возьмите заявку в работу для редактирования"
                : !currentSubject || !activeGroupId
                  ? "Не все обязательные поля заполнены"
                  : undefined
            }
          >
            <Button
              variant="primary"
              size="md"
              disabled={isReadonly || !currentSubject || !activeGroupId}
              onClick={() => setEnrollModalOpen(true)}
            >
              Зачислить в группу
            </Button>
          </Tooltip>
        </div>
      </div>
      )}

      {/* Card 5: Обработка статуса и история изменений */}
      <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <h2 className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
          {isReadonly
            ? `История изменений (${app.audits.length})`
            : `Обработка статуса и история изменений (${app.audits.length})`}
        </h2>

        {!isReadonly && (
          <>
            <div className="flex flex-col gap-[16px] sm:flex-row sm:items-end">
              <div className="flex shrink-0 flex-col gap-[8px] pb-[6px]">
                <span className="text-[12px] font-medium leading-[16px] text-[var(--text-secondary,#4a5568)]">
                  Текущий статус
                </span>
                <div className="flex items-center gap-[10px]">
                  <StatusBadge
                    status={STATUS_TO_BADGE[app.current_status] ?? "new"}
                    label={STATUS_LABELS[app.current_status] ?? app.current_status}
                  />
                  <span
                    className="text-[14px] font-medium leading-[20px] text-[var(--text-muted,#718096)]"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <Input
                  label="Новый статус (или оставить текущим)"
                  fieldType="select"
                  disabled={isFinalStatus}
                  value={newStatus}
                  onChange={(e) =>
                    setNewStatus(e.target.value as ApplicationStatus)
                  }
                  options={[
                    { value: "new", label: "Новый" },
                    { value: "in_review", label: "В работе" },
                    { value: "on_hold", label: "Ожидание" },
                    { value: "approved", label: "Одобрен" },
                    { value: "rejected", label: "Отказ" },
                    { value: "canceled", label: "Отменён" },
                  ]}
                />
              </div>
            </div>

            <Textarea
              label={
                isRejecting
                  ? "Комментарий к отказу (обязательно)"
                  : "Комментарий к изменению статуса или заметка"
              }
              required={isRejecting}
              rows={2}
              value={statusComment}
              onChange={(e) => setStatusComment(e.target.value)}
              placeholder={
                isRejecting
                  ? "Укажите причину отказа в комментарии..."
                  : "Заметка сохранится в истории вместе с выбранным статусом..."
              }
            />

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="md"
                disabled={isSaveDisabled}
                onClick={() => setSaveStatusModalOpen(true)}
              >
                Сохранить статус и заметку
              </Button>
            </div>
          </>
        )}

        {app.audits.length > 0 && (
          <div
            className={
              isReadonly
                ? "space-y-3"
                : "mt-4 space-y-3 border-t border-[var(--border-subtle,#ebe8df)] pt-4"
            }
          >
            {app.audits.map((audit) => {
              const prevStatus = audit.previous_status as ApplicationStatus;
              const nextStatus = audit.new_status as ApplicationStatus;
              const hasPrev = Boolean(audit.previous_status);

              return (
                <div
                  key={audit.id}
                  className="flex flex-col gap-2.5 rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[var(--text-primary,#1a202c)]">
                      {audit.changed_employee_name ||
                        (audit.changed_employee
                          ? `Сотрудник #${audit.changed_employee}`
                          : "Система")}
                    </span>
                    <span className="text-[12px] text-[var(--text-muted,#718096)]">
                      {new Date(audit.changed_at).toLocaleString("ru-RU")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasPrev && (
                      <>
                        <StatusBadge
                          status={STATUS_TO_BADGE[prevStatus] ?? "draft"}
                          label={STATUS_LABELS[prevStatus] ?? audit.previous_status}
                        />
                        <span
                          className="text-[13px] font-medium text-[var(--text-muted,#718096)]"
                          aria-hidden="true"
                        >
                          →
                        </span>
                      </>
                    )}
                    <StatusBadge
                      status={STATUS_TO_BADGE[nextStatus] ?? "draft"}
                      label={STATUS_LABELS[nextStatus] ?? audit.new_status}
                    />
                  </div>

                  <p className="text-[13px] leading-[19px] text-[var(--text-secondary,#4a5568)]">
                    {formatAuditDescription(audit.description)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modals */}
      <CreateClientConfirmModal
        open={createClientModalOpen}
        onOpenChange={setCreateClientModalOpen}
        fullName={clientFullName}
        phone={phone || "—"}
        email={email}
        loading={createClientMutation.isPending}
        onConfirm={() => createClientMutation.mutate()}
      />

      <AddChildModal
        open={addChildModalOpen}
        onOpenChange={setAddChildModalOpen}
        parentFullName={clientFullName}
        loading={addChildMutation.isPending}
        onSubmit={(payload) => addChildMutation.mutate(payload)}
      />

      <SubjectSelectModal
        open={subjectModalOpen}
        onOpenChange={setSubjectModalOpen}
        subjects={subjectOptions}
        selectedSubjectId={currentSubject?.id ?? null}
        onSelect={(subj) => setSelectedSubjectId(subj.id)}
      />

      <GroupSelectModal
        open={groupModalOpen}
        onOpenChange={setGroupModalOpen}
        selectedGroupId={activeGroupId}
        ageCategory={subjectAgeCategory}
        onSelect={(group) => bindGroupMutation.mutate(group)}
      />

      <ConfirmEnrollModal
        open={enrollModalOpen}
        onOpenChange={setEnrollModalOpen}
        subject={currentSubject}
        applicantName={clientFullName}
        group={selectedGroup}
        loading={enrollMutation.isPending}
        onConfirm={() => enrollMutation.mutate()}
      />

      <SwitchApplicationConfirmModal
        open={switchTargetId !== null}
        onOpenChange={(open) => {
          if (!open) setSwitchTargetId(null);
        }}
        targetApplicationId={switchTargetId}
        hasUnsavedChanges={Boolean(
          !isReadonly &&
            (statusComment.trim() !== "" ||
              newStatus !== app.current_status ||
              (!matchedClient &&
                app.guest_applicant &&
                (lastName !== (app.guest_applicant.last_name ?? "") ||
                  firstName !== (app.guest_applicant.first_name ?? "") ||
                  middleName !== (app.guest_applicant.middle_name ?? "") ||
                  phone !== (app.guest_applicant.phone ?? "") ||
                  email !== (app.guest_applicant.email ?? "") ||
                  birthDate !== (app.guest_applicant.birth_date ?? "")))),
        )}
        onConfirm={() => {
          if (switchTargetId) {
            const target = switchTargetId;
            setSwitchTargetId(null);
            navigate(`/applications/${target}`);
          }
        }}
      />

      <DuplicateApplicationModal
        open={duplicateModalOpen}
        onOpenChange={setDuplicateModalOpen}
        loading={duplicateMutation.isPending}
        onConfirm={() => duplicateMutation.mutate()}
      />

      <SaveStatusConfirmModal
        open={saveStatusModalOpen}
        onOpenChange={setSaveStatusModalOpen}
        previousStatusLabel={
          STATUS_LABELS[app.current_status] ?? app.current_status
        }
        previousBadgeStatus={STATUS_TO_BADGE[app.current_status] ?? "new"}
        newStatusLabel={STATUS_LABELS[newStatus] ?? newStatus}
        newBadgeStatus={STATUS_TO_BADGE[newStatus] ?? "new"}
        isStatusChanged={newStatus !== app.current_status}
        isOnHold={newStatus === "on_hold"}
        note={statusComment.trim()}
        loading={saveStatusOrNoteMutation.isPending}
        onConfirm={(releaseLock) => saveStatusOrNoteMutation.mutate(releaseLock)}
      />
    </div>
  );
}
