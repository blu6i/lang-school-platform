import { AlertTriangle, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  formatLessonTitle,
  type ScheduleOverviewLesson,
} from "@lang-school/shared";

export interface ScheduleLessonInfoModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lesson: ScheduleOverviewLesson | null;
  canManage: boolean;
  onCancelLesson: (lesson: ScheduleOverviewLesson) => void;
  onRescheduleLesson: (lesson: ScheduleOverviewLesson) => void;
  onRestoreLesson: (lesson: ScheduleOverviewLesson) => void;
}

/** Модальное окно просмотра информации об уроке согласно макету 602:927. */
export function ScheduleLessonInfoModal({
  open,
  onOpenChange,
  lesson,
  canManage,
  onCancelLesson,
  onRescheduleLesson,
  onRestoreLesson,
}: ScheduleLessonInfoModalProps) {
  if (!lesson) return null;

  const levelDisplay =
    lesson.level_code && lesson.level_name
      ? `${lesson.level_code} (${lesson.level_name})`
      : lesson.level_code || lesson.level_name || "—";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[500px]">
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Информация об уроке</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] px-4 py-3">
              <span className="text-[12px] text-[#718096]">Учебная группа</span>
              <Link
                to={`/groups/${lesson.group_id}`}
                onClick={() => onOpenChange(false)}
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#2d5a4c] hover:underline"
              >
                <span>{lesson.group_code || lesson.group_name}</span>
                <ArrowRight className="size-3.5 shrink-0" />
              </Link>
            </div>

            <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] px-4 py-3">
              <span className="text-[12px] text-[#718096]">Аудитория</span>
              {lesson.classroom_id ? (
                <Link
                  to={`/classrooms/${lesson.classroom_id}`}
                  onClick={() => onOpenChange(false)}
                  className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#2d5a4c] hover:underline"
                >
                  <span>{lesson.classroom_name || "—"}</span>
                  <ArrowRight className="size-3.5 shrink-0" />
                </Link>
              ) : (
                <span className="text-[14px] font-semibold text-[#718096]">
                  —
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] px-4 py-3">
            <span className="text-[12px] text-[#718096]">Преподаватель</span>
            {lesson.teacher_id ? (
              <Link
                to={`/teachers/${lesson.teacher_id}`}
                onClick={() => onOpenChange(false)}
                className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#2d5a4c] hover:underline"
              >
                <span>{lesson.teacher_name || "—"}</span>
                <ArrowRight className="size-3.5 shrink-0" />
              </Link>
            ) : (
              <span className="text-[14px] font-semibold text-[#718096]">
                —
              </span>
            )}
          </div>

          <div className="space-y-3 rounded-[10px] border border-[#ebe8df] bg-[#faf9f5] p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[#718096]">Язык</span>
                <span className="text-[14px] font-semibold text-[#1a202c]">
                  {lesson.language_name || "—"}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] text-[#718096]">Уровень</span>
                <span className="text-[14px] font-semibold text-[#1a202c]">
                  {levelDisplay}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[12px] text-[#718096]">Название урока</span>
              <span className="text-[14px] font-normal text-[#1a202c]">
                {formatLessonTitle(
                  lesson.lesson_number,
                  lesson.topic || "Без темы",
                )}
              </span>
            </div>
          </div>

          {lesson.is_order_violated && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[#d69e2e]/60 bg-[#fefcbf]/50 px-3.5 py-2.5 text-[12px] text-[#975a16]">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[#b7791f]" />
              <span>
                Нарушен порядок уроков: занятие запланировано не в
                хронологическом порядке программы.
              </span>
            </div>
          )}

          {canManage && !lesson.group_archived && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {lesson.status === "planned" && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    className="border-[#f5c6cb] bg-[#fdf2f2] text-[#c0392b] hover:bg-[#fbe4e4]"
                    onClick={() => {
                      onOpenChange(false);
                      onCancelLesson(lesson);
                    }}
                  >
                    Отмена занятия
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      onOpenChange(false);
                      onRescheduleLesson(lesson);
                    }}
                  >
                    Перенос
                  </Button>
                </>
              )}
              {lesson.status === "canceled" && (
                <>
                  <Button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      onRestoreLesson(lesson);
                    }}
                  >
                    Восстановить в слот
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      onOpenChange(false);
                      onRescheduleLesson(lesson);
                    }}
                  >
                    Перенести и восстановить
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
