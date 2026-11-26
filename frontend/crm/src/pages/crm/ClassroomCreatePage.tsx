import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Plus, X } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import {
  addClassroomEquipmentLink,
  Button,
  createClassroom,
  IconButton,
  Input,
  StatusBadge,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

import {
  ClassroomEquipmentSelectModal,
  type SelectedEquipmentItem,
} from "../../components/ClassroomModals";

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

export function ClassroomCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { classroomEquipment } = useDictionaries();

  const [name, setName] = React.useState("");
  const [floor, setFloor] = React.useState("");
  const [areaSqm, setAreaSqm] = React.useState("");
  const [capacity, setCapacity] = React.useState("12");
  const [selectedEquipment, setSelectedEquipment] = React.useState<
    SelectedEquipmentItem[]
  >([]);
  const [equipmentModalOpen, setEquipmentModalOpen] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const equipmentOptions = classroomEquipment.data ?? [];
  const selectedEquipmentItems = React.useMemo(() => {
    const qtyMap = new Map(
      selectedEquipment.map((item) => [item.equipment_type, item.quantity]),
    );
    return equipmentOptions
      .filter((item) => qtyMap.has(item.id))
      .map((item) => ({ ...item, quantity: qtyMap.get(item.id) ?? 1 }));
  }, [equipmentOptions, selectedEquipment]);

  const createMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = name.trim();
      const trimmedFloor = floor.trim();
      const trimmedArea = areaSqm.trim().replace(",", ".");
      const parsedCapacity = Number(capacity);

      const created = await createClassroom({
        name: trimmedName,
        floor: trimmedFloor ? Number(trimmedFloor) : null,
        area_sqm: trimmedArea,
        capacity: parsedCapacity,
      });

      if (selectedEquipment.length > 0) {
        await Promise.all(
          selectedEquipment.map((item) =>
            addClassroomEquipmentLink(
              created.id,
              item.equipment_type,
              item.quantity,
            ),
          ),
        );
      }
      return created;
    },
    onSuccess: (created) => {
      toast.success("Кабинет создан.");
      void queryClient.invalidateQueries({
        queryKey: ["dictionaries", "classrooms-management"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["dictionaries", "classrooms"],
      });
      navigate(`/classrooms/${created.id}`);
    },
    onError: (err) => {
      toast.error(extractApiError(err, "Не удалось создать кабинет."));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg("Укажите номер и название кабинета.");
      return;
    }
    const trimmedFloor = floor.trim();
    if (trimmedFloor && !Number.isInteger(Number(trimmedFloor))) {
      setErrorMsg("Этаж должен быть целым числом.");
      return;
    }
    const trimmedArea = areaSqm.trim().replace(",", ".");
    const parsedArea = Number(trimmedArea);
    if (!trimmedArea || !Number.isFinite(parsedArea) || parsedArea <= 0) {
      setErrorMsg("Укажите корректную общую площадь (положительное число).");
      return;
    }
    const parsedCapacity = Number(capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setErrorMsg("Укажите корректную вместимость (целое число от 1).");
      return;
    }
    setErrorMsg(null);
    createMutation.mutate();
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/classrooms"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--text-muted,#718096)] transition-colors hover:text-[var(--text-primary,#1a202c)]"
        >
          <ArrowLeft className="size-4" />
          Кабинеты
        </Link>
        <span className="text-[14px] text-[var(--text-muted,#718096)]">/</span>
        <h1 className="text-[22px] font-bold text-[var(--text-primary,#1a202c)]">
          Создание кабинета
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 space-y-4">
          <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
            Основные и технические параметры
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <Input
              label="Номер и название кабинета"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например, Каб. 204 «Лондон»"
            />
            <Input
              label="Этаж"
              type="number"
              min={0}
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              placeholder="Например, 2"
            />
            <Input
              label="Общая площадь (м²)"
              required
              value={areaSqm}
              onChange={(e) => setAreaSqm(e.target.value)}
              placeholder="Например, 28.5"
            />
            <Input
              label="Посадочных мест"
              required
              type="number"
              min={1}
              max={500}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder="12"
            />
          </div>
        </div>

        <div className="rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] px-6 py-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary,#1a202c)]">
              Оснащение кабинета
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
            <div className="grid grid-cols-[1fr_140px_120px_140px_48px] items-center gap-4 border-b border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] px-4 py-2.5 text-[12px] font-medium text-[var(--text-muted,#718096)]">
              <span>Наименование инвентаря</span>
              <span>Код</span>
              <span>Количество</span>
              <span>Статус исправности</span>
              <span className="text-right" />
            </div>

            {selectedEquipmentItems.length === 0 ? (
              <p className="px-4 py-6 text-center text-[13px] text-[var(--text-muted,#718096)]">
                Инвентарь не выбран. Нажмите «Добавить инвентарь», чтобы
                закрепить оборудование.
              </p>
            ) : (
              selectedEquipmentItems.map((item, idx) => (
                <div
                  key={item.id}
                  className={
                    idx < selectedEquipmentItems.length - 1
                      ? "grid grid-cols-[1fr_140px_120px_140px_48px] items-center gap-4 border-b border-[var(--border-subtle,#ebe8df)] px-4 py-3 text-[13px]"
                      : "grid grid-cols-[1fr_140px_120px_140px_48px] items-center gap-4 px-4 py-3 text-[13px]"
                  }
                >
                  <span className="font-medium text-[var(--text-primary,#1a202c)]">
                    {item.name}
                  </span>
                  <span className="text-[var(--text-secondary,#4a5568)]">
                    {item.code}
                  </span>
                  <div>
                    <Input
                      type="number"
                      min={1}
                      max={999}
                      value={String(item.quantity)}
                      onChange={(e) => {
                        const qty = Math.max(1, Number(e.target.value) || 1);
                        setSelectedEquipment((prev) =>
                          prev.map((entry) =>
                            entry.equipment_type === item.id
                              ? { ...entry, quantity: qty }
                              : entry,
                          ),
                        );
                      }}
                      containerClassName="w-[90px]"
                    />
                  </div>
                  <div>
                    <StatusBadge status="active" label="Исправно" />
                  </div>
                  <div className="flex justify-end">
                    <IconButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Удалить ${item.name}`}
                      onClick={() =>
                        setSelectedEquipment((prev) =>
                          prev.filter((entry) => entry.equipment_type !== item.id),
                        )
                      }
                    >
                      <X className="size-4" />
                    </IconButton>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {errorMsg && (
          <p className="text-[13px] text-[var(--status-canceled-fg,#c0392b)]">
            {errorMsg}
          </p>
        )}

        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => navigate("/classrooms")}
          >
            Отмена
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={createMutation.isPending}
          >
            Создать кабинет
          </Button>
        </div>
      </form>

      <ClassroomEquipmentSelectModal
        open={equipmentModalOpen}
        onOpenChange={setEquipmentModalOpen}
        equipmentOptions={equipmentOptions}
        initialItems={selectedEquipment}
        onConfirm={(items) => {
          setSelectedEquipment(items);
          setEquipmentModalOpen(false);
        }}
      />
    </section>
  );
}
