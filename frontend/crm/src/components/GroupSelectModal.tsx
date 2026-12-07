import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Filter, Search, X } from "lucide-react";

import {
  Button,
  cn,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FilterChip,
  FilterSelectDropdown,
  getStudyGroups,
  IconButton,
  Input,
  StatusBadge,
  type StudyGroupItem,
  useLanguages,
  useLevels,
} from "@lang-school/shared";

export interface GroupSelectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedGroupId?: number | null;
  ageCategory?: "adult" | "child";
  onSelect: (group: StudyGroupItem) => void;
}

/**
 * Модальное окно поиска и выбора учебной группы с фильтрацией по языкам и уровням.
 */
export function GroupSelectModal({
  open,
  onOpenChange,
  selectedGroupId,
  ageCategory,
  onSelect,
}: GroupSelectModalProps) {
  const languages = useLanguages();
  const levels = useLevels();

  const [search, setSearch] = React.useState("");
  const [selectedLanguages, setSelectedLanguages] = React.useState<string[]>([]);
  const [selectedLevels, setSelectedLevels] = React.useState<string[]>([]);
  const [showFilters, setShowFilters] = React.useState(false);
  const [draftGroup, setDraftGroup] = React.useState<StudyGroupItem | null>(
    null,
  );

  const groupsQuery = useQuery({
    queryKey: ["education", "groups", search, ageCategory],
    queryFn: () =>
      getStudyGroups({
        search: search.trim() || undefined,
        age_category: ageCategory,
      }),
    enabled: open,
  });

  const filteredGroups = React.useMemo(() => {
    const items = groupsQuery.data?.results ?? [];
    return items.filter((g) => {
      if (
        selectedLanguages.length > 0 &&
        !selectedLanguages.includes(String(g.language))
      ) {
        return false;
      }
      if (
        selectedLevels.length > 0 &&
        (!g.level || !selectedLevels.includes(String(g.level)))
      ) {
        return false;
      }
      return true;
    });
  }, [groupsQuery.data, selectedLanguages, selectedLevels]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[760px] rounded-[16px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] p-6">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0">
          <DialogTitle className="text-[18px] font-semibold text-[var(--text-primary,#1a202c)]">
            Выбор учебной группы
          </DialogTitle>
          <IconButton
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            aria-label="Закрыть"
            icon={<X className="size-4" />}
          />
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по коду группы или расписанию..."
                leadingIcon={
                  <Search className="size-4 text-[var(--text-muted,#718096)]" />
                }
              />
            </div>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setShowFilters((prev) => !prev)}
              leadingIcon={<Filter className="size-4" />}
            >
              Фильтры
            </Button>
          </div>

          {showFilters && (
            <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <p className="text-[12px] font-medium text-[var(--text-secondary,#4a5568)]">
                  Язык
                </p>
                <FilterSelectDropdown
                  className="w-full shadow-none"
                  selectAllLabel="Все языки"
                  options={(languages.data ?? []).map((l) => ({
                    value: String(l.id),
                    label: l.name,
                  }))}
                  selectedValues={selectedLanguages}
                  onChange={setSelectedLanguages}
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-[12px] font-medium text-[var(--text-secondary,#4a5568)]">
                  Уровень
                </p>
                <FilterSelectDropdown
                  className="w-full shadow-none"
                  selectAllLabel="Все уровни"
                  options={(levels.data ?? []).map((lv) => ({
                    value: String(lv.id),
                    label: `${lv.code} — ${lv.name}`,
                  }))}
                  selectedValues={selectedLevels}
                  onChange={setSelectedLevels}
                />
              </div>
            </div>
          )}

          {(selectedLanguages.length > 0 || selectedLevels.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {selectedLanguages.map((id) => {
                const lang = languages.data?.find((l) => String(l.id) === id);
                return (
                  <FilterChip
                    key={`lang-${id}`}
                    label="Язык"
                    value={lang?.name ?? id}
                    onRemove={() =>
                      setSelectedLanguages((prev) =>
                        prev.filter((item) => item !== id),
                      )
                    }
                  />
                );
              })}
              {selectedLevels.map((id) => {
                const lvl = levels.data?.find((l) => String(l.id) === id);
                return (
                  <FilterChip
                    key={`lvl-${id}`}
                    label="Уровень"
                    value={lvl?.code ?? id}
                    onRemove={() =>
                      setSelectedLevels((prev) =>
                        prev.filter((item) => item !== id),
                      )
                    }
                  />
                );
              })}
            </div>
          )}

          <div className="flex max-h-[380px] flex-col gap-2.5 overflow-y-auto pr-1">
            {groupsQuery.isLoading ? (
              <p className="py-8 text-center text-[14px] text-[var(--text-muted,#718096)]">
                Загрузка учебных групп...
              </p>
            ) : filteredGroups.length === 0 ? (
              <p className="py-8 text-center text-[14px] text-[var(--text-muted,#718096)]">
                Подходящие группы не найдены.
              </p>
            ) : (
              filteredGroups.map((group) => {
                const isSelected =
                  (draftGroup?.id ?? selectedGroupId) === group.id;
                const freeSpots = Math.max(
                  0,
                  group.capacity - group.enrolled_count,
                );
                const isFull = freeSpots === 0;
                const isArchived = group.lifecycle_status === "archived";
                const isCompleted = group.lifecycle_status === "completed";
                const isEnrollmentClosed = group.is_enrollment_open === false;
                const canEnroll =
                  !isFull && !isArchived && !isCompleted && !isEnrollmentClosed;

                return (
                  <button
                    key={group.id}
                    type="button"
                    disabled={!canEnroll}
                    onClick={() => {
                      if (canEnroll) setDraftGroup(group);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-4 rounded-[12px] border p-4 text-left transition-all",
                      !canEnroll
                        ? "cursor-not-allowed border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-subtle,#faf9f5)] opacity-60"
                        : isSelected
                          ? "cursor-pointer border-2 border-[var(--brand-primary,#2d5a4c)] bg-[var(--status-live-bg,#ebf5f0)]/40"
                          : "cursor-pointer border-[var(--border-subtle,#ebe8df)] bg-[var(--surface-card-base,white)] hover:bg-[var(--surface-hover,#f1efea)]/40",
                    )}
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-[6px] bg-[var(--surface-card-subtle,#faf9f5)] px-2 py-0.5 text-[12px] font-semibold text-[var(--text-primary,#1a202c)]">
                          {group.name}
                        </span>
                        {group.language_name && (
                          <span className="text-[14px] font-semibold text-[var(--text-primary,#1a202c)]">
                            {group.language_name}
                            {group.level_code ? ` ${group.level_code}` : ""}
                          </span>
                        )}
                        <StatusBadge
                          status={
                            isArchived
                              ? "archived"
                              : isCompleted
                                ? "completed"
                                : isFull || isEnrollmentClosed
                                  ? "error"
                                  : "open_set"
                          }
                          label={
                            isArchived
                              ? "В архиве"
                              : isCompleted
                                ? "Завершена"
                                : isFull
                                  ? "Мест нет"
                                  : isEnrollmentClosed
                                    ? "Набор закрыт"
                                    : "Набор открыт"
                          }
                        />
                      </div>
                      <p className="text-[13px] text-[var(--text-secondary,#4a5568)]">
                        Преподаватель: {group.teacher_name ?? "Не назначен"} ·
                        Аудитория: {group.classroom_name ?? "Не указана"}
                      </p>
                      <p className="text-[13px] text-[var(--text-muted,#718096)]">
                        Расписание: {group.schedule_summary || "Не задано"}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-[11px] text-[var(--text-muted,#718096)]">
                        Заполняемость
                      </p>
                      <p className="text-[15px] font-semibold text-[var(--text-primary,#1a202c)]">
                        {group.enrolled_count} / {group.capacity} мест
                      </p>
                      <p
                        className={cn(
                          "text-[12px]",
                          isFull
                            ? "text-[var(--status-canceled-fg,#c0392b)]"
                            : "text-[var(--status-live-fg,#1e6b4d)]",
                        )}
                      >
                        {isFull ? "Мест нет" : `Свободно ${freeSpots}`}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button
            variant="secondary"
            size="md"
            onClick={() => onOpenChange(false)}
          >
            Отмена
          </Button>
          <Button
            variant="primary"
            size="md"
            disabled={!draftGroup}
            onClick={() => {
              if (draftGroup) {
                onSelect(draftGroup);
                onOpenChange(false);
              }
            }}
          >
            Выбрать группу
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
