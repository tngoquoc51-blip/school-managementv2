export type Paged<T> = { data: T[]; total: number; page: number; per_page: number; last_page: number };

export type Ctx = { year_id: number; semester: number; days: number; from: string; to: string; att_from?: string; att_to?: string };
export type Settings = { window_days: number; att_warn: number; att_bad: number; avg_warn: number; avg_bad: number; disc_warn: number; min_size: number; debt_warn_pct: number };
export type Year = { id: number; label: string; is_current: number; status: string };
export type Semester = { id: number; school_year_id: number; code: number; name: string; is_current: number };
export type Subject = { id: number; code: string; name: string; color: string };
export type Meta = {
    years: Year[]; current_year_id: number; semesters: Semester[]; subjects: Subject[]; settings: Settings;
    officer_roles: Record<string, string>; has_bhyt: boolean; me: { name: string; role: string; id: number };
};

export type Alert = { code: string; text: string; level: 'bad' | 'warn' | 'info'; sev: number };
export type Dist = { gioi: number; kha: number; tb: number; yeu: number; kem: number };

export type ClassRow = {
    id: number; grade: number; name: string; room: string | null; capacity: number; status: 'active' | 'closed'; note: string | null;
    homeroom_teacher_id: number | null; hr_name: string | null; hr_code: string | null; hr_phone: string | null;
    size: number; male: number; female: number; fill: number;
    att: { rate: number | null; total: number; last_date: string | null; late: number; excused: number; unexcused: number };
    avg: number | null; dist: Dist | null;
    disc: { n: number; points: number; pending: number }; commendations: number;
    debt: { students: number; amount: number; pct: number };
    bhyt: { school: number; other: number; declined: number; pending: number; cards: number; total: number } | null;
    flag: { level: number; reason: string; review_date: string | null; set_by: string | null } | null;
    notes_open: number; notes_overdue: number; alerts: Alert[]; level: 'ok' | 'warn' | 'bad'; risk: number; score: number | null;
};

export type ClassList = {
    data: ClassRow[]; total: number; page: number; per_page: number; last_page: number;
    counts: { all: number; ok: number; warn: number; bad: number; flagged: number }; context: Ctx;
};

export type Brief = { id: number; name: string; grade: number; hr_name: string | null; score: number | null; avg: number | null; att: number | null; disc_points: number };

export type Overview = {
    context: Ctx;
    totals: {
        classes: number; closed: number; students: number; avg_size: number; capacity: number; no_homeroom: number; over_capacity: number; under_min: number;
        att_rate: number | null; avg: number | null; disc_records: number; disc_pending: number; commendations: number; debtors: number; debt: number;
        flagged: number; notes_open: number; critical: number; watch: number;
    };
    dist: Dist;
    by_grade: { grade: number; classes: number; students: number; male: number; female: number; att: number | null; avg: number | null; disc_points: number; capacity: number }[];
    weeks: { week_start: string; rate: number | null; total: number }[];
    top: Brief[]; bottom: Brief[];
    alerts: { id: number; name: string; grade: number; hr_name: string | null; level: string; alerts: Alert[] }[];
    homeroom_reports_pending: number;
    recent_transfers: { id: number; full_name: string; from_name: string | null; to_name: string; reason: string; created_at: string }[];
    open_notes: { id: number; class_id: number; class_name: string; kind: string; title: string; priority: string; due_date: string | null }[];
};

export type Officer = { role: string; role_label: string; student_id: number; full_name: string; code: string };
export type ClassSubject = {
    class_subject_id: number | null; subject_id: number; code: string; name: string; color: string; periods_per_week: number;
    teacher_id: number | null; teacher: string | null; scheduled: number; avg: number | null; pass_rate: number | null;
};
export type Note = {
    id: number; class_id: number; school_year_id: number; kind: 'directive' | 'note' | 'praise'; title: string; content: string | null; priority: 'normal' | 'high' | 'urgent';
    status: 'open' | 'done'; due_date: string | null; created_by: string | null; created_at: string; done_at: string | null; done_by: string | null; class_name?: string; grade?: number;
};
export type LogRow = { id: number; action: string; actor: string | null; detail: string | Record<string, unknown> | null; ip?: string | null; created_at: string; class_name?: string | null; student_name?: string | null };

export type Profile = {
    class: ClassRow; context: Ctx;
    officers: Officer[];
    groups: { id: number; number: number; name: string; color: string | null; leader: string | null; members: number }[];
    subjects: ClassSubject[];
    timetable: { weekday: number; period: number; code: string; name: string; color: string; teacher: string | null }[];
    att_trend: { week_start: string; rate: number | null; unexcused: number }[];
    absentees: { id: number; full_name: string; code: string; absent: number; unexcused: number }[];
    discipline: { id: number; code: string; full_name: string; category: string | null; points: number; status: string; occurred_at: string }[];
    commendations: { id: number; full_name: string; kind: string; title: string; points: number; status: string; awarded_date: string }[];
    observations: { id: number; teacher: string | null; subject: string | null; observed_on: string; lesson_title: string | null; score: number | null; rating: string | null }[];
    homeroom_reports: { id: number; title: string; report_type: string; status: string; period_start: string | null; period_end: string | null; attendance_rate: number | null; avg_score: number | null; submitted_at: string | null }[];
    seating: { id: number; name: string; status: string; published_at: string | null } | null;
    notes: Note[]; logs: LogRow[];
    transfers: { id: number; full_name: string; from_name: string | null; to_name: string | null; reason: string; effective_date: string }[];
};

export type StudentRow = {
    id: number; code: string; full_name: string; gender: string; birth_date: string; status: string;
    avg: number | null; rank: keyof Dist | null; absent_excused: number; absent_unexcused: number; late: number; conduct: string | null;
    disc_n: number; disc_points: number; officer: string | null; officer_label: string | null; group: number | null;
    bhyt: { participation: string; card_status: string } | null; debt: number;
};

export type Teacher = {
    id: number; code: string; full_name: string; status: string; phone: string | null; email: string | null; main_subject_id: number | null; main_subject: string | null;
    homeroom_classes: string | null; homeroom_class_id: number | null; teaching_classes: number; periods: number; subject_ids: number[];
};

export type TransferRow = {
    id: number; batch_code: string; student_id: number; full_name: string; code: string; from_name: string | null; to_name: string; reason: string;
    effective_date: string; created_by: string | null; created_at: string;
};