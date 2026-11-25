import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, X } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  addClassroomEquipmentLink,
  Button,
  type Classroom,
  getClassroomById,
  IconButton,
  InDevelopmentStub,
  removeClassroomEquipmentLink,
  StatusBadge,
  updateClassroom,
  createClassroomUnavailability,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  ClassroomBlockedActionModal,
  ClassroomEquipmentSelectModal,
  ClassroomFormModal,
  type ClassroomFormValues,
  ClassroomRepairConfirmModal,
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

function formatDateRu(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("ru-RU");
}

export function ClassroomDetailPage() {
  const { id } = useParams<{ id: string }>();
  const classroomId = Number(id);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { classroomEquipment } = useDictionaries();

  const [activeTab, setActiveTab] = React.useState<DetailTabId>("passport");
  const [editModalOpen, setEditModalOpen] = React.useState(false);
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

  const invalidateClassroom = () => {
    void queryClient.invalidateQueries({
      queryKey: ["dictionaries", "classroom", classroomId],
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
    nextTypeIds: number[],
  ) => {
    const currentLinks = classroom.equipment_items ?? [];
    const currentTypeIds = new Set(
      currentLinks.map((item) => item.equipment_type),
    );
    const nextSet = new Set(nextTypeIds);

    const toAdd = nextTypeIds.filter((eqId) => !currentTypeIds.has(eqId));
    const toRemove = currentLinks.filter(
      (link) => !nextSet.has(link.equipment_type),
    );

    await Promise.all([
      ...toAdd.map((eqId) => addClassroomEquipmentLink(classroom.id, eqId)),
      ...toRemove.map((link) =>
        removeClassroomEquipmentLink(classroom.id, link.id),
      ),
    ]);
  };

  const editMutation = useMutation({
    mutationFn: async (values: ClassroomFormValues) => {
      const classroom = classroomQuery.data!;
      await updateClassroom(classroom.id, {
        name: values.name,
        area_sqm: values.area_sqm,
        capacity: values.capacity,
      });
      await syncEquipmentLinks(classroom, values.equipment_type_ids);
    },
    onSuccess: () => {
      toast.success("Данные кабинета обновлены.");
      setEditModalOpen(false);
      invalidateClassroom();
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось обновить кабинет."));
    },
  });

  const equipmentSyncMutation = useMutation({
    mutationFn: async (nextTypeIds: number[]) => {
      await syncEquipmentLinks(classroomQuery.data!, nextTypeIds);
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

  const statusText = !classroom.is_active
    ? "В архиве"
    : classroom.is_under_repair
      ? "На ремонте"
      : "Свободен";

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
              variant="primary"
              size="sm"
              onClick={() => setEditModalOpen(true)}
            >
              Редактировать
            </Button>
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
            <Button
              variant="secondary"
              size="sm"
              loading={archiveMutation.isPending}
              onClick={() => {
                if (classroom.is_active && (classroom.groups_count ?? 0) > 0) {
                  setBlockedModalAction("архивировать кабинет");
                } else {
                  archiveMutation.mutate(!classroom.is_active);
                }
              }}
            >
              {classroom.is_active ? "Архивировать" : "Восстановить"}
            </Button>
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
            <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
              Технические параметры
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                  Общая площадь
                </span>
                <span className="text-[14px] font-medium text-[var(--text-primary,#1a202c)]">
                  {classroom.area_sqm ? `${classroom.area_sqm} м²` : "—"}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Рабочая вместимость
                </span>
                <span className="text-[14px] font-semibold text-[var(--brand-primary,#2d5a4c)]">
                  {classroom.capacity} мест
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] text-[var(--text-muted,#718096)]">
                  Текущий статус
                </span>
                <span className="text-[14px] font-semibold text-[var(--brand-primary,#2d5a4c)]">
                  {statusText}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-white px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
                Закрепленное оборудование (Инвентарная ведомость)
              </h2>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leadingIcon={<Plus className="size-4" />}
                onClick={() => setEquipmentModalOpen(true)}
              >
                Добавить инвентарь
              </Button>
            </div>

            <div className="overflow-hidden rounded-[10px] border border-[var(--border-subtle,#ebe8df)]">
              <div className="grid grid-cols-[1fr_160px_140px_48px] items-center gap-4 border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-2.5 text-[12px] font-medium text-[var(--text-muted,#718096)]">
                <span>Наименование инвентаря</span>
                <span>Код</span>
                <span>Статус исправности</span>
                <span className="text-right" />
              </div>

              {equipmentItems.length === 0 ? (
                <p className="px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
                  За кабинетом пока не закреплено оборудование.
                </p>
              ) : (
                equipmentItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className={
                      idx < equipmentItems.length - 1
                        ? "grid grid-cols-[1fr_160px_140px_48px] items-center gap-4 border-b border-[var(--border-subtle,#ebe8df)] px-4 py-3 text-[13px]"
                        : "grid grid-cols-[1fr_160px_140px_48px] items-center gap-4 px-4 py-3 text-[13px]"
                    }
                  >
                    <span className="font-medium text-[var(--text-primary,#1a202c)]">
                      {item.equipment_name}
                    </span>
                    <span className="text-[var(--text-secondary,#4a5568)]">
                      {item.equipment_code}
                    </span>
                    <div>
                      <StatusBadge status="active" label="Исправно" />
                    </div>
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
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "availability" && (
        <InDevelopmentStub
          title="Матрица доступности и занятости"
          description="Раздел будет реализован в следующей подзадаче."
        />
      )}

      {activeTab === "groups" && (
        <InDevelopmentStub
          title="Закреплённые учебные группы"
          description="Раздел будет реализован в следующей подзадаче."
        />
      )}

      {activeTab === "history" && (
        <InDevelopmentStub
          title="История недоступности и ремонтов"
          description="Раздел будет реализован в следующей подзадаче."
        />
      )}

      <ClassroomFormModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        title="Редактирование кабинета"
        submitLabel="Сохранить"
        initialClassroom={classroom}
        equipmentOptions={equipmentOptions}
        loading={editMutation.isPending}
        onSubmit={(values) => editMutation.mutate(values)}
      />

      <ClassroomEquipmentSelectModal
        open={equipmentModalOpen}
        onOpenChange={setEquipmentModalOpen}
        equipmentOptions={equipmentOptions}
        initialSelectedIds={equipmentItems.map((item) => item.equipment_type)}
        loading={equipmentSyncMutation.isPending}
        onConfirm={(ids) => equipmentSyncMutation.mutate(ids)}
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
