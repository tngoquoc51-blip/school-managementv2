export type Status = 'new' | 'contacted' | 'invited' | 'enrolled' | 'rejected';
export interface Adm {
    id: number; code: string; full_name: string; dob: string; gender: string; middle_school: string; parent_name: string; phone: string; email: string | null;
    track: string; note: string | null; status: Status; status_label: string; status_note: string | null; created_at: string; updated_at: string | null;
    priority: 'normal' | 'high' | 'urgent'; is_starred: boolean; assigned_to: string | null; source: string; source_label: string;
    score_math: number | null; score_lit: number | null; score_eng: number | null; bonus: number; score_total: number | null;
    interview_at: string | null; interview_result: 'pending' | 'pass' | 'fail' | null; interview_note: string | null;
    student_id: number | null; student_code: string | null; class_id: number | null; class_name: string | null; enrolled_at: string | null; enrolled_by: string | null;
    docs_count: number; docs_total: number; tasks_open: number; tasks_overdue: number; last_contact_at: string | null;
}
export interface AdmEvent { id: number; kind: string; kind_label: string; body: string; actor: string; created_at: string }
export interface AdmTask { id: number; title: string; due_at: string; done: boolean; done_at: string | null; done_by: string | null; created_by: string }
export interface AdmDoc { key: string; label: string; received: boolean; received_at: string | null; received_by: string | null; note: string | null }
export interface AdmDup { id: number; code: string; full_name: string; dob: string; phone: string; status: Status; status_label: string; created_at: string; same: 'phone' | 'name' }
export interface AdmDetail extends Adm { events: AdmEvent[]; tasks: AdmTask[]; docs: AdmDoc[]; duplicates: AdmDup[] }
export interface Paged { total: number; page: number; per_page: number; last_page: number }
export interface AdmList { items: Adm[]; meta: Paged }
export interface ClassOpt { id: number; name: string; year_label: string; capacity: number; filled: number }
export interface Meta {
    statuses: Record<string, string>; priorities: Record<string, string>; sources: Record<string, string>; docs: Record<string, string>; event_kinds: Record<string, string>;
    tracks: string[]; classes: ClassOpt[]; staff: string[]; schools: string[];
}
export interface Overview {
    total: number; by_status: Record<Status, number>; new_today: number; new_7d: number; new_prev_7d: number; conversion: number; avg_first_contact_hours: number | null;
    tasks: { overdue: number; due_today: number }; no_contact_24h: number;
    daily: { date: string; label: string; count: number }[]; tracks: { label: string; count: number }[]; schools: { label: string; count: number }[];
    sources: { key: string; label: string; count: number }[]; interviews: { id: number; code: string; full_name: string; interview_at: string }[];
    seats: { capacity: number; filled: number };
}
export interface TaskRow { id: number; admission_id: number; title: string; due_at: string; done: boolean; done_at: string | null; done_by: string | null; code: string; full_name: string; phone: string; status: Status; overdue: boolean }
export interface TaskList { items: TaskRow[]; meta: Paged }
export interface Template { id: number; title: string; status_hint: string | null; body: string }
export interface SyncPreview { cohorts: { year: number; students: number; synced: number; pending: number }[]; latest: number | null }