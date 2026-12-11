import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Copy,
  Edit3,
  Filter,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  Send,
  UserX,
  X,
} from "lucide-react";
import {
  AccountStatusBadge,
  AnchoredDropdown,
  Button,
  createStaffMember,
  deactivateStaffMember,
  extractApiError,
  FilterChip,
  formatIsoDateRu,
  formatIsoDateTimeRu,
  formatPhoneDisplay,
  getStaffList,
  resendStaffInvite,
  resetStaffSessions,
  restoreStaffMember,
  RoleBadge,
  RowActionsMenu,
  RowActionsTrigger,
  updateStaffMember,
  useAuth,
  useDebouncedValue,
  USER_ROLE_LABELS,
  useToast,
  type CreateStaffPayload,
  type CreateStaffResponse,
  type EmployeeRole,
  type StaffAccountStatus,
  type StaffMember,
  type UpdateStaffPayload,
} from "@lang-school/shared";

import { StaffCreateModal, StaffEditModal } from "../../components/StaffModals";

type StatusTab = "all" | StaffAccountStatus;

const PAGE_SIZE = 20;

function getInitials(member: StaffMember): string {
  const l = member.last_name.trim().charAt(0);
  const f = member.first_name.trim().charAt(0);
  return `${l}${f}`.toUpperCase() || "С";
}

/**
 * Страница управления внутренними сотрудниками CRM: список, фильтрация,
 * регистрация новых пользователей с приглашениями и управление ролями.
 */
