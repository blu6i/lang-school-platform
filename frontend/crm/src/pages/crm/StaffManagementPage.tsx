import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Copy,
  Edit3,
  LogOut,
  Plus,
  RotateCcw,
  Send,
  UserX,
} from "lucide-react";
import {
  AccountStatusBadge,
  AnchoredDropdown,
  Button,
  createStaffMember,
  DataTable,
  type DataTableColumn,
  deactivateStaffMember,
  extractApiError,
  FilterChip,
  formatIsoDateTimeRu,
  formatPhoneDisplay,
  getStaffList,
  MultiSelectFilterField,
  PersonShortName,
  resendStaffInvite,
  resetStaffSessions,
  restoreStaffMember,
  RoleBadge,
  RowActionsMenu,
  RowActionsTrigger,
  TableFilterMenu,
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
  const [roleFilters, setRoleFilters] = React.useState<EmployeeRole[]>([]);
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [page, setPage] = React.useState(1);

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
  }, [statusTab, debouncedSearch, roleFilters]);

  const roleParam = roleFilters.length > 0 ? roleFilters.join(",") : undefined;

  const staffQuery = useQuery({
    queryKey: ["staff", statusTab, debouncedSearch, roleParam, page],
    queryFn: () =>
      getStaffList({
        status: statusTab,
        search: debouncedSearch || undefined,
        role: roleParam,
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

  const columns: DataTableColumn<StaffMember>[] = [
    {
      key: "full_name",
      header: "ФИО",
      widthMode: "fill",
      render: (member) => (
        <span className="text-[14px] text-[#1e4d3b]">
          <PersonShortName user={member} />
        </span>
      ),
    },
    {
      key: "role",
      header: "Роль",
      widthMode: "fixed",
      width: "160px",
      render: (member) => <RoleBadge role={member.role} />,
    },
    {
      key: "contacts",
      header: "Контакты",
      widthMode: "fixed",
      width: "220px",
      render: (member) => (
        <div className="flex flex-col gap-[3px]">
          {member.phone && (
            <p className="text-[14px] text-[#242b36] whitespace-nowrap">
              {formatPhoneDisplay(member.phone)}
            </p>
          )}
          <p className="truncate text-[12px] text-[#737a87]">{member.email}</p>
        </div>
      ),
    },
    {
      key: "account_status",
      header: "Статус",
      widthMode: "fixed",
      width: "175px",
      render: (member) => <AccountStatusBadge status={member.account_status} />,
    },
    {
      key: "last_login",
      header: "Последний вход",
      widthMode: "fixed",
      width: "150px",
      render: (member) => (
        <span className="text-[14px] text-[#5c6673] whitespace-nowrap">
          {member.last_login ? formatIsoDateTimeRu(member.last_login) : "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      widthMode: "hug",
      align: "right",
      render: (member) => (
        <RowActionsTrigger
          onClick={(e) => {
            const el = e.currentTarget;
            setActionsMenu((prev) =>
              prev?.member.id === member.id
                ? null
                : { member, anchorEl: el },
            );
          }}
        />
      ),
    },
  ];

  const filterChips = (
    <>
      {roleFilters.map((r) => (
        <FilterChip
          key={r}
          label="Роль"
          value={USER_ROLE_LABELS[r]}
          onRemove={() =>
            setRoleFilters((prev) => prev.filter((item) => item !== r))
          }
        />
      ))}
    </>
  );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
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
          Создать сотрудника
        </Button>
      </div>

      <DataTable<StaffMember>
        data={results}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все", count: counts.all },
          { id: "active", label: "Активен", count: counts.active },
          { id: "pending", label: "Ожидает активации", count: counts.pending },
          {
            id: "deactivated",
            label: "Деактивирован",
            count: counts.deactivated,
          },
        ]}
        activeTabId={statusTab}
        onTabChange={(id) => setStatusTab(id as StatusTab)}
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Поиск по ФИО, контактам..."
        onFilterClick={() => setFilterOpen((prev) => !prev)}
        filterOpen={filterOpen}
        onFilterClose={() => setFilterOpen(false)}
        filterMenu={
          <TableFilterMenu
            onClose={() => setFilterOpen(false)}
            onReset={() => setRoleFilters([])}
            onApply={() => setFilterOpen(false)}
          >
            <MultiSelectFilterField
              label="Роль"
              placeholder="Все роли"
              selectAllLabel="Выбрать все роли"
              selectedValues={roleFilters}
              onChange={(vals) => setRoleFilters(vals as EmployeeRole[])}
              options={[
                { value: "admin", label: USER_ROLE_LABELS.admin },
                { value: "manager", label: USER_ROLE_LABELS.manager },
                { value: "methodist", label: USER_ROLE_LABELS.methodist },
                { value: "teacher", label: USER_ROLE_LABELS.teacher },
              ]}
            />
          </TableFilterMenu>
        }
        filterChips={roleFilters.length > 0 ? filterChips : undefined}
        page={page}
        totalPages={totalPages}
        totalItems={totalCount}
        onPageChange={setPage}
        emptyText={
          staffQuery.isLoading
            ? "Загрузка списка сотрудников..."
            : "Сотрудники не найдены."
        }
      />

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
                disabled: actionsMenu.member.account_status === "deactivated",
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
