export type Sem = '1' | '2' | 'year';
export type LevelKey = 'tot' | 'kha' | 'dat' | 'chua';
export type View = 'overview' | 'gradebook' | 'subjects' | 'alerts' | 'integrity' | 'logs';
export type Paged<T> = { data: T[]; current_page: number; last_page: number; total: number };

export interface ClassItem { id: number; name: string; grade: number; room: string | null; homeroom_name: string | null; is_mine: boolean }
export interface SubjectItem { id: number; code: string; name: string; assessed: boolean }
export interface Meta {
    year: { id: number; label: string }; years: { id: number; label: string }[]; classes: ClassItem[]; default_semester: number;
    me: { name: string; role: string; is_bgh: boolean; teacher_id: number | null; homeroom_class_id: number | null; can_write: boolean };
    subjects: SubjectItem[]; key_subject_ids: number[]; levels: Record<LevelKey, string>;
}

export interface Reason { code: string; sev: number; text: string }
export interface AlertItem {
    student_id: number; code: string; full_name: string; avg: number; level: LevelKey; rank: number | null; reasons: Reason[]; score: number;
    severity: 'high' | 'mid' | 'low'; plans_total: number; plans_open: number;
}
export interface OverviewData {
    class: { id: number; name: string; grade: number; homeroom_name: string | null }; period: string; semester: number | 'year';
    kpi: { students: number; evaluated: number; avg: number | null; prev_avg: number | null; grade_avg: number | null; school_avg: number | null; tot: number; kha: number; dat: number; chua: number; alerts: number; alerts_high: number; plans_open: number };
    ranking: { in_grade: number; grade_total: number; in_school: number; school_total: number };
    distribution: { level: LevelKey; label: string; count: number; pct: number; grade_pct: number; school_pct: number }[];
    subjects: { subject_id: number; name: string; code: string; avg: number; grade_avg: number | null; school_avg: number | null; below5_pct: number }[];
    trend: { label: string; year_id: number; semester: number; avg: number; n: number; school_avg: number | null }[];
    top: { id: number; full_name: string; avg: number; level: LevelKey }[];
    improved: { id: number; full_name: string; avg: number; prev: number; delta: number }[];
    declined: { id: number; full_name: string; avg: number; prev: number; delta: number }[];
    attention: AlertItem[];
    conduct: Record<string, number>; cross: Record<string, Record<string, number>>;
}
export interface Cell { tbm: number | null; assessment: string | null }
export interface GbRow { id: number; code: string; full_name: string; gender: string | null; cells: Record<string, Cell>; avg: number | null; level: LevelKey | null; rank: number | null; conduct: string | null; below5: number; below35: number }
export interface GradebookData { period: string; semester: number | 'year'; subjects: SubjectItem[]; class_avg: Record<string, number | null>; data: GbRow[] }
export interface SubjectStat {
    subject_id: number; name: string; code: string; assessed: boolean; teacher: string | null;
    avg?: number; grade_avg?: number | null; school_avg?: number | null; min?: number; max?: number; pass_rate?: number;
    buckets?: { lt35: number; b35_5: number; b5_65: number; b65_8: number; gte8: number };
    weakest?: { id: number; name: string; tbm: number }[]; strongest?: { id: number; name: string; tbm: number }[];
    pass?: number; fail?: number; fail_students?: { id: number; name: string }[];
}
export interface AlertsData { period: string; data: AlertItem[]; summary: { total: number; high: number; mid: number; low: number; no_plan: number } }
export interface Plan { id: number; student_id?: number; full_name?: string; code?: string; title: string; subject_id: number | null; subject_name: string | null; actions: string | null; owner_name: string | null; due_date: string | null; status: 'todo' | 'doing' | 'done'; result_note: string | null }
export interface IntegrityData {
    students: number; rows: number; summary: { ok: number; warn: number; bad: number };
    checks: { key: string; label: string; count: number; status: 'ok' | 'warn' | 'bad'; detail: string[] }[];
}
export interface LogRow { id: number; user_name: string; action: string; description: string; created_at: string }

export interface ProfileSubject {
    subject_id: number; name: string; code: string; assessed: boolean; tx: (number | null)[]; gk: number | null; ck: number | null; tbm: number | null;
    assessment: string | null; hk1: number | null; hk2: number | null; class_avg: number | null; delta: number | null;
}
export interface ProfilePeriod { avg: number | null; level: LevelKey | null; rank: number | null; class_size: number; conduct: string | null; below5: number; below35: number; subjects: ProfileSubject[] }
export interface Profile {
    student: { id: number; code: string; full_name: string; gender: string | null; birth_date: string | null };
    class: { id: number; name: string; homeroom_name: string | null }; year: { id: number; label: string };
    default_semester: Sem; periods: Record<Sem, ProfilePeriod>;
    history: { year_id: number; label: string; '1': H; '2': H; year: H }[];
    strengths: ProfileSubject[]; weaknesses: ProfileSubject[];
    attendance: { total: number; present: number; late: number; excused: number; unexcused: number; rate: number | null };
    lesson_notes: { id: number; note_date: string; kind: string; content: string }[];
    awards: { id: number; title: string; kind: string; status: string; created_at: string }[];
    notes: { id: number; kind: 'follow' | 'parent' | 'praise' | 'warn'; content: string; created_by_name: string | null; created_at: string }[];
    plans: Plan[]; goals: { semester: number; target_avg: number | string; note: string | null }[]; can_write: boolean;
}
interface H { avg: number | null; level: LevelKey | null; conduct: string | null }

export interface ViewProps {
    meta: Meta; classId: number; sem: Sem; rev: number; isMine: boolean;
    openStudent: (id: number) => void; go: (v: View) => void; changed: () => void;
}