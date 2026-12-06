/**
 * Форматирует заголовок урока по паттерну «Урок {N}. {Название}»,
 * не дублируя префикс, если тема уже начинается с номера урока.
 */
export function formatLessonTitle(
  lessonNumber: number | null | undefined,
  topic: string | null | undefined,
): string {
  const cleanTopic = (topic ?? "").trim();
  if (lessonNumber == null) {
    return cleanTopic || "Урок";
  }
  if (!cleanTopic) {
    return `Урок ${lessonNumber}`;
  }
  // Если тема уже начинается с «Урок <N>», не дублируем номер
  const prefixPattern = new RegExp(
    `^урок\\s*№?\\s*${lessonNumber}(?:\\b|\\s*[.:·-])`,
    "i",
  );
  if (prefixPattern.test(cleanTopic)) {
    return cleanTopic;
  }
  return `Урок ${lessonNumber}. ${cleanTopic}`;
}
