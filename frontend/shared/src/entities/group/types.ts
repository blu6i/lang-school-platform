export interface Curriculum {
  id: number;
  title: string;
  language_id: number;
  level_id: number;
  total_hours: number;
}

export interface Group {
  id: number;
  name: string;
  curriculum_id: number;
  teacher_id: number;
  classroom_id: number | null;
  study_format_id: number;
  start_date: string;
  end_date: string | null;
  max_students: number;
}