export function StaffManagementPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user: currentUser } = useAuth();

  const [statusTab, setStatusTab] = React.useState<StatusTab>("all");
  const [searchInput, setSearchInput] = React.useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 300);
  const [roleFilter, setRoleFilter] = React.useState<EmployeeRole | "">("");
  const [pendingRoleFilter, setPendingRoleFilter] = React.useState<EmployeeRole | "">("");
  const [page, setPage] = React.useState(1);

  const [filterPopoverAnchor, setFilterPopoverAnchor] =
    React.useState<HTMLElement | null>(null);

  const [actionsMenu, setActionsMenu] = React.useState<{
    member: StaffMember;
    anchorEl: HTMLElement;
  } | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [createdResult, setCreatedResult] =
    React.useState<CreateStaffResponse | null>(null);
  const [editingMember, setEditingMember] = React.useState<StaffMember | null>(
    null,
  );
  // Кэш свежевыпущенных ссылок приглашения в рамках текущей сессии руководителя.
  const [cachedInvites, setCachedInvites] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    setPage(1);
  }, [statusTab, debouncedSearch, roleFilter]);

  const staffQuery = useQuery({
    queryKey: ["staff", statusTab, debouncedSearch, roleFilter, page],
    queryFn: () =>
      getStaffList({
        status: statusTab,
        search: debouncedSearch || undefined,
        role: roleFilter || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
  });

  const invalidateStaff = () => {
    void queryClient.invalidateQueries({ queryKey: ["staff"] });
    void queryClient.invalidateQueries({ queryKey: ["teachers"] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateStaffPayload) => createStaffMember(payload),
    onSuccess: (res) => {
      setCreatedResult(res);
      setCachedInvites((prev) => ({
        ...prev,
        [res.employee.id]: `${window.location.origin}${res.invite_path}`,
      }));
      invalidateStaff();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось создать сотрудника"));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateStaffPayload }) =>
      updateStaffMember(id, payload),
    onSuccess: () => {
      toast.success("Данные сотрудника обновлены");
      setEditingMember(null);
      invalidateStaff();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось обновить сотрудника"));
    },
  });

  const resendMutation = useMutation({
    mutationFn: (id: number) => resendStaffInvite(id),
    onSuccess: async (res, id) => {
      const fullUrl = `${window.location.origin}${res.invite_path}`;
      setCachedInvites((prev) => ({ ...prev, [id]: fullUrl }));
      try {
        await navigator.clipboard.writeText(fullUrl);
        toast.success("Новая ссылка-приглашение скопирована в буфер обмена");
      } catch {
        toast.success("Ссылка-приглашение перевыпущена");
      }
      invalidateStaff();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось перевыпустить приглашение"));
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: number) => deactivateStaffMember(id),
    onSuccess: () => {
      toast.success("Доступ сотрудника деактивирован");
      setEditingMember(null);
      invalidateStaff();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось деактивировать сотрудника"));
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: number) => restoreStaffMember(id),
    onSuccess: () => {
      toast.success("Доступ сотрудника восстановлен");
      setEditingMember(null);
      invalidateStaff();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось восстановить доступ"));
    },
  });

  const resetSessionsMutation = useMutation({
    mutationFn: (id: number) => resetStaffSessions(id),
    onSuccess: () => {
      toast.success("Активные сессии сотрудника завершены");
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось завершить сессии"));
    },
  });

  const handleCopyExistingOrReissue = async (member: StaffMember) => {
    const existing = cachedInvites[member.id];
    if (existing) {
      try {
        await navigator.clipboard.writeText(existing);
        toast.success("Ссылка-приглашение скопирована");
        return;
      } catch {
        // Если буфер недоступен, перевыпустим через мутацию ниже.
      }
    }
    resendMutation.mutate(member.id);
  };

  const results = staffQuery.data?.results ?? [];
  const totalCount = staffQuery.data?.count ?? 0;
  const counts = staffQuery.data?.counts ?? {
    all: 0,
    active: 0,
    pending: 0,
    deactivated: 0,
  };
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const startRow = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endRow = Math.min(page * PAGE_SIZE, totalCount);

  const hasActiveFilters =
    statusTab !== "all" || Boolean(debouncedSearch) || Boolean(roleFilter);

  const resetFilters = () => {
    setStatusTab("all");
    setSearchInput("");
    setRoleFilter("");
    setPendingRoleFilter("");
  };

  return (
    <section className="flex flex-col gap-[20px]">
      {/* Шапка страницы */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[24px] font-bold leading-tight text-[#1c242e]">
          Сотрудники CRM
        </h1>
        <Button
          type="button"
          variant="primary"
          size="md"
          leadingIcon={<Plus className="size-4" />}
          onClick={() => {
            setCreatedResult(null);
            setCreateOpen(true);
          }}
        >
          Добавить сотрудника
        </Button>
      </div>

      {/* Карточка таблицы */}
      <div className="overflow-hidden rounded-[12px] border border-[#e8e3db] bg-white">
        {/* Панель фильтров */}
        <div className="flex flex-col gap-[12px] p-[16px]">
          <div className="flex flex-wrap items-center justify-between gap-[12px]">
            {/* Табы статусов */}
            <div className="flex flex-wrap items-center gap-[6px]">
              {(
                [
                  { id: "all", label: `Все (${counts.all})` },
                  { id: "active", label: `Активен (${counts.active})` },
                  { id: "pending", label: `Ожидает активации (${counts.pending})` },
                  {
                    id: "deactivated",
                    label: `Деактивирован (${counts.deactivated})`,
                  },
                ] as const
              ).map((tab) => {
                const isActive = statusTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusTab(tab.id)}
                    className={`h-[32px] rounded-[8px] px-[12px] text-[13px] font-medium transition-colors ${
                      isActive
                        ? "bg-[#2d5a4c] text-[#f7fafc]"
                        : "border border-[#d9d5ca] bg-white text-[#1a202c] hover:bg-[#faf9f5]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Поиск и кнопка Фильтры */}
            <div className="flex flex-wrap items-center gap-[10px]">
              <div className="flex h-[40px] w-[260px] items-center gap-[8px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] focus-within:border-[#2d5a4c]">
                <Search className="size-4 shrink-0 text-[#718096]" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Поиск по ФИО, email, телефону..."
                  className="w-full bg-transparent text-[14px] text-[#1a202c] outline-none placeholder:text-[#718096]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="text-[#718096] hover:text-[#1a202c]"
                    aria-label="Очистить поиск"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <Button
                type="button"
                variant="secondary"
                size="md"
                leadingIcon={<Filter className="size-4" />}
                onClick={(e) => {
                  setPendingRoleFilter(roleFilter);
                  setFilterPopoverAnchor((prev) =>
                    prev ? null : e.currentTarget,
                  );
                }}
              >
                Фильтры
              </Button>
            </div>
          </div>

          {roleFilter && (
            <div className="flex flex-wrap items-center gap-[8px]">
              <FilterChip
                label="Роль"
                value={USER_ROLE_LABELS[roleFilter]}
                onRemove={() => setRoleFilter("")}
              />
            </div>
          )}
        </div>

        {/* Таблица или пустое состояние */}
        {staffQuery.isLoading ? (
          <div className="border-t border-[#ebe8de] px-6 py-12 text-center text-[14px] text-[#737a87]">
            Загрузка списка сотрудников...
          </div>
        ) : results.length === 0 ? (
          <div className="flex flex-col items-center justify-center border-t border-[#ebe8de] px-6 py-[56px] text-center">
            <div className="flex size-[48px] items-center justify-center rounded-full bg-[#f6f4ef]">
              <Search className="size-[22px] text-[#737a87]" />
            </div>
            <h2 className="mt-[12px] text-[16px] font-semibold text-[#1c242e]">
              Сотрудники не найдены
            </h2>
            <p className="mt-[6px] max-w-[480px] text-[13px] text-[#737a87]">
              По заданным параметрам поиска и фильтрации нет ни одного сотрудника.
            </p>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="mt-[16px]"
                onClick={resetFilters}
              >
                Сбросить фильтры
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-y border-[#ebe8de] bg-[#faf9f5] text-[12px] font-medium text-[#737a87]">
                  <th className="px-[16px] py-[10px]">ФИО и email</th>
                  <th className="px-[12px] py-[10px]">Роль</th>
                  <th className="px-[12px] py-[10px]">Телефон</th>
                  <th className="px-[12px] py-[10px]">Статус</th>
                  <th className="px-[12px] py-[10px]">Дата найма</th>
                  <th className="px-[12px] py-[10px]">Последний вход</th>
                  <th className="w-[56px] px-[16px] py-[10px]" />
                </tr>
              </thead>
              <tbody>
                {results.map((member) => (
                  <tr
                    key={member.id}
                    className="border-b border-[#ebe8de] bg-white transition-colors hover:bg-[#faf9f5]"
                  >
                    <td className="px-[16px] py-[12px]">
                      <div className="flex items-center gap-[10px]">
                        <div className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-[#e8edeb] text-[12px] font-semibold text-[#295745]">
                          {getInitials(member)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-[#1c242e]">
                            {member.full_name}
                          </p>
                          <p className="truncate text-[12px] text-[#737a87]">
                            {member.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-[12px] py-[12px]">
                      <RoleBadge role={member.role} />
                    </td>
                    <td className="px-[12px] py-[12px] text-[13px] text-[#333d4a] whitespace-nowrap">
                      {formatPhoneDisplay(member.phone)}
                    </td>
                    <td className="px-[12px] py-[12px]">
                      <AccountStatusBadge status={member.account_status} />
                    </td>
                    <td className="px-[12px] py-[12px] text-[13px] text-[#333d4a] whitespace-nowrap">
                      {member.hire_date ? formatIsoDateRu(member.hire_date) : "—"}
                    </td>
                    <td className="px-[12px] py-[12px] text-[13px] text-[#737a87] whitespace-nowrap">
                      {member.last_login
                        ? formatIsoDateTimeRu(member.last_login)
                        : "—"}
                    </td>
                    <td className="px-[16px] py-[12px] text-right">
                      <RowActionsTrigger
                        open={actionsMenu?.member.id === member.id}
                        onClick={(e) => {
                          const el = e.currentTarget;
                          setActionsMenu((prev) =>
                            prev?.member.id === member.id
                              ? null
                              : { member, anchorEl: el },
                          );
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Футер пагинации */}
        {totalCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-[16px] py-[14px]">
            <p className="text-[13px] text-[#737a87]">
              Показано {startRow}–{endRow} из {totalCount} сотрудников
            </p>
            <div className="flex items-center gap-[6px]">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Предыдущая
              </Button>
              <span className="inline-flex h-[32px] min-w-[32px] items-center justify-center rounded-[8px] bg-[#2d5a4c] px-2 text-[13px] font-medium text-white">
                {page}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Следующая
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Поповер фильтров (659:2231) */}
      <AnchoredDropdown
        open={Boolean(filterPopoverAnchor)}
        anchorEl={filterPopoverAnchor}
        onClose={() => setFilterPopoverAnchor(null)}
        align="right"
      >
        <div className="w-[290px] rounded-[12px] border border-[#e8e3db] bg-white p-[18px] shadow-[0px_10px_28px_0px_#141a1f1a]">
          <div className="flex items-center justify-between">
            <h3 className="text-[15px] font-semibold text-[#1c242e]">
              Фильтры сотрудников
            </h3>
            <button
              type="button"
              onClick={() => setFilterPopoverAnchor(null)}
              className="text-[#737a87] hover:text-[#1c242e]"
              aria-label="Закрыть фильтры"
            >
              <X className="size-4" />
            </button>
          </div>
          <div className="mt-[14px] flex flex-col gap-[6px]">
            <label className="text-[13px] font-medium text-[#4a5568]">
              Роль сотрудника
            </label>
            <select
              value={pendingRoleFilter}
              onChange={(e) =>
                setPendingRoleFilter(e.target.value as EmployeeRole | "")
              }
              className="h-[40px] rounded-[8px] border border-[#d9d5ca] bg-white px-[12px] text-[14px] text-[#1a202c] outline-none"
            >
              <option value="">Все роли</option>
              <option value="admin">{USER_ROLE_LABELS.admin}</option>
              <option value="manager">{USER_ROLE_LABELS.manager}</option>
              <option value="methodist">{USER_ROLE_LABELS.methodist}</option>
              <option value="teacher">{USER_ROLE_LABELS.teacher}</option>
            </select>
          </div>
          <div className="mt-[16px] flex items-center justify-end gap-[8px]">
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                setPendingRoleFilter("");
                setRoleFilter("");
                setFilterPopoverAnchor(null);
              }}
            >
              Сбросить
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => {
                setRoleFilter(pendingRoleFilter);
                setFilterPopoverAnchor(null);
              }}
            >
              Применить
            </Button>
          </div>
        </div>
      </AnchoredDropdown>

      {/* Выпадающее меню действий строки */}
      <AnchoredDropdown
        open={Boolean(actionsMenu)}
        anchorEl={actionsMenu?.anchorEl ?? null}
        onClose={() => setActionsMenu(null)}
        align="right"
      >
        {actionsMenu && (
          <RowActionsMenu
            title="Действия с сотрудником"
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "edit",
                label: "Редактировать данные / роль",
                icon: <Edit3 className="size-4" />,
                onClick: () => {
                  const m = actionsMenu.member;
                  setActionsMenu(null);
                  setEditingMember(m);
                },
              },
              ...(actionsMenu.member.account_status === "pending"
                ? [
                    {
                      id: "copy-invite",
                      label: "Скопировать ссылку-приглашение",
                      icon: <Copy className="size-4" />,
                      onClick: () => {
                        const m = actionsMenu.member;
                        setActionsMenu(null);
                        void handleCopyExistingOrReissue(m);
                      },
                    },
                    {
                      id: "resend-invite",
                      label: "Отправить приглашение повторно",
                      icon: <Send className="size-4" />,
                      onClick: () => {
                        const m = actionsMenu.member;
                        setActionsMenu(null);
                        resendMutation.mutate(m.id);
                      },
                    },
                  ]
                : []),
              ...(actionsMenu.member.account_status !== "deactivated"
                ? [
                    {
                      id: "reset-sessions",
                      label: "Сбросить активные сессии",
                      icon: <LogOut className="size-4" />,
                      onClick: () => {
                        const m = actionsMenu.member;
                        setActionsMenu(null);
                        resetSessionsMutation.mutate(m.id);
                      },
                    },
                    ...(actionsMenu.member.user_id !== currentUser?.id
                      ? [
                          {
                            id: "deactivate",
                            label: "Деактивировать доступ",
                            icon: <UserX className="size-4" />,
                            variant: "danger" as const,
                            onClick: () => {
                              const m = actionsMenu.member;
                              setActionsMenu(null);
                              deactivateMutation.mutate(m.id);
                            },
                          },
                        ]
                      : []),
                  ]
                : [
                    {
                      id: "restore",
                      label: "Восстановить доступ",
                      icon: <RotateCcw className="size-4" />,
                      onClick: () => {
                        const m = actionsMenu.member;
                        setActionsMenu(null);
                        restoreMutation.mutate(m.id);
                      },
                    },
                  ]),
            ]}
          />
        )}
      </AnchoredDropdown>

      {/* Модалки создания и редактирования */}
      <StaffCreateModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        loading={createMutation.isPending}
        createdResult={createdResult}
        onSubmit={(payload) => createMutation.mutate(payload)}
        onFinish={() => {
          setCreateOpen(false);
          setCreatedResult(null);
        }}
      />

      <StaffEditModal
        open={Boolean(editingMember)}
        onOpenChange={(open) => {
          if (!open) setEditingMember(null);
        }}
        member={editingMember}
        isSelf={Boolean(editingMember && editingMember.user_id === currentUser?.id)}
        loading={updateMutation.isPending}
        statusLoading={
          deactivateMutation.isPending || restoreMutation.isPending
        }
        onSubmit={(payload) => {
          if (!editingMember) return;
          updateMutation.mutate({ id: editingMember.id, payload });
        }}
        onDeactivate={(member) => deactivateMutation.mutate(member.id)}
        onRestore={(member) => restoreMutation.mutate(member.id)}
      />
    </section>
  );
}
