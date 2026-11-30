import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Edit3, Plus, Trash2, X } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  addClassroomEquipmentLink,
  ArchiveButton,
  Button,
  type Classroom,
  type ClassroomGroupItem,
  type ClassroomUnavailabilityAudit,
  createClassroomUnavailability,
  CurrentWeekButton,
  DataTable,
  type DataTableColumn,
  DateRangePicker,
  deleteClassroomUnavailability,
  FilterChip,
  getClassroomAvailability,
  getClassroomById,
  getClassroomGroups,
  getClassroomUnavailability,
  IconButton,
  Input,
  MultiSelectFilterField,
  removeClassroomEquipmentLink,
  StatusBadge,
  TableFilterMenu,
  updateClassroom,
  updateClassroomEquipmentLink,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  ClassroomBlockedActionModal,
  ClassroomEquipmentSelectModal,
  ClassroomRepairConfirmModal,
  type SelectedEquipmentItem,
} from "../../components/ClassroomModals";

type DetailTabId = "passport" | "availability" | "groups" | "history";

function extractApiError(err: unknown, fallback: string): string {
  const data = (
    err as {
      response?: {
        data?: Record<string, unknown>;
      };
    }
  )?.response?.data;
  if (!data || typeof data !== "object") return fallback;
  if (typeof data.detail === "string" && data.detail) return data.detail;
  for (const val of Object.values(data)) {
    if (typeof val === "string" && val) return val;
    if (Array.isArray(val) && typeof val[0] === "string" && val[0]) {
      return val[0];
    }
  }
  return fallback;
}

const SANPIN_NORM_SQM_PER_PERSON = 2.5;

function computeNormCapacity(areaRaw: string | null | undefined): number | null {
  if (!areaRaw) return null;
  const parsed = Number(String(areaRaw).trim().replace(",", "."));
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.floor(parsed / SANPIN_NORM_SQM_PER_PERSON);
}

function formatDateRu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU");
}

