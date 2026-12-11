import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Trash2,
  Wrench,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  addClassroomEquipmentLink,
  AnchoredDropdown,
  Button,
  type Classroom,
  createClassroom,
  createClassroomUnavailability,
  DataTable,
  type DataTableColumn,
  deleteClassroom,
  extractApiError,
  FilterChip,
  getClassrooms,
  MultiSelectFilterField,
  removeClassroomEquipmentLink,
  RowActionsMenu,
  RowActionsTrigger,
  StatusBadge,
  TableFilterMenu,
  updateClassroom,
  useAuth,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  ClassroomBlockedActionModal,
  ClassroomFormModal,
  type ClassroomFormValues,
  ClassroomInventoryModal,
  ClassroomRepairConfirmModal,
} from "../../components/ClassroomModals";

type ClassroomStatusTab = "all" | "free" | "repair" | "archived";

/** Страница списка аудиторий с фильтрами, статусами и управлением инвентарём. */
export function ClassroomsListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasRole } = useAuth();
  const isAdmin = hasRole(["admin"]);
  const { classroomEquipment } = useDictionaries();

  const [statusTab, setStatusTab] = React.useState<ClassroomStatusTab>("all");
  const [search, setSearch] = React.useState("");
  const [filterOpen, setFilterOpen] = React.useState(false);
  const [floorFilters, setFloorFilters] = React.useState<string[]>([]);
  const [capacityFilters, setCapacityFilters] = React.useState<string[]>([]);
  const [equipmentFilters, setEquipmentFilters] = React.useState<string[]>([]);

  const [inventoryClassroom, setInventoryClassroom] =
    React.useState<Classroom | null>(null);
  const [formModal, setFormModal] = React.useState<{
    mode: "create" | "edit";
    classroom?: Classroom;
  } | null>(null);
  const [blockedModal, setBlockedModal] = React.useState<{
    classroom: Classroom;
    actionLabel: string;
  } | null>(null);
  const [repairModalClassroom, setRepairModalClassroom] =
    React.useState<Classroom | null>(null);
  const [actionsMenu, setActionsMenu] = React.useState<{
    classroom: Classroom;
    anchorEl: HTMLElement;
  } | null>(null);

  const classroomsQuery = useQuery({
    queryKey: ["dictionaries", "classrooms-management"],
    queryFn: () => getClassrooms({ is_active: "all" }),
  });

  const invalidateClassrooms = () => {
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classrooms-management"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classrooms"],
    });
  };

  const saveMutation = useMutation({
    mutationFn: async ({
      mode,
      classroom,
      values,
    }: {
      mode: "create" | "edit";
      classroom?: Classroom;
      values: ClassroomFormValues;
    }) => {
      const saved =
        mode === "create"
          ? await createClassroom({
              name: values.name,
              floor: values.floor,
              area_sqm: values.area_sqm ?? "",
              capacity: values.capacity,
            })
          : await updateClassroom(classroom!.id, {
              name: values.name,
              floor: values.floor,
              area_sqm: values.area_sqm ?? undefined,
              capacity: values.capacity,
            });

      const currentLinks = classroom?.equipment_items ?? [];
      const currentTypeIds = new Set(
        currentLinks.map((item) => item.equipment_type),
      );
      const nextTypeIds = new Set(values.equipment_type_ids);

      const toAdd = values.equipment_type_ids.filter(
        (id) => !currentTypeIds.has(id),
      );
      const toRemove = currentLinks.filter(
        (item) => !nextTypeIds.has(item.equipment_type),
      );

      await Promise.all([
        ...toAdd.map((eqId) => addClassroomEquipmentLink(saved.id, eqId)),
        ...toRemove.map((link) =>
          removeClassroomEquipmentLink(saved.id, link.id),
        ),
      ]);
      return saved;
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.mode === "create" ? "Кабинет создан." : "Кабинет обновлён.",
      );
      setFormModal(null);
      invalidateClassrooms();
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось сохранить кабинет."),
      );
    },
  });

  const repairMutation = useMutation({
    mutationFn: ({
      classroomId,
      payload,
    }: {
      classroomId: number;
      payload: {
        unavailable_from: string;
        unavailable_to: string;
        description: string;
      };
    }) => createClassroomUnavailability(classroomId, payload),
    onSuccess: () => {
      toast.success("Кабинет выведен на ремонт.");
      setRepairModalClassroom(null);
      invalidateClassrooms();
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось вывести кабинет на ремонт."),
      );
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      updateClassroom(id, { is_active: isActive }),
    onSuccess: (updated, vars) => {
      toast.success(
        vars.isActive
          ? "Кабинет восстановлен из архива."
          : "Кабинет перенесён в архив.",
      );
      setActionsMenu(null);
      queryClient.setQueryData<Classroom[]>(
        ["dictionaries", "classrooms-management"],
        (prev) =>
          prev
            ? prev.map((item) =>
                item.id === updated.id
                  ? { ...item, is_active: updated.is_active }
                  : item,
              )
            : prev,
      );
      invalidateClassrooms();
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось изменить статус кабинета."),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteClassroom(id),
    onSuccess: (_data, deletedId) => {
      toast.success("Кабинет удалён.");
      setActionsMenu(null);
      queryClient.setQueryData<Classroom[]>(
        ["dictionaries", "classrooms-management"],
        (prev) =>
          prev ? prev.filter((item) => item.id !== deletedId) : prev,
      );
      invalidateClassrooms();
    },
    onError: (err, deletedId) => {
      const statusCode = (err as { response?: { status?: number } })?.response
        ?.status;
      if (statusCode === 404) {
        queryClient.setQueryData<Classroom[]>(
          ["dictionaries", "classrooms-management"],
          (prev) =>
            prev ? prev.filter((item) => item.id !== deletedId) : prev,
        );
        invalidateClassrooms();
      }
      toast.error(
          extractApiError(
          err,
          "Не удалось удалить кабинет (возможно, он используется в группах).",
        ),
      );
    },
  });

  const allItems = classroomsQuery.data ?? [];
  const counts = React.useMemo(() => {
    const free = allItems.filter((c) => c.is_active && !c.is_under_repair).length;
    const repair = allItems.filter((c) => c.is_active && c.is_under_repair).length;
    const archived = allItems.filter((c) => !c.is_active).length;
    return { all: allItems.length, free, repair, archived };
  }, [allItems]);

  const floorOptions = React.useMemo(() => {
    const distinct = new Set<number>();
    for (const c of allItems) {
      if (c.floor !== null && c.floor !== undefined) {
        distinct.add(c.floor);
      }
    }
    return Array.from(distinct).sort((a, b) => a - b);
  }, [allItems]);

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    const minCapNum =
      capacityFilters.length > 0
        ? Math.min(...capacityFilters.map(Number).filter(Number.isFinite))
        : 0;
    const eqIds = equipmentFilters.map(Number).filter(Number.isFinite);

    return allItems.filter((c) => {
      if (statusTab === "free" && (!c.is_active || c.is_under_repair)) {
        return false;
      }
      if (statusTab === "repair" && (!c.is_active || !c.is_under_repair)) {
        return false;
      }
      if (statusTab === "archived" && c.is_active) {
        return false;
      }
      if (q && !c.name.toLowerCase().includes(q)) {
        return false;
      }
      if (
        floorFilters.length > 0 &&
        !floorFilters.includes(String(c.floor ?? ""))
      ) {
        return false;
      }
      if (minCapNum > 0 && (c.capacity ?? 0) < minCapNum) {
        return false;
      }
      if (
        eqIds.length > 0 &&
        !eqIds.every((eqId) =>
          (c.equipment_items ?? []).some((e) => e.equipment_type === eqId),
        )
      ) {
        return false;
      }
      return true;
    });
  }, [
    allItems,
    statusTab,
    search,
    floorFilters,
    capacityFilters,
    equipmentFilters,
  ]);

  const equipmentList = classroomEquipment.data ?? [];

  const filterChips =
    floorFilters.length > 0 ||
    capacityFilters.length > 0 ||
    equipmentFilters.length > 0 ? (
      <>
        {floorFilters.map((f) => (
          <FilterChip
            key={`floor-${f}`}
            label="Этаж"
            value={`${f} этаж`}
            onRemove={() =>
              setFloorFilters((prev) => prev.filter((item) => item !== f))
            }
          />
        ))}
        {capacityFilters.map((c) => (
          <FilterChip
            key={`cap-${c}`}
            label="Вместимость"
            value={`от ${c} мест`}
            onRemove={() =>
              setCapacityFilters((prev) => prev.filter((item) => item !== c))
            }
          />
        ))}
        {equipmentFilters.map((id) => {
          const item = equipmentList.find((e) => String(e.id) === id);
          return (
            <FilterChip
              key={`eq-${id}`}
              label="Оборудование"
              value={item?.name ?? id}
              onRemove={() =>
                setEquipmentFilters((prev) => prev.filter((v) => v !== id))
              }
            />
          );
        })}
      </>
    ) : undefined;

  const columns: DataTableColumn<Classroom>[] = [
    {
      key: "name",
      header: "Номер / Название кабинета",
      render: (row) => (
        <Link
          to={`/classrooms/${row.id}`}
          className="font-medium text-[var(--text-primary,#1a202c)] hover:text-[var(--brand-primary,#2d5a4c)] hover:underline"
        >
          {row.name}
        </Link>
      ),
    },
    {
      key: "floor",
      header: "Этаж",
      width: "90px",
      render: (row) =>
        row.floor !== null && row.floor !== undefined
          ? `${row.floor} этаж`
          : "—",
    },
    {
      key: "area_sqm",
      header: "Площадь",
      width: "100px",
      render: (row) => (row.area_sqm ? `${row.area_sqm} м²` : "—"),
    },
    {
      key: "capacity",
      header: "Вместимость",
      width: "110px",
      render: (row) => (
        <span className="font-medium">
          {row.capacity !== null && row.capacity !== undefined
            ? `${row.capacity} мест`
            : "—"}
        </span>
      ),
    },
    {
      key: "equipment",
      header: "Ключевое оборудование",
      render: (row) => {
        const eqItems = row.equipment_items ?? [];
        if (eqItems.length === 0) {
          return (
            <span className="text-[12px] text-[var(--text-muted,#718096)]">
              Не указано
            </span>
          );
        }
        const visible = eqItems.slice(0, 2);
        const restCount = eqItems.length - visible.length;
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            {visible.map((eq) => (
              <span
                key={eq.id}
                className="inline-flex h-[26px] items-center rounded-full border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-2.5 text-[12px] font-semibold text-[var(--text-muted,#718096)]"
              >
                {eq.equipment_name}
              </span>
            ))}
            {restCount > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-[26px] px-2.5 text-[12px]"
                onClick={() => setInventoryClassroom(row)}
              >
                +{restCount}
              </Button>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      header: "Статус доступности",
      width: "160px",
      render: (row) => {
        if (!row.is_active) {
          return <StatusBadge status="archived" label="В архиве" />;
        }
        if (row.is_under_repair) {
          return <StatusBadge status="error" label="На ремонте" />;
        }
        return <StatusBadge status="active" label="Свободен" />;
      },
    },
    {
      key: "actions",
      header: "Действия",
      width: "80px",
      align: "right",
      render: (row) => (
        <RowActionsTrigger
          active={actionsMenu?.classroom.id === row.id}
          aria-label={`Действия для ${row.name}`}
          onClick={(e) => {
            const anchorEl = e.currentTarget;
            setActionsMenu((prev) =>
              prev?.classroom.id === row.id
                ? null
                : { classroom: row, anchorEl },
            );
          }}
        />
      ),
    },
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold text-[var(--text-primary,#1a202c)]">
          Кабинеты
        </h1>
        {isAdmin && (
          <Button
            variant="primary"
            size="md"
            onClick={() => navigate("/classrooms/new")}
            leadingIcon={<Plus className="size-4" />}
          >
            Создать кабинет
          </Button>
        )}
      </div>

      <DataTable
        data={filteredItems}
        columns={columns}
        getRowKey={(row) => String(row.id)}
        tabs={[
          { id: "all", label: "Все", count: counts.all },
          { id: "free", label: "Свободны", count: counts.free },
          { id: "repair", label: "На ремонте", count: counts.repair },
          { id: "archived", label: "В архиве", count: counts.archived },
        ]}
        activeTabId={statusTab}
        onTabChange={(id) => setStatusTab(id as ClassroomStatusTab)}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Поиск по номеру или названию..."
        onFilterClick={() => setFilterOpen((prev) => !prev)}
        filterOpen={filterOpen}
        onFilterClose={() => setFilterOpen(false)}
        filterMenu={
          <TableFilterMenu
            onClose={() => setFilterOpen(false)}
            onReset={() => {
              setFloorFilters([]);
              setCapacityFilters([]);
              setEquipmentFilters([]);
            }}
            onApply={() => setFilterOpen(false)}
          >
            <MultiSelectFilterField
              label="Этаж"
              placeholder="Все этажи"
              selectAllLabel="Выбрать все этажи"
              selectedValues={floorFilters}
              onChange={setFloorFilters}
              options={floorOptions.map((f) => ({
                value: String(f),
                label: `${f} этаж`,
              }))}
            />
            <MultiSelectFilterField
              label="Вместимость"
              placeholder="Любая"
              selectAllLabel="Выбрать все"
              selectedValues={capacityFilters}
              onChange={setCapacityFilters}
              options={[
                { value: "6", label: "от 6 мест" },
                { value: "8", label: "от 8 мест" },
                { value: "12", label: "от 12 мест" },
                { value: "16", label: "от 16 мест" },
              ]}
            />
            <MultiSelectFilterField
              label="Оборудование"
              placeholder="Любое"
              selectAllLabel="Выбрать всё оборудование"
              selectedValues={equipmentFilters}
              onChange={setEquipmentFilters}
              options={equipmentList.map((eq) => ({
                value: String(eq.id),
                label: eq.name,
              }))}
            />
          </TableFilterMenu>
        }
        filterChips={filterChips}
        totalItems={filteredItems.length}
        emptyText={
          classroomsQuery.isLoading
            ? "Загрузка кабинетов..."
            : "Кабинеты не найдены."
        }
      />

      <AnchoredDropdown
        open={Boolean(actionsMenu)}
        anchorEl={actionsMenu?.anchorEl ?? null}
        onClose={() => setActionsMenu(null)}
        align="right"
      >
        {actionsMenu && (
          <RowActionsMenu
            title="Действия с аудиторией"
            onClose={() => setActionsMenu(null)}
            actions={[
              {
                id: "open",
                label: "Карточка аудитории",
                icon: <Eye className="size-4" />,
                onClick: () => {
                  const id = actionsMenu.classroom.id;
                  setActionsMenu(null);
                  navigate(`/classrooms/${id}`);
                },
              },
              ...(isAdmin
                ? [
                    {
                      id: "edit",
                      label: "Редактировать",
                      icon: <Edit3 className="size-4" />,
                      onClick: () => {
                        const classroom = actionsMenu.classroom;
                        setActionsMenu(null);
                        setFormModal({ mode: "edit", classroom });
                      },
                    },
                    {
                      id: "repair",
                      label: "Вывести на ремонт",
                      icon: <Wrench className="size-4" />,
                      onClick: () => {
                        const classroom = actionsMenu.classroom;
                        setActionsMenu(null);
                        if ((classroom.groups_count ?? 0) > 0) {
                          setBlockedModal({
                            classroom,
                            actionLabel: "вывести кабинет на ремонт",
                          });
                        } else {
                          setRepairModalClassroom(classroom);
                        }
                      },
                    },
                    {
                      id: "archive",
                      label: actionsMenu.classroom.is_active
                        ? "Архивировать"
                        : "Восстановить из архива",
                      icon: actionsMenu.classroom.is_active ? (
                        <Archive className="size-4" />
                      ) : (
                        <RotateCcw className="size-4" />
                      ),
                      disabled: archiveMutation.isPending,
                      onClick: () => {
                        const classroom = actionsMenu.classroom;
                        setActionsMenu(null);
                        if (classroom.is_active && (classroom.groups_count ?? 0) > 0) {
                          setBlockedModal({
                            classroom,
                            actionLabel: "архивировать кабинет",
                          });
                        } else {
                          archiveMutation.mutate({
                            id: classroom.id,
                            isActive: !classroom.is_active,
                          });
                        }
                      },
                    },
                    {
                      id: "delete",
                      label: "Удалить кабинет",
                      icon: <Trash2 className="size-4" />,
                      variant: "danger" as const,
                      disabled: deleteMutation.isPending,
                      onClick: () => {
                        const classroom = actionsMenu.classroom;
                        setActionsMenu(null);
                        if ((classroom.groups_count ?? 0) > 0) {
                          setBlockedModal({
                            classroom,
                            actionLabel: "удалить кабинет",
                          });
                        } else {
                          deleteMutation.mutate(classroom.id);
                        }
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
      </AnchoredDropdown>

      <ClassroomInventoryModal
        open={Boolean(inventoryClassroom)}
        onOpenChange={(open) => {
          if (!open) setInventoryClassroom(null);
        }}
        classroom={inventoryClassroom}
      />

      {formModal && (
        <ClassroomFormModal
          open
          onOpenChange={(open) => {
            if (!open) setFormModal(null);
          }}
          title={
            formModal.mode === "create"
              ? "Создание кабинета"
              : "Редактирование кабинета"
          }
          submitLabel={formModal.mode === "create" ? "Создать" : "Сохранить"}
          initialClassroom={formModal.classroom}
          equipmentOptions={equipmentList}
          loading={saveMutation.isPending}
          onSubmit={(values) =>
            saveMutation.mutate({
              mode: formModal.mode,
              classroom: formModal.classroom,
              values,
            })
          }
        />
      )}

      <ClassroomBlockedActionModal
        open={Boolean(blockedModal)}
        onOpenChange={(open) => {
          if (!open) setBlockedModal(null);
        }}
        classroom={blockedModal?.classroom ?? null}
        actionLabel={blockedModal?.actionLabel}
      />

      <ClassroomRepairConfirmModal
        open={Boolean(repairModalClassroom)}
        onOpenChange={(open) => {
          if (!open) setRepairModalClassroom(null);
        }}
        classroom={repairModalClassroom}
        loading={repairMutation.isPending}
        onSubmit={(payload) => {
          if (!repairModalClassroom) return;
          repairMutation.mutate({
            classroomId: repairModalClassroom.id,
            payload,
          });
        }}
      />
    </section>
  );
}
