export type AttStatus = 'present' | 'late' | 'excused' | 'unexcused';
export type Gender = 'male' | 'female' | null;

export interface Summary { present: number; late: number; excused: number; unexcused: number; unmarked: number }

export interface LeaveLite {
    id: number; type: string; reason: string; status: 'pending' | 'approved'; from: string; to: string;
}

export interface RosterRow {
    id: number; code: string; name: string; gender: Gender;
    status: AttStatus | null; note: string | null;
    periods: Record<string, AttStatus>; skipped_periods: number[];
    leave: LeaveLite | null;
}

export interface LessonInfo { period: number; subject: string; teacher: string | null; marked: number; submitted: boolean }
export interface TrendPoint { date: string; dow: string; total: number; present: number; late: number; excused: number; unexcused: number; rate: number | null }

export interface Overview {
    class: { id: number; name: string; grade: number; room: string | null };
    year: string; date: string; dow: string; today: string;
    is_school_day: boolean; is_future: boolean;
    lock: { status: 'locked' | 'open'; at: string | null; note: string | null; reopen_reason: string | null } | null;
    locked: boolean; total: number; summary: Summary; rate: number | null; year_rate: number | null;
    pending_leaves: number; open_cases: number; trend: TrendPoint[]; lessons: LessonInfo[];
}

export interface DayResponse { date: string; dow: string; locked: boolean; summary: Summary; total: number; data: RosterRow[] }

export interface MonthDay {
    date: string; day: number; wd: number; school: boolean; future: boolean;
    marked: number; present: number; late: number; excused: number; unexcused: number;
    rate: number | null; locked: boolean; missing: boolean;
}
export interface MonthResponse { month: string; total_students: number; days: MonthDay[] }

export type RiskKey = 'streak' | 'unexcused' | 'late' | 'rate';
export interface StudentStat {
    id: number; code: string; name: string; gender: Gender;
    total: number; present: number; late: number; excused: number; unexcused: number; absent: number;
    rate: number | null; streak: number;
    month: { present: number; late: number; excused: number; unexcused: number };
    risk: RiskKey[]; open_cases: number;
}
export interface Settings {
    consecutive_absent: number; month_unexcused: number; month_late: number; year_rate_min: number; auto_remind_lock: boolean;
}
export interface StudentsResponse { month: string; settings: Settings; data: StudentStat[] }

export interface LeaveRow {
    id: number; student_id: number; full_name: string; code: string; leave_type: string;
    from_date: string; to_date: string; reason: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled';
    reviewer_note: string | null; reviewed_at: string | null; created_at: string | null;
}
export interface LeavesResponse { counts: Record<string, number>; data: LeaveRow[] }

export type Level = 'urgent' | 'high' | 'normal';
export interface AlertRow {
    type: 'streak' | 'unexcused' | 'late' | 'rate' | 'missing' | 'unlocked'; level: Level;
    student_id: number | null; name: string | null; code: string | null; date?: string; title: string; detail: string;
}

export type CaseStatus = 'open' | 'monitoring' | 'resolved';
export interface CaseRow {
    id: number; student_id: number; full_name: string; code: string;
    reason_type: string; title: string; detail: string | null; action_plan: string | null;
    priority: Level; status: CaseStatus; due_date: string | null; resolved_note: string | null;
    resolved_at: string | null; created_at: string | null;
}
export interface CaseInput {
    student_id: number; reason_type: string; title: string; detail?: string; action_plan?: string; priority: string; due_date?: string | null;
}

export interface LogRow {
    id: number; action: string; att_date: string | null; old_status: string | null; new_status: string | null;
    message: string | null; created_at: string; full_name: string | null; code: string | null;
}

export interface StudentDetail {
    student: { id: number; code: string; name: string; gender: Gender; birth_date: string };
    stats: StudentStat | null;
    history: { att_date: string; status: AttStatus; note: string | null }[];
    lesson_issues: { att_date: string; period: number; status: AttStatus; subject: string | null }[];
    leaves: { id: number; leave_type: string; from_date: string; to_date: string; reason: string; status: string; reviewer_note: string | null }[];
    cases: CaseRow[];
    months: { month: string; present: number; late: number; excused: number; unexcused: number }[];
    contacts: { key: string; label: string; name: string | null; phone: string | null }[];
}