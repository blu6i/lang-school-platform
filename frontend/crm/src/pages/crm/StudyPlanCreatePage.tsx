import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
} from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Button,
  CollapseToggleButton,
  ConfirmDialog,
  createStudyPlan,
  EquipmentPickerModal,
  extractApiError,
  getStudyPlanById,
  Input,
  padTwo,
  type StudyPlanCreatePayload,
  Textarea,
  useDictionaries,
  useToast,
} from "@lang-school/shared";

interface DraftLink {
  id: string;
  title: string;
  url: string;
}

interface DraftTaskItem {
  id: string;
  title: string;
  description: string;
  links: DraftLink[];
}

interface DraftLesson {
  id: string;
  topic: string;
  description: string;
  collapsed: boolean;
  links: DraftLink[];
  homeworks: DraftTaskItem[];
  checkpoints: DraftTaskItem[];
}

/** Генерирует временный уникальный идентификатор для черновых элементов учебного плана. */
function makeUid(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Создаёт пустой черновик урока учебного плана. */
function createEmptyLesson(): DraftLesson {
  return {
    id: makeUid(),
    topic: "",
    description: "",
    collapsed: false,
    links: [],
    homeworks: [],
    checkpoints: [],
  };
}

/** Создаёт пустой черновик ссылки на материал. */
function createEmptyLink(): DraftLink {
  return { id: makeUid(), title: "", url: "" };
}

/** Создаёт пустой черновик задания или контрольной точки урока. */
function createEmptyTask(): DraftTaskItem {
  return { id: makeUid(), title: "", description: "", links: [] };
}

/**
 * Проверяет, является ли строка корректным URL с протоколом http или https.
 *
 * @param raw Проверяемая строка URL.
 */
function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Страница создания нового учебного плана с конструктором программы уроков и заданий. */
export function StudyPlanCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { languages, levels, ageCategories, classroomEquipment } =
    useDictionaries();

  const copyFromRaw = searchParams.get("copyFrom");
  const copyFromId = copyFromRaw ? Number(copyFromRaw) : NaN;
  const isCopyMode = Number.isFinite(copyFromId) && copyFromId > 0;
  const prefilledFromIdRef = React.useRef<number | null>(null);

  const sourcePlanQuery = useQuery({
    queryKey: ["education", "study-plans", "detail", copyFromId],
    queryFn: () => getStudyPlanById(copyFromId),
    enabled: isCopyMode,
  });

  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [languageId, setLanguageId] = React.useState("");
  const [levelId, setLevelId] = React.useState("");
  const [ageCategoryId, setAgeCategoryId] = React.useState("");
  const [maxStudents, setMaxStudents] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [selectedEquipmentIds, setSelectedEquipmentIds] = React.useState<
    number[]
  >([]);
  const [lessons, setLessons] = React.useState<DraftLesson[]>(() => [
    createEmptyLesson(),
  ]);

  const [equipmentModalOpen, setEquipmentModalOpen] = React.useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false);
  const [createConfirmOpen, setCreateConfirmOpen] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const lessonRefs = React.useRef<Record<string, HTMLDivElement | null>>({});
  const [pendingScrollLessonId, setPendingScrollLessonId] = React.useState<
    string | null
  >(null);

  React.useEffect(() => {
    if (!pendingScrollLessonId) return;
    const el = lessonRefs.current[pendingScrollLessonId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setPendingScrollLessonId(null);
    }
  }, [lessons, pendingScrollLessonId]);

  const handleAddLesson = () => {
    const nextLesson = createEmptyLesson();
    setLessons((prev) => [...prev, nextLesson]);
    setPendingScrollLessonId(nextLesson.id);
  };

  // Предзаполняем конструктор данными родительского плана при открытии в режиме копирования
  React.useEffect(() => {
    const src = sourcePlanQuery.data;
    if (!isCopyMode || !src || prefilledFromIdRef.current === src.id) return;
    prefilledFromIdRef.current = src.id;

    const nameSuffix = " (копия)";
    const codeSuffix = "-copy";
    setName(`${src.name.slice(0, 255 - nameSuffix.length)}${nameSuffix}`);
    setCode(`${src.code.slice(0, 64 - codeSuffix.length)}${codeSuffix}`);
    setLanguageId(String(src.language));
    setLevelId(String(src.level));
    setAgeCategoryId(String(src.age_category));
    setMaxStudents(src.max_students !== null ? String(src.max_students) : "");
    setDescription(src.description ?? "");
    setSelectedEquipmentIds(src.equipment.map((eq) => eq.equipment_type));
    setLessons(
      src.lessons.length > 0
        ? src.lessons.map((lesson, idx) => ({
            id: makeUid(),
            topic: lesson.topic,
            description: lesson.description ?? "",
            collapsed: idx > 0,
            links: lesson.links.map((l) => ({
              id: makeUid(),
              title: l.title,
              url: l.url,
            })),
            homeworks: lesson.homeworks.map((hw) => ({
              id: makeUid(),
              title: hw.title,
              description: hw.description ?? "",
              links: hw.links.map((l) => ({
                id: makeUid(),
                title: l.title,
                url: l.url,
              })),
            })),
            checkpoints: lesson.checkpoints.map((cp) => ({
              id: makeUid(),
              title: cp.title,
              description: cp.description ?? "",
              links: cp.links.map((l) => ({
                id: makeUid(),
                title: l.title,
                url: l.url,
              })),
            })),
          }))
        : [createEmptyLesson()],
    );
  }, [isCopyMode, sourcePlanQuery.data]);

  const equipmentOptions = classroomEquipment.data ?? [];
  const selectedEquipmentItems = React.useMemo(() => {
    const byId = new Map(equipmentOptions.map((item) => [item.id, item]));
    return selectedEquipmentIds
      .map((id) => byId.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [equipmentOptions, selectedEquipmentIds]);

  const createMutation = useMutation({
    mutationFn: (payload: StudyPlanCreatePayload) => createStudyPlan(payload),
    onSuccess: (created) => {
      toast.success("Учебный план создан.");
      setCreateConfirmOpen(false);
      void queryClient.invalidateQueries({
        queryKey: ["education", "study-plans"],
      });
      navigate(`/study-plans/${created.id}`);
    },
    onError: (err) => {
      setCreateConfirmOpen(false);
      const message = extractApiError(err, "Не удалось создать учебный план.");
      setErrorMsg(message);
      toast.error(message);
    },
  });

  const buildAndValidatePayload = (): StudyPlanCreatePayload | null => {
    const trimmedName = name.trim();
    const trimmedCode = code.trim();

    if (!trimmedName) {
      setErrorMsg("Укажите название учебного плана.");
      return null;
    }
    if (trimmedName.length > 255) {
      setErrorMsg("Название учебного плана не должно превышать 255 символов.");
      return null;
    }
    if (!trimmedCode) {
      setErrorMsg("Укажите кодовое название учебного плана.");
      return null;
    }
    if (trimmedCode.length > 64) {
      setErrorMsg("Кодовое название не должно превышать 64 символа.");
      return null;
    }
    if (!languageId) {
      setErrorMsg("Выберите язык.");
      return null;
    }
    if (!levelId) {
      setErrorMsg("Выберите уровень.");
      return null;
    }
    if (!ageCategoryId) {
      setErrorMsg("Выберите возрастную группу.");
      return null;
    }

    let parsedMaxStudents: number | null = null;
    if (maxStudents.trim()) {
      const num = Number(maxStudents.trim());
      if (!Number.isInteger(num) || num < 1 || num > 32767) {
        setErrorMsg(
          "Макс. учащихся должно быть целым числом от 1 до 32767.",
        );
        return null;
      }
      parsedMaxStudents = num;
    }

    for (let i = 0; i < lessons.length; i += 1) {
      const lesson = lessons[i];
      const lessonLabel = `Урок № ${padTwo(i + 1)}`;
      if (!lesson.topic.trim()) {
        setErrorMsg(`${lessonLabel}: укажите тему урока.`);
        return null;
      }
      if (lesson.topic.trim().length > 255) {
        setErrorMsg(`${lessonLabel}: тема урока не должна превышать 255 символов.`);
        return null;
      }

      for (let j = 0; j < lesson.links.length; j += 1) {
        const link = lesson.links[j];
        if (!link.title.trim()) {
          setErrorMsg(`${lessonLabel}: укажите название ссылки на материал № ${j + 1}.`);
          return null;
        }
        if (!link.url.trim() || !isValidHttpUrl(link.url.trim())) {
          setErrorMsg(
            `${lessonLabel}: укажите корректный URL (http:// или https://) для ссылки № ${j + 1}.`,
          );
          return null;
        }
      }

      for (let j = 0; j < lesson.homeworks.length; j += 1) {
        const hw = lesson.homeworks[j];
        if (!hw.title.trim()) {
          setErrorMsg(`${lessonLabel}: укажите название домашнего задания № ${j + 1}.`);
          return null;
        }
        for (let k = 0; k < hw.links.length; k += 1) {
          const link = hw.links[k];
          if (!link.title.trim()) {
            setErrorMsg(
              `${lessonLabel}, ДЗ № ${j + 1}: укажите название ссылки № ${k + 1}.`,
            );
            return null;
          }
          if (!link.url.trim() || !isValidHttpUrl(link.url.trim())) {
            setErrorMsg(
              `${lessonLabel}, ДЗ № ${j + 1}: укажите корректный URL для ссылки № ${k + 1}.`,
            );
            return null;
          }
        }
      }

      for (let j = 0; j < lesson.checkpoints.length; j += 1) {
        const cp = lesson.checkpoints[j];
        if (!cp.title.trim()) {
          setErrorMsg(`${lessonLabel}: укажите название контрольной точки № ${j + 1}.`);
          return null;
        }
        for (let k = 0; k < cp.links.length; k += 1) {
          const link = cp.links[k];
          if (!link.title.trim()) {
            setErrorMsg(
              `${lessonLabel}, контрольная точка № ${j + 1}: укажите название ссылки № ${k + 1}.`,
            );
            return null;
          }
          if (!link.url.trim() || !isValidHttpUrl(link.url.trim())) {
            setErrorMsg(
              `${lessonLabel}, контрольная точка № ${j + 1}: укажите корректный URL для ссылки № ${k + 1}.`,
            );
            return null;
          }
        }
      }
    }

    setErrorMsg(null);
    return {
      name: trimmedName,
      code: trimmedCode,
      language: Number(languageId),
      level: Number(levelId),
      age_category: Number(ageCategoryId),
      max_students: parsedMaxStudents,
      description: description.trim(),
      equipment_ids: selectedEquipmentIds,
      lessons: lessons.map((lesson) => ({
        topic: lesson.topic.trim(),
        description: lesson.description.trim(),
        links: lesson.links.map((link) => ({
          title: link.title.trim(),
          url: link.url.trim(),
        })),
        homeworks: lesson.homeworks.map((hw) => ({
          title: hw.title.trim(),
          description: hw.description.trim(),
          links: hw.links.map((link) => ({
            title: link.title.trim(),
            url: link.url.trim(),
          })),
        })),
        checkpoints: lesson.checkpoints.map((cp) => ({
          title: cp.title.trim(),
          description: cp.description.trim(),
          links: cp.links.map((link) => ({
            title: link.title.trim(),
            url: link.url.trim(),
          })),
        })),
      })),
    };
  };

  const handleOpenCreateConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = buildAndValidatePayload();
    if (!payload) return;
    setCreateConfirmOpen(true);
  };

  const handleConfirmCreate = () => {
    const payload = buildAndValidatePayload();
    if (!payload) {
      setCreateConfirmOpen(false);
      return;
    }
    createMutation.mutate(payload);
  };

  const updateLesson = (
    lessonId: string,
    updater: (lesson: DraftLesson) => DraftLesson,
  ) => {
    setLessons((prev) =>
      prev.map((item) => (item.id === lessonId ? updater(item) : item)),
    );
  };

  const moveLesson = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= lessons.length) return;
    setLessons((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeLesson = (lessonId: string) => {
    setLessons((prev) => prev.filter((item) => item.id !== lessonId));
  };

  if (isCopyMode && sourcePlanQuery.isLoading) {
    return (
      <section className="rounded-[16px] border border-[#ebe8df] bg-white p-8 text-center text-[14px] text-[#737875]">
        Загрузка данных родительского учебного плана...
      </section>
    );
  }

  if (isCopyMode && (sourcePlanQuery.isError || !sourcePlanQuery.data)) {
    return (
      <section className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white p-8 text-center">
        <p className="text-[14px] text-[#c0392b]">
          Не удалось загрузить родительский учебный план для копирования.
        </p>
        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={() => navigate("/study-plans")}
        >
          К списку учебных планов
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/study-plans"
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#737875] transition-colors hover:text-[#1c211f]"
        >
          <ArrowLeft className="size-4" />
          Учебные планы
        </Link>
        <span className="text-[14px] text-[#a6a8a6]">/</span>
        <h1 className="text-[24px] font-bold text-[#1c211f]">
          {isCopyMode
            ? "Создание копии учебного плана"
            : "Создание учебного плана"}
        </h1>
        {isCopyMode && sourcePlanQuery.data && (
          <span className="text-[13px] text-[#737875]">
            · на основе «{sourcePlanQuery.data.name}»
          </span>
        )}
      </div>

      <form onSubmit={handleOpenCreateConfirm} className="space-y-5">
        {/* 1. Базовая информация */}
        <div className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white px-6 py-5">
          <h2 className="text-[16px] font-semibold text-[#1c211f]">
            1. Базовая информация и параметры программы
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Название учебного плана"
              required
              maxLength={255}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Английский — Уровень 1"
            />
            <Input
              label="Кодовое название"
              required
              maxLength={64}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="UP-ENG-LVL1-18"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <Input
              fieldType="select"
              label="Язык"
              required
              value={languageId}
              onChange={(e) => setLanguageId(e.target.value)}
              placeholder="Выберите язык"
              options={(languages.data ?? [])
                .filter((item) => item.is_active)
                .map((lang) => ({
                  value: String(lang.id),
                  label: lang.name,
                }))}
            />
            <Input
              fieldType="select"
              label="Уровень"
              required
              value={levelId}
              onChange={(e) => setLevelId(e.target.value)}
              placeholder="Выберите уровень"
              options={(levels.data ?? [])
                .filter((item) => item.is_active)
                .map((lvl) => ({
                  value: String(lvl.id),
                  label: `${lvl.name} (${lvl.code})`,
                }))}
            />
            <Input
              fieldType="select"
              label="Возрастная группа"
              required
              value={ageCategoryId}
              onChange={(e) => setAgeCategoryId(e.target.value)}
              placeholder="Выберите возрастную группу"
              options={(ageCategories.data ?? [])
                .filter((item) => item.is_active)
                .map((cat) => ({
                  value: String(cat.id),
                  label: `${cat.name} (${cat.age_from}–${cat.age_to})`,
                }))}
            />
            <Input
              label="Макс. учащихся"
              type="number"
              min={1}
              max={32767}
              value={maxStudents}
              onChange={(e) => setMaxStudents(e.target.value)}
              placeholder="Например, 12"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-[#383d3b]">
              Описание учебного плана
            </label>
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Краткое описание целей программы, методических материалов и ожидаемых результатов..."
            />
          </div>

          {/* Требования к оснащённости */}
          <div className="space-y-2.5 rounded-[10px] border border-[#ebe8df] bg-[#fbfaf7] px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#1c211f]">
                Требования к оснащённости учебного кабинета
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leadingIcon={<Plus className="size-3.5" />}
                onClick={() => setEquipmentModalOpen(true)}
              >
                Добавить оборудование
              </Button>
            </div>

            {selectedEquipmentItems.length === 0 ? (
              <p className="rounded-[8px] border border-dashed border-[#d9d5ca] bg-white px-3 py-4 text-center text-[13px] text-[#737875]">
                Оборудование не выбрано. Нажмите «Добавить оборудование», чтобы
                указать требования к аудитории.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedEquipmentItems.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-[8px] border border-[#ebe8df] bg-white px-3 py-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[12px] font-semibold text-[#737875]">
                        {padTwo(idx + 1)}
                      </span>
                      <span className="truncate text-[13px] font-medium text-[#1c211f]">
                        {item.name}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="tertiary"
                      size="sm"
                      onClick={() =>
                        setSelectedEquipmentIds((prev) =>
                          prev.filter((id) => id !== item.id),
                        )
                      }
                    >
                      Удалить
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-[#737875]">
              Добавлено {selectedEquipmentItems.length} ед. оснащения. Аудитории
              с неполным комплектом будут исключены из авто-подбора.
            </p>
          </div>
        </div>

        {/* 2. Поурочный конструктор */}
        <div className="space-y-4 rounded-[16px] border border-[#ebe8df] bg-white px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-semibold text-[#1c211f]">
              2. Поурочный конструктор
            </h2>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leadingIcon={<Plus className="size-3.5" />}
              onClick={handleAddLesson}
            >
              Добавить урок
            </Button>
          </div>

          {lessons.length === 0 ? (
            <p className="rounded-[10px] border border-dashed border-[#d9d5ca] bg-[#fcfbf9] px-4 py-6 text-center text-[13px] text-[#737875]">
              Уроки не добавлены. Нажмите «Добавить урок», чтобы сформировать
              поурочный план.
            </p>
          ) : (
            <div className="space-y-4">
              {lessons.map((lesson, lessonIndex) => (
                <div
                  key={lesson.id}
                  ref={(el) => {
                    lessonRefs.current[lesson.id] = el;
                  }}
                  className="flex items-stretch gap-2"
                >
                  {/* Shift Up / Down Controls */}
                  <div className="flex w-8 shrink-0 flex-col gap-1">
                    <button
                      type="button"
                      disabled={lessonIndex === 0}
                      aria-label={`Переместить урок ${lessonIndex + 1} вверх`}
                      onClick={() => moveLesson(lessonIndex, -1)}
                      className="flex flex-1 items-center justify-center rounded-[8px] border border-[#ebe8df] bg-[#f7f5f0] text-[#4a5568] transition-colors hover:bg-[#ebe8df] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronUp className="size-4" />
                    </button>
                    <button
                      type="button"
                      disabled={lessonIndex === lessons.length - 1}
                      aria-label={`Переместить урок ${lessonIndex + 1} вниз`}
                      onClick={() => moveLesson(lessonIndex, 1)}
                      className="flex flex-1 items-center justify-center rounded-[8px] border border-[#ebe8df] bg-[#f7f5f0] text-[#4a5568] transition-colors hover:bg-[#ebe8df] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronDown className="size-4" />
                    </button>
                  </div>

                  {/* Lesson Card */}
                  <div className="min-w-0 flex-1 space-y-3.5 rounded-[12px] border border-[#ebe8df] bg-[#fcfbf9] px-4 py-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="shrink-0 whitespace-nowrap text-[14px] font-semibold text-[#1c211f]">
                          Урок № {padTwo(lessonIndex + 1)}
                        </span>
                        {lesson.collapsed && lesson.topic.trim() && (
                          <span
                            className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[13px] text-[#737875] [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)]"
                            title={lesson.topic.trim()}
                          >
                            · {lesson.topic.trim()}
                          </span>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-[50px]">
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => removeLesson(lesson.id)}
                        >
                          Удалить
                        </Button>
                        <CollapseToggleButton
                          collapsed={lesson.collapsed}
                          onClick={() =>
                            updateLesson(lesson.id, (prev) => ({
                              ...prev,
                              collapsed: !prev.collapsed,
                            }))
                          }
                        />
                      </div>
                    </div>

                    {!lesson.collapsed && (
                      <div className="space-y-4 pt-1">
                        {/* 2.2 Информация об уроке */}
                        <div className="space-y-3">
                          <p className="text-[13px] font-semibold text-[#2d5a4c]">
                            1. Информация об уроке
                          </p>
                          <Input
                            label="Тема / Название урока"
                            required
                            maxLength={255}
                            value={lesson.topic}
                            onChange={(e) =>
                              updateLesson(lesson.id, (prev) => ({
                                ...prev,
                                topic: e.target.value,
                              }))
                            }
                            placeholder="Вводное занятие: знакомство и диагностика"
                          />
                          <div className="flex flex-col gap-1.5">
                            <label className="text-[13px] font-medium text-[#383d3b]">
                              План занятия (описание урока)
                            </label>
                            <Textarea
                              rows={2}
                              value={lesson.description}
                              onChange={(e) =>
                                updateLesson(lesson.id, (prev) => ({
                                  ...prev,
                                  description: e.target.value,
                                }))
                              }
                              placeholder="Описание целей и структуры урока..."
                            />
                          </div>

                          {/* Ссылки на материал */}
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-medium text-[#737875]">
                                Ссылки на материал
                              </span>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                leadingIcon={<Plus className="size-3.5" />}
                                onClick={() =>
                                  updateLesson(lesson.id, (prev) => ({
                                    ...prev,
                                    links: [...prev.links, createEmptyLink()],
                                  }))
                                }
                              >
                                Добавить ссылку
                              </Button>
                            </div>

                            {lesson.links.map((link) => (
                              <div
                                key={link.id}
                                className="flex flex-col gap-2 sm:flex-row sm:items-end"
                              >
                                <div className="flex-1">
                                  <Input
                                    label="Название ссылки"
                                    required
                                    maxLength={255}
                                    value={link.title}
                                    onChange={(e) =>
                                      updateLesson(lesson.id, (prev) => ({
                                        ...prev,
                                        links: prev.links.map((entry) =>
                                          entry.id === link.id
                                            ? { ...entry, title: e.target.value }
                                            : entry,
                                        ),
                                      }))
                                    }
                                    placeholder="Диагностический тест B1"
                                  />
                                </div>
                                <div className="flex-1">
                                  <Input
                                    label="Ссылка"
                                    required
                                    maxLength={2048}
                                    value={link.url}
                                    onChange={(e) =>
                                      updateLesson(lesson.id, (prev) => ({
                                        ...prev,
                                        links: prev.links.map((entry) =>
                                          entry.id === link.id
                                            ? { ...entry, url: e.target.value }
                                            : entry,
                                        ),
                                      }))
                                    }
                                    placeholder="https://example.com/material.pdf"
                                  />
                                </div>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="md"
                                  aria-label="Удалить ссылку"
                                  className="text-[#c0392b] hover:bg-[#fdf0ed]"
                                  onClick={() =>
                                    updateLesson(lesson.id, (prev) => ({
                                      ...prev,
                                      links: prev.links.filter(
                                        (entry) => entry.id !== link.id,
                                      ),
                                    }))
                                  }
                                >
                                  <Trash2 className="size-4" />
                                </Button>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* 2.3 Домашние задания */}
                        <div className="space-y-2.5 border-t border-[#ebe8df] pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#2d5a4c]">
                              2. Домашнее задание
                            </span>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              leadingIcon={<Plus className="size-3.5" />}
                              onClick={() =>
                                updateLesson(lesson.id, (prev) => ({
                                  ...prev,
                                  homeworks: [
                                    ...prev.homeworks,
                                    createEmptyTask(),
                                  ],
                                }))
                              }
                            >
                              Добавить домашнее задание
                            </Button>
                          </div>

                          {lesson.homeworks.map((hw, hwIdx) => (
                            <div
                              key={hw.id}
                              className="space-y-2.5 rounded-[10px] border border-[#ebe8df] bg-white p-3.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-semibold text-[#1c211f]">
                                  Домашнее задание № {hwIdx + 1}
                                </span>
                                <Button
                                  type="button"
                                  variant="danger"
                                  size="sm"
                                  onClick={() =>
                                    updateLesson(lesson.id, (prev) => ({
                                      ...prev,
                                      homeworks: prev.homeworks.filter(
                                        (entry) => entry.id !== hw.id,
                                      ),
                                    }))
                                  }
                                >
                                  Удалить
                                </Button>
                              </div>

                              <Input
                                label="Название задачи"
                                required
                                maxLength={255}
                                value={hw.title}
                                onChange={(e) =>
                                  updateLesson(lesson.id, (prev) => ({
                                    ...prev,
                                    homeworks: prev.homeworks.map((entry) =>
                                      entry.id === hw.id
                                        ? { ...entry, title: e.target.value }
                                        : entry,
                                    ),
                                  }))
                                }
                                placeholder="Грамматический практикум Present Simple"
                              />

                              <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] font-medium text-[#383d3b]">
                                  Описание к задаче
                                </label>
                                <Textarea
                                  rows={2}
                                  value={hw.description}
                                  onChange={(e) =>
                                    updateLesson(lesson.id, (prev) => ({
                                      ...prev,
                                      homeworks: prev.homeworks.map((entry) =>
                                        entry.id === hw.id
                                          ? {
                                              ...entry,
                                              description: e.target.value,
                                            }
                                          : entry,
                                      ),
                                    }))
                                  }
                                  placeholder="Выполнить упражнения 1–4 в рабочей тетради..."
                                />
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[12px] font-medium text-[#737875]">
                                    Ссылки
                                  </span>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    leadingIcon={<Plus className="size-3.5" />}
                                    onClick={() =>
                                      updateLesson(lesson.id, (prev) => ({
                                        ...prev,
                                        homeworks: prev.homeworks.map((entry) =>
                                          entry.id === hw.id
                                            ? {
                                                ...entry,
                                                links: [
                                                  ...entry.links,
                                                  createEmptyLink(),
                                                ],
                                              }
                                            : entry,
                                        ),
                                      }))
                                    }
                                  >
                                    Добавить ссылку
                                  </Button>
                                </div>

                                {hw.links.map((link) => (
                                  <div
                                    key={link.id}
                                    className="flex flex-col gap-2 sm:flex-row sm:items-end"
                                  >
                                    <div className="flex-1">
                                      <Input
                                        label="Название ссылки"
                                        required
                                        maxLength={255}
                                        value={link.title}
                                        onChange={(e) =>
                                          updateLesson(lesson.id, (prev) => ({
                                            ...prev,
                                            homeworks: prev.homeworks.map(
                                              (entry) =>
                                                entry.id === hw.id
                                                  ? {
                                                      ...entry,
                                                      links: entry.links.map(
                                                        (l) =>
                                                          l.id === link.id
                                                            ? {
                                                                ...l,
                                                                title:
                                                                  e.target.value,
                                                              }
                                                            : l,
                                                      ),
                                                    }
                                                  : entry,
                                            ),
                                          }))
                                        }
                                        placeholder="Рабочая тетрадь (стр. 12–14)"
                                      />
                                    </div>
                                    <div className="flex-1">
                                      <Input
                                        label="Ссылка"
                                        required
                                        maxLength={2048}
                                        value={link.url}
                                        onChange={(e) =>
                                          updateLesson(lesson.id, (prev) => ({
                                            ...prev,
                                            homeworks: prev.homeworks.map(
                                              (entry) =>
                                                entry.id === hw.id
                                                  ? {
                                                      ...entry,
                                                      links: entry.links.map(
                                                        (l) =>
                                                          l.id === link.id
                                                            ? {
                                                                ...l,
                                                                url: e.target
                                                                  .value,
                                                              }
                                                            : l,
                                                      ),
                                                    }
                                                  : entry,
                                            ),
                                          }))
                                        }
                                        placeholder="https://example.com/hw.pdf"
                                      />
                                    </div>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="md"
                                      aria-label="Удалить ссылку"
                                      className="text-[#c0392b] hover:bg-[#fdf0ed]"
                                      onClick={() =>
                                        updateLesson(lesson.id, (prev) => ({
                                          ...prev,
                                          homeworks: prev.homeworks.map(
                                            (entry) =>
                                              entry.id === hw.id
                                                ? {
                                                    ...entry,
                                                    links: entry.links.filter(
                                                      (l) => l.id !== link.id,
                                                    ),
                                                  }
                                                : entry,
                                          ),
                                        }))
                                      }
                                    >
                                      <Trash2 className="size-4" />
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* 2.4 Контрольные точки */}
                        <div className="space-y-2.5 border-t border-[#ebe8df] pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#2d5a4c]">
                              3. Контрольные точки
                            </span>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              leadingIcon={<Plus className="size-3.5" />}
                              onClick={() =>
                                updateLesson(lesson.id, (prev) => ({
                                  ...prev,
                                  checkpoints: [
                                    ...prev.checkpoints,
                                    createEmptyTask(),
                                  ],
                                }))
                              }
                            >
                              Добавить контрольную точку
                            </Button>
                          </div>

                          {lesson.checkpoints.map((cp, cpIdx) => (
                            <div
                              key={cp.id}
                              className="space-y-2.5 rounded-[10px] border border-[#ebe8df] bg-white p-3.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-semibold text-[#1c211f]">
                                  Контрольная точка № {cpIdx + 1}
                                </span>
                                <Button
                                  type="button"
                                  variant="danger"
                                  size="sm"
                                  onClick={() =>
                                    updateLesson(lesson.id, (prev) => ({
                                      ...prev,
                                      checkpoints: prev.checkpoints.filter(
                                        (entry) => entry.id !== cp.id,
                                      ),
                                    }))
                                  }
                                >
                                  Удалить
                                </Button>
                              </div>

                              <Input
                                label="Название контрольной точки"
                                required
                                maxLength={255}
                                value={cp.title}
                                onChange={(e) =>
                                  updateLesson(lesson.id, (prev) => ({
                                    ...prev,
                                    checkpoints: prev.checkpoints.map((entry) =>
                                      entry.id === cp.id
                                        ? { ...entry, title: e.target.value }
                                        : entry,
                                    ),
                                  }))
                                }
                                placeholder="Входное лексико-грамматическое тестирование"
                              />

                              <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] font-medium text-[#383d3b]">
                                  Описание
                                </label>
                                <Textarea
                                  rows={2}
                                  value={cp.description}
                                  onChange={(e) =>
                                    updateLesson(lesson.id, (prev) => ({
                                      ...prev,
                                      checkpoints: prev.checkpoints.map(
                                        (entry) =>
                                          entry.id === cp.id
                                            ? {
                                                ...entry,
                                                description: e.target.value,
                                              }
                                            : entry,
                                      ),
                                    }))
                                  }
                                  placeholder="Критерии оценивания или формат контрольной точки..."
                                />
                              </div>

                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[12px] font-medium text-[#737875]">
                                    Ссылки
                                  </span>
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    leadingIcon={<Plus className="size-3.5" />}
                                    onClick={() =>
                                      updateLesson(lesson.id, (prev) => ({
                                        ...prev,
                                        checkpoints: prev.checkpoints.map(
                                          (entry) =>
                                            entry.id === cp.id
                                              ? {
                                                  ...entry,
                                                  links: [
                                                    ...entry.links,
                                                    createEmptyLink(),
                                                  ],
                                                }
                                              : entry,
                                        ),
                                      }))
                                    }
                                  >
                                    Добавить ссылку
                                  </Button>
                                </div>

                                {cp.links.map((link) => (
                                  <div
                                    key={link.id}
                                    className="flex flex-col gap-2 sm:flex-row sm:items-end"
                                  >
                                    <div className="flex-1">
                                      <Input
                                        label="Название ссылки"
                                        required
                                        maxLength={255}
                                        value={link.title}
                                        onChange={(e) =>
                                          updateLesson(lesson.id, (prev) => ({
                                            ...prev,
                                            checkpoints: prev.checkpoints.map(
                                              (entry) =>
                                                entry.id === cp.id
                                                  ? {
                                                      ...entry,
                                                      links: entry.links.map(
                                                        (l) =>
                                                          l.id === link.id
                                                            ? {
                                                                ...l,
                                                                title:
                                                                  e.target.value,
                                                              }
                                                            : l,
                                                      ),
                                                    }
                                                  : entry,
                                            ),
                                          }))
                                        }
                                        placeholder="Тест (вариант 1)"
                                      />
                                    </div>
                                    <div className="flex-1">
                                      <Input
                                        label="Ссылка"
                                        required
                                        maxLength={2048}
                                        value={link.url}
                                        onChange={(e) =>
                                          updateLesson(lesson.id, (prev) => ({
                                            ...prev,
                                            checkpoints: prev.checkpoints.map(
                                              (entry) =>
                                                entry.id === cp.id
                                                  ? {
                                                      ...entry,
                                                      links: entry.links.map(
                                                        (l) =>
                                                          l.id === link.id
                                                            ? {
                                                                ...l,
                                                                url: e.target
                                                                  .value,
                                                              }
                                                            : l,
                                                      ),
                                                    }
                                                  : entry,
                                            ),
                                          }))
                                        }
                                        placeholder="https://example.com/checkpoint.pdf"
                                      />
                                    </div>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="md"
                                      aria-label="Удалить ссылку"
                                      className="text-[#c0392b] hover:bg-[#fdf0ed]"
                                      onClick={() =>
                                        updateLesson(lesson.id, (prev) => ({
                                          ...prev,
                                          checkpoints: prev.checkpoints.map(
                                            (entry) =>
                                              entry.id === cp.id
                                                ? {
                                                    ...entry,
                                                    links: entry.links.filter(
                                                      (l) => l.id !== link.id,
                                                    ),
                                                  }
                                                : entry,
                                          ),
                                        }))
                                      }
                                    >
                                      <Trash2 className="size-4" />
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <div className="h-px flex-1 bg-[#ebe8df]" />
            <Button
              type="button"
              variant="secondary"
              size="md"
              leadingIcon={<Plus className="size-4" />}
              onClick={handleAddLesson}
            >
              Добавить урок
            </Button>
            <div className="h-px flex-1 bg-[#ebe8df]" />
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-[10px] border border-[#f5c2c0] bg-[#fdf0ed] px-4 py-3 text-[13px] font-medium text-[#c0392b]">
            {errorMsg}
          </div>
        )}

        {/* 3. Кнопки Отмена и Создать */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={createMutation.isPending}
            onClick={() => setCancelConfirmOpen(true)}
          >
            Отмена
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={createMutation.isPending}
          >
            Создать учебный план
          </Button>
        </div>
      </form>

      <EquipmentPickerModal
        open={equipmentModalOpen}
        onOpenChange={setEquipmentModalOpen}
        title="Требования к оснащённости кабинета"
        options={equipmentOptions}
        selectedIds={selectedEquipmentIds}
        onConfirm={setSelectedEquipmentIds}
      />

      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title="Отменить создание учебного плана?"
        description="Введённые данные и структура уроков не будут сохранены."
        confirmLabel="Да, отменить"
        cancelLabel="Продолжить заполнение"
        confirmVariant="danger"
        onConfirm={() => {
          setCancelConfirmOpen(false);
          navigate("/study-plans");
        }}
      />

      <ConfirmDialog
        open={createConfirmOpen}
        onOpenChange={setCreateConfirmOpen}
        title="Создать учебный план?"
        warningTitle="Редактирование после создания запрещено"
        warningDescription="После сохранения изменить параметры и состав уроков этого учебного плана будет невозможно. При необходимости вы сможете создать его копию."
        confirmLabel="Создать"
        cancelLabel="Отмена"
        confirmVariant="primary"
        loading={createMutation.isPending}
        onConfirm={handleConfirmCreate}
      />
    </section>
  );
}