function formatDateTimeRu(iso: string): string {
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

function parseIsoDateLocal(iso: string): Date | null {
  const parts = iso.split("-");
  if (parts.length !== 3) return null;
  const [y, m, d] = parts.map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getCurrentWeekRange(): { from: string; to: string } {
  const today = new Date();
  const diffToMonday = (today.getDay() + 6) % 7;
  const monday = new Date(today);
  monday.setDate(today.getDate() - diffToMonday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return {
    from: toIsoDateLocal(monday),
    to: toIsoDateLocal(sunday),
  };
}

function formatDayHeaderRu(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function ClassroomDetailPage() {
  const { id } = useParams<{ id: string }>();
  const classroomId = Number(id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { classroomEquipment } = useDictionaries();

  const [activeTab, setActiveTab] = React.useState<DetailTabId>("passport");
  const defaultWeek = React.useMemo(() => getCurrentWeekRange(), []);
  const [dateFrom, setDateFrom] = React.useState(defaultWeek.from);
  const [dateTo, setDateTo] = React.useState(defaultWeek.to);
  const [groupsSearch, setGroupsSearch] = React.useState("");
  const [groupsFilterOpen, setGroupsFilterOpen] = React.useState(false);
  const [groupsStatusFilters, setGroupsStatusFilters] = React.useState<
    string[]
  >([]);
  const [historySearch, setHistorySearch] = React.useState("");
  const [hoveredCell, setHoveredCell] = React.useState<{
    slotId: number;
    date: string;
  } | null>(null);
  const [isEditingParams, setIsEditingParams] = React.useState(false);
  const [isEditingEquipment, setIsEditingEquipment] = React.useState(false);
  const [editName, setEditName] = React.useState("");
  const [editFloor, setEditFloor] = React.useState("");
  const [editAreaSqm, setEditAreaSqm] = React.useState("");
  const [editCapacity, setEditCapacity] = React.useState("");
  const [editErrorMsg, setEditErrorMsg] = React.useState<string | null>(null);
  const [equipmentModalOpen, setEquipmentModalOpen] = React.useState(false);
  const [repairModalOpen, setRepairModalOpen] = React.useState(false);
  const [blockedModalAction, setBlockedModalAction] = React.useState<
    string | null
  >(null);

  const classroomQuery = useQuery({
    queryKey: ["dictionaries", "classroom", classroomId],
    queryFn: () => getClassroomById(classroomId),
    enabled: Number.isFinite(classroomId) && classroomId > 0,
  });

  const isDateRangeValid = Boolean(dateFrom && dateTo && dateFrom <= dateTo);
  const availabilityQuery = useQuery({
    queryKey: [
      "dictionaries",
      "classroom-availability",
      classroomId,
      dateFrom,
      dateTo,
    ],
    queryFn: () =>
      getClassroomAvailability(classroomId, {
        date_from: dateFrom,
        date_to: dateTo,
      }),
    enabled:
      activeTab === "availability" &&
      Number.isFinite(classroomId) &&
      classroomId > 0 &&
      isDateRangeValid,
  });

  const groupsQuery = useQuery({
    queryKey: ["dictionaries", "classroom-groups", classroomId],
    queryFn: () => getClassroomGroups(classroomId),
    enabled:
      activeTab === "groups" &&
      Number.isFinite(classroomId) &&
      classroomId > 0,
  });

  const filteredGroups = React.useMemo(() => {
    const items = groupsQuery.data ?? [];
    const q = groupsSearch.trim().toLowerCase();
    return items.filter((g) => {
      if (
        groupsStatusFilters.length > 0 &&
        !groupsStatusFilters.includes(g.lifecycle_status)
      ) {
        return false;
      }
      if (
        q &&
        !g.name.toLowerCase().includes(q) &&
        !(g.teacher_name ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [groupsQuery.data, groupsSearch, groupsStatusFilters]);

  const unavailabilityQuery = useQuery({
    queryKey: ["dictionaries", "classroom-unavailability", classroomId],
    queryFn: () => getClassroomUnavailability(classroomId),
    enabled:
      activeTab === "history" &&
      Number.isFinite(classroomId) &&
      classroomId > 0,
  });

  const filteredHistory = React.useMemo(() => {
    const items = unavailabilityQuery.data ?? [];
    const q = historySearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.description.toLowerCase().includes(q) ||
        (item.employee_name ?? "").toLowerCase().includes(q),
    );
  }, [unavailabilityQuery.data, historySearch]);

  const deleteUnavailabilityMutation = useMutation({
    mutationFn: (auditId: number) =>
      deleteClassroomUnavailability(classroomId, auditId),
    onSuccess: () => {
      toast.success("Запись недоступности удалена.");
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось удалить запись."));
    },
  });

  const invalidateClassroom = () => {
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classroom", classroomId],
    });
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classroom-unavailability", classroomId],
    });
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classroom-availability", classroomId],
    });
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classrooms-management"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classrooms"],
    });
  };

  const syncEquipmentLinks = async (
    classroom: Classroom,
    nextItems: SelectedEquipmentItem[],
  ) => {
    const currentLinks = classroom.equipment_items ?? [];
    const currentByType = new Map(
      currentLinks.map((item) => [item.equipment_type, item]),
    );
    const nextByType = new Map(
      nextItems.map((item) => [item.equipment_type, item.quantity]),
    );

    const toAdd = nextItems.filter(
      (item) => !currentByType.has(item.equipment_type),
    );
    const toUpdate = nextItems.filter((item) => {
      const existing = currentByType.get(item.equipment_type);
      return existing && existing.quantity !== item.quantity;
    });
    const toRemove = currentLinks.filter(
      (link) => !nextByType.has(link.equipment_type),
    );

    await Promise.all([
      ...toAdd.map((item) =>
        addClassroomEquipmentLink(
          classroom.id,
          item.equipment_type,
          item.quantity,
        ),
      ),
      ...toUpdate.map((item) =>
        updateClassroomEquipmentLink(
          classroom.id,
          currentByType.get(item.equipment_type)!.id,
          item.quantity,
        ),
      ),
      ...toRemove.map((link) =>
        removeClassroomEquipmentLink(classroom.id, link.id),
      ),
    ]);
  };

  const editMutation = useMutation({
    mutationFn: async () => {
      const classroom = classroomQuery.data!;
      const trimmedFloor = editFloor.trim();
      const trimmedArea = editAreaSqm.trim().replace(",", ".");
      return updateClassroom(classroom.id, {
        name: editName.trim(),
        floor: trimmedFloor ? Number(trimmedFloor) : null,
        area_sqm: trimmedArea,
        capacity: editCapacity.trim() ? Number(editCapacity) : null,
      });
    },
    onSuccess: () => {
      toast.success("Данные кабинета обновлены.");
      setIsEditingParams(false);
      setEditErrorMsg(null);
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось обновить кабинет."));
    },
  });

  const startEditingParams = () => {
    const c = classroomQuery.data;
    if (!c) return;
    setActiveTab("passport");
    setEditName(c.name);
    setEditFloor(
      c.floor !== null && c.floor !== undefined ? String(c.floor) : "",
    );
    setEditAreaSqm(c.area_sqm ?? "");
    setEditCapacity(
      c.capacity !== null && c.capacity !== undefined ? String(c.capacity) : "",
    );
    setEditErrorMsg(null);
    setIsEditingParams(true);
  };

  const handleSaveParams = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      setEditErrorMsg("Укажите номер и наименование кабинета.");
      return;
    }
    const trimmedFloor = editFloor.trim();
    if (trimmedFloor && !Number.isInteger(Number(trimmedFloor))) {
      setEditErrorMsg("Этаж должен быть целым числом.");
      return;
    }
    const trimmedArea = editAreaSqm.trim().replace(",", ".");
    if (trimmedArea) {
      const parsedArea = Number(trimmedArea);
      if (!Number.isFinite(parsedArea) || parsedArea <= 0) {
        setEditErrorMsg("Площадь должна быть положительным числом.");
        return;
      }
    }
    const parsedCapacity = Number(editCapacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setEditErrorMsg("Укажите корректную вместимость (целое число от 1).");
      return;
    }
    setEditErrorMsg(null);
    editMutation.mutate();
  };

  const equipmentSyncMutation = useMutation({
    mutationFn: async (nextItems: SelectedEquipmentItem[]) => {
      await syncEquipmentLinks(classroomQuery.data!, nextItems);
    },
    onSuccess: () => {
      toast.success("Оснащение кабинета обновлено.");
      setEquipmentModalOpen(false);
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось обновить оснащение."));
    },
  });

  const updateEquipmentQtyMutation = useMutation({
    mutationFn: ({ linkId, quantity }: { linkId: number; quantity: number }) =>
      updateClassroomEquipmentLink(classroomId, linkId, quantity),
    onSuccess: () => {
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось обновить количество."));
    },
  });

  const removeEquipmentMutation = useMutation({
    mutationFn: (linkId: number) =>
      removeClassroomEquipmentLink(classroomId, linkId),
    onSuccess: () => {
      toast.success("Оборудование откреплено.");
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось удалить оборудование."));
    },
  });

  const repairMutation = useMutation({
    mutationFn: (payload: {
      unavailable_from: string;
      unavailable_to: string;
      description: string;
    }) => createClassroomUnavailability(classroomId, payload),
    onSuccess: () => {
      toast.success("Кабинет выведен на ремонт.");
      setRepairModalOpen(false);
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, "Не удалось вывести кабинет на ремонт."),
      );
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (nextActive: boolean) =>
      updateClassroom(classroomId, { is_active: nextActive }),
    onSuccess: (_data, nextActive) => {
      toast.success(
        nextActive ? "Кабинет восстановлен из архива." : "Кабинет архивирован.",
      );
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось изменить статус кабинета."));
    },
  });

  if (classroomQuery.isLoading) {
    return (
      <div className="rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-white p-6 text-[14px] text-[var(--text-muted,#718096)]">
        Загрузка карточки кабинета...
      </div>
    );
  }

  if (classroomQuery.isError || !classroomQuery.data) {
    return (
      <div className="space-y-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-white p-6">
        <p className="text-[14px] text-[var(--status-canceled-fg,#c0392b)]">
          Кабинет не найден.
        </p>
        <Link
          to="/classrooms"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--brand-primary,#2d5a4c)] hover:underline"
        >
          <ArrowLeft className="size-4" />
          Вернуться к списку кабинетов
        </Link>
      </div>
    );
  }

  const classroom = classroomQuery.data;
  const equipmentItems = classroom.equipment_items ?? [];
  const equipmentOptions = classroomEquipment.data ?? [];
  const activeRepair = classroom.active_repair ?? null;
  const normCapacity = computeNormCapacity(classroom.area_sqm);
  const editNormCapacity = computeNormCapacity(editAreaSqm);

  return (
    <section className="space-y-5">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[14px]">
          <Link
            to="/classrooms"
            className="inline-flex items-center gap-1.5 font-medium text-[var(--text-muted,#718096)] transition-colors hover:text-[var(--text-primary,#1a202c)]"
          >
            <ArrowLeft className="size-4" />
            Кабинеты
          </Link>
          <span className="text-[var(--text-muted,#718096)]">/</span>
          <span className="text-[var(--text-secondary,#4a5568)]">
            {classroom.name}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] font-bold text-[var(--text-primary,#1a202c)]">
              {classroom.name}
            </h1>
            {!classroom.is_active ? (
              <StatusBadge status="archived" label="В архиве" />
            ) : classroom.is_under_repair ? (
              <StatusBadge status="error" label="На ремонте" />
            ) : (
              <StatusBadge status="active" label="Свободен" />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if ((classroom.groups_count ?? 0) > 0) {
                  setBlockedModalAction("вывести кабинет на ремонт");
                } else {
                  setRepairModalOpen(true);
                }
              }}
            >
              Закрыть на ремонт
            </Button>
            {classroom.is_active ? (
              <ArchiveButton
                loading={archiveMutation.isPending}
                onClick={() => {
                  if ((classroom.groups_count ?? 0) > 0) {
                    setBlockedModalAction("архивировать кабинет");
                  } else {
                    archiveMutation.mutate(false);
                  }
                }}
              />
            ) : (
              <Button
                variant="tertiary"
                size="md"
                loading={archiveMutation.isPending}
                onClick={() => archiveMutation.mutate(true)}
              >
                Восстановить
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "passport", label: "Паспорт кабинета" },
            { id: "availability", label: "Занятость" },
            {
              id: "groups",
              label: `Закрепленные группы (${classroom.groups_count ?? 0})`,
            },
            { id: "history", label: "История недоступности" },
          ] as Array<{ id: DetailTabId; label: string }>
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              variant={isActive ? "primary" : "secondary"}
              size="md"
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </Button>
          );
        })}
      </div>

      {activeTab === "passport" && (
        <div className="space-y-5">
          {activeRepair && (
            <div className="space-y-4 rounded-[16px] border border-[#ebad3c] bg-[#fffaed] px-6 py-5">
              <h2 className="text-[16px] font-semibold text-[#8f570a]">
                Техническое обслуживание и ремонт
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Период недоступности
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {formatDateRu(activeRepair.unavailable_from)} —{" "}
                    {formatDateRu(activeRepair.unavailable_to)}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Причина
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {activeRepair.description || "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Ответственный
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {activeRepair.employee_name || "—"}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-white px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Технические параметры
              </h2>
              {!isEditingParams && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leadingIcon={<Edit3 className="size-3.5" />}
                  onClick={startEditingParams}
                >
                  Редактировать
                </Button>
              )}
            </div>
            {isEditingParams ? (
              <form onSubmit={handleSaveParams} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Input
                    label="Номер и наименование"
                    required
                    maxLength={100}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Например, Каб. 204 «Лондон»"
                  />
                  <Input
                    label="Этаж"
                    type="number"
                    min={0}
                    value={editFloor}
                    onChange={(e) => setEditFloor(e.target.value)}
                    placeholder="Например, 2"
                  />
                  <Input
                    label="Общая площадь (м²)"
                    required
                    value={editAreaSqm}
                    onChange={(e) => setEditAreaSqm(e.target.value)}
                    placeholder="Например, 28.5"
                  />
                  <Input
                    label="Норматив СанПиН (м² / чел.)"
                    value="2,5 м² / чел."
                    locked
                    readOnly
                  />
                  <Input
                    label="Вместимость по нормативу"
                    value={
                      editNormCapacity !== null
                        ? `до ${editNormCapacity} мест`
                        : "—"
                    }
                    locked
                    readOnly
                  />
                  <Input
                    label="Посадочных мест"
                    required
                    type="number"
                    min={1}
                    max={500}
                    value={editCapacity}
                    onChange={(e) => setEditCapacity(e.target.value)}
                  />
                </div>

                {editErrorMsg && (
                  <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
                    {editErrorMsg}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setIsEditingParams(false);
                      setEditErrorMsg(null);
                    }}
                  >
                    Отмена
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={editMutation.isPending}
                  >
                    Сохранить
                  </Button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Номер и наименование
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {classroom.name}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Этаж
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {classroom.floor !== null && classroom.floor !== undefined
                      ? `${classroom.floor} этаж`
                      : "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Общая площадь
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {classroom.area_sqm ? `${classroom.area_sqm} м²` : "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Норматив СанПиН
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    2,5 м² / чел.
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Вместимость по нормативу
                  </span>
                  <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                    {normCapacity !== null ? `до ${normCapacity} мест` : "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[12px] text-[var(--text-muted,#718096)]">
                    Посадочных мест
                  </span>
                  <span className="text-[14px] font-semibold text-[var(--brand-primary,#2d5a4c)]">
                    {classroom.capacity !== null &&
                    classroom.capacity !== undefined
                      ? `${classroom.capacity} мест`
                      : "—"}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-white px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Закрепленное оборудование
              </h2>
              {isEditingEquipment ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leadingIcon={<Plus className="size-4" />}
                    onClick={() => setEquipmentModalOpen(true)}
                  >
                    Добавить инвентарь
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => setIsEditingEquipment(false)}
                  >
                    Готово
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leadingIcon={<Edit3 className="size-3.5" />}
                  onClick={() => setIsEditingEquipment(true)}
                >
                  Редактировать
                </Button>
              )}
            </div>

            <div className="overflow-hidden rounded-[10px] border border-[var(--border-subtle,#ebe8df)]">
              <div
                className={
                  isEditingEquipment
                    ? "grid grid-cols-[1fr_140px_120px_140px_48px] items-center gap-4 border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-2.5 text-[12px] font-medium text-[var(--text-muted,#718096)]"
                    : "grid grid-cols-[1fr_140px_120px_140px] items-center gap-4 border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-2.5 text-[12px] font-medium text-[var(--text-muted,#718096)]"
                }
              >
                <span>Наименование инвентаря</span>
                <span>Код</span>
                <span>Количество</span>
                <span>Статус исправности</span>
                {isEditingEquipment && <span className="text-right" />}
              </div>

              {equipmentItems.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
                  За кабинетом пока не закреплено оборудование.
                </p>
              ) : (
                equipmentItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`${
                      isEditingEquipment
                        ? "grid grid-cols-[1fr_140px_120px_140px_48px]"
                        : "grid grid-cols-[1fr_140px_120px_140px]"
                    } items-center gap-4 px-4 py-3 text-[13px] ${
                      idx < equipmentItems.length - 1
                        ? "border-b border-[var(--border-subtle,#ebe8df)]"
                        : ""
                    }`}
                  >
                    <span className="font-medium text-[var(--text-primary,#1a202c)]">
                      {item.equipment_name}
                    </span>
                    <span className="text-[var(--text-secondary,#4a5568)]">
                      {item.equipment_code}
                    </span>
                    <div>
                      {isEditingEquipment ? (
                        <Input
                          type="number"
                          min={1}
                          max={999}
                          defaultValue={String(item.quantity)}
                          onBlur={(e) => {
                            const nextQty = Math.max(
                              1,
                              Number(e.target.value) || 1,
                            );
                            if (nextQty !== item.quantity) {
                              updateEquipmentQtyMutation.mutate({
                                linkId: item.id,
                                quantity: nextQty,
                              });
                            }
                          }}
                          containerClassName="w-[90px]"
                        />
                      ) : (
                        <span className="text-[var(--text-primary,#1a202c)]">
                          {item.quantity} шт.
                        </span>
                      )}
                    </div>
                    <div>
                      <StatusBadge status="active" label="Исправно" />
                    </div>
                    {isEditingEquipment && (
                      <div className="flex justify-end">
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={removeEquipmentMutation.isPending}
                          aria-label={`Удалить ${item.equipment_name}`}
                          onClick={() => removeEquipmentMutation.mutate(item.id)}
                        >
                          <X className="size-4" />
                        </IconButton>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "availability" && (
        <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-white p-5 shadow-[0px_1px_1.5px_rgba(26,32,44,0.02)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4 text-[13px] text-[var(--text-secondary,#4a5568)]">
              <div className="flex items-center gap-2">
                <span className="size-3 rounded-[3px] bg-[#2d5a4c]" />
                <span>Занятие</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-3 rounded-[3px] border border-[#63b88c] bg-[#eaf7f0]" />
                <span>Свободное окно</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-3 rounded-[3px] border border-[#c7c2b8] bg-[#efece6]" />
                <span>Недоступно / Ремонт</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <DateRangePicker
                label="Период:"
                showClear={false}
                value={{
                  start: parseIsoDateLocal(dateFrom),
                  end: parseIsoDateLocal(dateTo),
                }}
                onChange={(range) => {
                  if (range.start) {
                    setDateFrom(toIsoDateLocal(range.start));
                    setDateTo(toIsoDateLocal(range.end ?? range.start));
                  }
                }}
              />
              <CurrentWeekButton
                onSelectRange={(range) => {
                  if (range.start && range.end) {
                    setDateFrom(toIsoDateLocal(range.start));
                    setDateTo(toIsoDateLocal(range.end));
                  }
                }}
              />
            </div>
          </div>

          {!isDateRangeValid ? (
            <p className="rounded-[10px] border border-[var(--status-canceled-fg,#c0392b)]/30 bg-[var(--status-canceled-bg,#fdf2f2)] px-4 py-3 text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
              Дата начала диапазона не может быть позже даты окончания.
            </p>
          ) : availabilityQuery.isLoading ? (
            <p className="py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
              Загрузка матрицы доступности...
            </p>
          ) : availabilityQuery.isError || !availabilityQuery.data ? (
            <p className="py-6 text-center text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
              Не удалось загрузить матрицу доступности (проверьте диапазон дат, максимум 31 день).
            </p>
          ) : availabilityQuery.data.rows.length === 0 ? (
            <p className="rounded-[10px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
              В справочнике «Расписание звонков» пока не настроены слоты уроков.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-[var(--border-subtle,#ebe8df)]">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)]">
                    <th className="w-[120px] border-r border-[var(--border-subtle,#ebe8df)] px-3 py-2.5 text-center text-[12px] font-medium text-[var(--text-muted,#718096)]">
                      Время
                    </th>
                    {availabilityQuery.data.dates.map((iso) => {
                      const isHoveredCol = hoveredCell?.date === iso;
                      return (
                        <th
                          key={iso}
                          className={
                            isHoveredCol
                              ? "border-b-2 border-r border-[var(--border-subtle,#ebe8df)] border-b-[#2d5a4c] bg-[#eaf7f0] px-2 py-2.5 text-center text-[12px] font-semibold text-[#1e6b47] transition-colors last:border-r-0"
                              : "border-r border-[var(--border-subtle,#ebe8df)] px-2 py-2.5 text-center text-[12px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors last:border-r-0"
                          }
                        >
                          {formatDayHeaderRu(iso)}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody onMouseLeave={() => setHoveredCell(null)}>
                  {availabilityQuery.data.rows.map((row) => {
                    const isHoveredRow = hoveredCell?.slotId === row.slot_id;
                    return (
                      <tr
                        key={row.slot_id}
                        className="border-b border-[var(--border-subtle,#ebe8df)] last:border-b-0"
                      >
                        <td
                          className={
                            isHoveredRow
                              ? "border-r-2 border-r-[#2d5a4c] bg-[#eaf7f0] px-2 py-3 text-center transition-colors"
                              : "border-r border-[var(--border-subtle,#ebe8df)] bg-[#fdfcfb] px-2 py-3 text-center transition-colors"
                          }
                        >
                          <div
                            className={
                              isHoveredRow
                                ? "text-[12px] font-semibold text-[#1e6b47]"
                                : "text-[12px] font-medium text-[var(--text-secondary,#4a5568)]"
                            }
                          >
                            {row.start_time} – {row.end_time}
                          </div>
                          <div
                            className={
                              isHoveredRow
                                ? "text-[11px] font-medium text-[#1e6b47]"
                                : "text-[11px] text-[var(--text-muted,#718096)]"
                            }
                          >
                            Урок {row.lesson_number}
                          </div>
                        </td>
                        {row.cells.map((cell) => (
                          <td
                            key={cell.date}
                            onMouseEnter={() =>
                              setHoveredCell({
                                slotId: row.slot_id,
                                date: cell.date,
                              })
                            }
                            className="border-r border-[var(--border-subtle,#ebe8df)] p-1.5 last:border-r-0"
                          >
                            <div className="flex h-[72px] items-center justify-center rounded-[8px] border border-[#d1cdc3] bg-[#efece6] px-2 text-center text-[12px] font-medium text-[var(--text-secondary,#4a5568)] transition-colors hover:border-[#2d5a4c]">
                              {cell.status === "repair"
                                ? "Ремонт / ТО"
                                : "Недоступно"}
                            </div>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === "groups" && (
        <DataTable
          data={filteredGroups}
          columns={
            [
              {
                key: "name",
                header: "Группа",
                render: (row) => (
                  <span className="font-semibold text-[var(--brand-primary,#2d5a4c)]">
                    {row.name}
                  </span>
                ),
              },
              {
                key: "program",
                header: "Язык и уровень",
                render: (row) =>
                  [row.language_name, row.level_name]
                    .filter(Boolean)
                    .join(" · ") || "—",
              },
              {
                key: "teacher",
                header: "Преподаватель",
                render: (row) => row.teacher_name || "Не назначен",
              },
              {
                key: "schedule",
                header: "Дни и время занятий",
                render: (row) => row.schedule_summary || "—",
              },
              {
                key: "members",
                header: "Состав",
                width: "100px",
                render: (row) => `${row.members_count} / ${row.capacity}`,
              },
              {
                key: "status",
                header: "Статус",
                width: "150px",
                render: (row) => {
                  if (row.lifecycle_status === "active") {
                    return <StatusBadge status="active" label="Активна" />;
                  }
                  if (row.lifecycle_status === "archived") {
                    return <StatusBadge status="archived" label="В архиве" />;
                  }
                  return (
                    <StatusBadge status="open_set" label="Открыт набор" />
                  );
                },
              },
            ] satisfies DataTableColumn<ClassroomGroupItem>[]
          }
          getRowKey={(row) => String(row.id)}
          searchValue={groupsSearch}
          onSearchChange={setGroupsSearch}
          searchPlaceholder="Поиск по названию группы или преподавателю..."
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

      {activeTab === "history" && (
        <DataTable
          data={filteredHistory}
          columns={
            [
              {
                key: "created_at",
                header: "Дата и время",
                width: "160px",
                render: (row) => formatDateTimeRu(row.created_at),
              },
              {
                key: "period",
                header: "Период недоступности",
                width: "210px",
                render: (row) =>
                  `${formatDateRu(row.unavailable_from)} — ${formatDateRu(row.unavailable_to)}`,
              },
              {
                key: "employee",
                header: "Сотрудник",
                width: "190px",
                render: (row) => row.employee_name || "—",
              },
              {
                key: "description",
                header: "Комментарий",
                render: (row) => row.description || "—",
              },
              {
                key: "actions",
                header: "Действия",
                width: "80px",
                align: "right",
                render: (row) => (
                  <IconButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deleteUnavailabilityMutation.isPending}
                    aria-label="Удалить запись"
                    onClick={() => deleteUnavailabilityMutation.mutate(row.id)}
                  >
                    <Trash2 className="size-4 text-[var(--status-canceled-fg,#c0392b)]" />
                  </IconButton>
                ),
              },
            ] satisfies DataTableColumn<ClassroomUnavailabilityAudit>[]
          }
          getRowKey={(row) => String(row.id)}
          searchValue={historySearch}
          onSearchChange={setHistorySearch}
          searchPlaceholder="Поиск по сотруднику или комментарию..."
          totalItems={filteredHistory.length}
          emptyText={
            unavailabilityQuery.isLoading
              ? "Загрузка истории..."
              : "История недоступности пуста."
          }
        />
      )}

      <ClassroomEquipmentSelectModal
        open={equipmentModalOpen}
        onOpenChange={setEquipmentModalOpen}
        equipmentOptions={equipmentOptions}
        initialItems={equipmentItems.map((item) => ({
          equipment_type: item.equipment_type,
          quantity: item.quantity,
        }))}
        loading={equipmentSyncMutation.isPending}
        onConfirm={(items) => equipmentSyncMutation.mutate(items)}
      />

      <ClassroomRepairConfirmModal
        open={repairModalOpen}
        onOpenChange={setRepairModalOpen}
        classroom={classroom}
        loading={repairMutation.isPending}
        onSubmit={(payload) => repairMutation.mutate(payload)}
      />

      <ClassroomBlockedActionModal
        open={Boolean(blockedModalAction)}
        onOpenChange={(open) => {
          if (!open) setBlockedModalAction(null);
        }}
        classroom={classroom}
        actionLabel={blockedModalAction ?? undefined}
      />
    </section>
  );
}
