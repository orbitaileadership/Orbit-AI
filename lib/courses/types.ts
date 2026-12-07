export type CourseItem = { id?: string; title: string; kind: 'assignment' | 'exam' | 'topic'; due: string | null; weight: string; details: string; sourceId: string | null; status: 'todo' | 'doing' | 'done'; eventType?: 'assignment'|'quiz'|'midterm'|'final'|'lab'|'project'|'presentation'|'other'; folderId?: string };
export type CourseDraft = { name: string; term: string; instructor: string; schedule: string; officeHours: string; items: CourseItem[] };
export type Course = { id: string; name: string; instructions: string; course_data: CourseDraft | null; syllabus_id: string | null; updated_at: string; archived_at?: string | null };
export type CourseFile = { id: string; name: string; status: string; project_id: string | null; kind?: string; page_count?: number | null; retained_for_course?: boolean };
export type CourseChat = { id: string; title: string; project_id: string; provider: string; orbit_mode: boolean };
export type QuizSubmitIntent = { owner?: object; consumed?: boolean };
export type CourseLaunch = { course: Course; item?: CourseItem; prompt: string; provider: string; folder?: { id: string; name: string }; conversationId?: string; startQuiz?: boolean; submitQuiz?: QuizSubmitIntent };
