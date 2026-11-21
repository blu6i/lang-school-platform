export interface Lesson {
  id: number;
  group_id: number;
  classroom_id: number | null;
  starts_at: string;
  ends_at: string;
  topic: string;
}

export interface GradebookEntry {
  id: number;
  lesson_id: number;
  student_id: number;
  is_present: boolean;
  score: number | null;
  comment: string;
}
