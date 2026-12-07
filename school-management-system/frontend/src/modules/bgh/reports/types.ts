export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'mute';

export interface Year { id: number; label: string; is_current: number; grade_rows: number; students: number }
export interface ClassRef { id: number; year_id: number; grade: number; name: string; homeroom_teacher_id: number | null; homeroom: string | null }
export interface SubjectRef { id: number; code: string; name: string; kind: string }
export interface Lookups { years: Year[]; default_year: number; classes: ClassRef[]; subjects: SubjectRef[]; grades: number[]; hl: string[]; hk: string[]; categories: Record<string, string> }
export interface Me { id: number; full_name: string; username?: string; role: string; can_admin: boolean }

export interface Dist { label: string; count: number; pct: number }
export interface ClassRow {
    id: number; name: string; grade: number; homeroom_teacher_id: number | null; homeroom: string | null; homeroom_code: string | null;
    size: number; male: number; avg: number | null; gioi: number; kha: number; tb: number; yeu: number; good_pct: number; weak_pct: number;
    conduct_good_pct: number; conduct_weak: number; due: number; paid: number; debtors: number; at_risk: number; watching: number; collect_pct: number; rank: number | null;
}
export interface Alert { level: 'high' | 'mid'; kind: string; student_id: number | null; class_id: number | null; title: string; detail: string }
export interface Overview {
    year: { id: number; label: string; is_current: number }; semester: number;
    kpi: {
        students: number; male: number; classes: number; homeroom_teachers: number; avg: number | null; graded: number; good_pct: number; weak_pct: number; conduct_good_pct: number;
        due: number; paid: number; collect_pct: number; debtors: number; alerts: number; alerts_high: number; watching: number;
    };
    hl: Dist[]; hk: Dist[];
    by_grade: { grade: number; students: number; classes: number; avg: number | null; good_pct: number; weak_pct: number }[];
    trend: { year_id: number; label: string; avg: number | null; good_pct: number; weak_pct: number }[];
    top_classes: ClassRow[]; bottom_classes: ClassRow[]; alerts: Alert[];
}
export interface StudentRow {
    id: number; code: string; name: string; gender: string; birth_date: string | null; class_id: number; class_name: string; grade: number; homeroom: string | null;
    avg: number | null; min: number | null; low: number; subjects: number; pass_fail: number; hl: string; hk: string | null; rank?: number; rank_grade?: number;
    due: number; paid: number; debt: number; overdue: number; watching: number;
}
export interface Academic {
    avg: number | null; graded: number; total: number; hl: Dist[]; hist: { label: string; count: number }[];
    by_subject: { id: number; name: string; code: string; avg: number; n: number; good_pct: number; weak_pct: number }[];
    classes: ClassRow[]; top: StudentRow[]; risk: StudentRow[]; risk_total: number;
}
export interface SubjectAvg { id: number; name: string; code: string; teacher: string | null; teacher_id: number | null; avg: number | null; n: number; good_pct: number; weak_pct: number }
export interface ClassDetail { class: { id: number; name: string; grade: number; year_id: number; homeroom: string | null; homeroom_teacher_id: number | null; homeroom_code: string | null }; summary: ClassRow | null; students: StudentRow[]; subjects: SubjectAvg[]; hl: Dist[]; hk: Dist[] }
export interface Paged<T> { rows: T[]; total: number; page: number; per_page: number }
export interface Profile {
    student: { id: number; code: string; name: string; gender: string; birth_date: string | null; admission_year: number | null }; year_id: number;
    history: { year_id: number; label: string; class_id: number; class_name: string; grade: number; homeroom: string | null; avg: number | null; hl: string | null; hk: string | null; rank: number | null; debt: number }[];
    subjects: { subject: string; kind: string; teacher: string | null; h1: number | null; h2: number | null; year: number | null; a1: string | null; a2: string | null }[];
    invoices: { id: number; code: string; title: string; term: string; due_date: string | null; total: number; paid: number; remain: number }[];
    conduct: { hk1: string | null; hk2: string | null; year_result: string | null } | null; watch: WatchRow[]; now: StudentRow | null;
}
export interface Conduct {
    total: number; dist: Dist[]; matrix: Record<string, string | number>[];
    by_class: { id: number; name: string; grade: number; homeroom: string | null; size: number; good_pct: number; [k: string]: string | number | null }[];
    students: StudentRow[]; students_total: number;
}
export interface HomeroomRow { teacher_id: number; teacher: string; code: string; class_id: number; class_name: string; grade: number; size: number; avg: number | null; good_pct: number; weak_pct: number; conduct_good_pct: number; debtors: number; collect_pct: number; at_risk: number; rank: number | null }
export interface TeachRow { id: number; code: string; name: string; main_subject: string | null; classes: number; assignments: number; periods_week: number; homeroom_classes: number; n: number; avg: number | null; good_pct: number; weak_pct: number }
export interface Teachers { homeroom: HomeroomRow[]; teaching: TeachRow[] }
export interface TeacherDetail {
    teacher: { id: number; code: string; name: string; gender: string; main_subject: string | null };
    assignments: { class_id: number; class_name: string; grade: number; subject_id: number; subject: string; kind: string; n: number; avg: number | null; good_pct: number; weak_pct: number }[];
    homeroom: { id: number; name: string; grade: number }[];
}
export interface Finance {
    totals: { invoices: number; due: number; paid: number; remain: number; pct: number; pending: number; debtors: number; overdue_students: number };
    by_term: { term: string; invoices: number; due: number; paid: number }[];
    by_grade: { grade: number; due: number; paid: number; remain: number; pct: number; debtors: number }[];
    by_class: { id: number; name: string; grade: number; homeroom: string | null; size: number; due: number; paid: number; debtors: number; collect_pct: number }[];
    methods: { method: string; n: number; amount: number }[]; months: { month: string; amount: number; n: number }[];
    debtors: StudentRow[]; debtors_total: number; waivers: { kind: string; n: number; avg_percent: number }[];
}
export interface WatchRow { id: number; student_id: number; school_year_id: number; category: string; note: string; status: 'open' | 'resolved'; resolved_note: string | null; resolved_at: string | null; created_by: string; created_at: string; code?: string; name?: string; class_id?: number; class_name?: string; homeroom?: string | null }
export interface Snapshot { id: number; title: string; school_year_id: number; year: string; semester: number; note: string; created_by: string; created_at: string; size: number }
export interface LogRow { id: number; actor: string; action: string; detail: string; created_at: string }