export type ItemStatus = 'done' | 'ongoing' | 'today' | 'upcoming';
export type PeriodKind = 'gk' | 'ck' | 'kt';

export interface RoomInfo { id: number; code: string; name: string; building: string | null }
export interface Candidate { sbd: string; seat_no: number | null; room: RoomInfo | null }

export interface ExamItem {
    id: number; subject: string; date: string; weekday: string; start: string; end: string; duration: number;
    format: string; note: string | null; status: ItemStatus; days_left: number; minutes_to_start: number;
    room: RoomInfo | null; sbd: string | null; remind: boolean; prepared: boolean; my_note: string | null;
}
/** Buổi thi trong danh sách gộp của cả năm học (kèm kỳ thi chứa nó). */
export interface FlatItem extends ExamItem { period_id: number; period_name: string; period_code: string; kind: PeriodKind; semester: number }

export interface Period {
    id: number; code: string; name: string; semester: number; start_date: string; end_date: string; status: 'published' | 'closed';
    note: string | null; kind: PeriodKind; year_id: number; year_label: string; class_name: string; grade: number;
    sbd: string | null; room: RoomInfo | null; total: number; done: number; prepared: number; next: ExamItem | null;
}
export interface Enrollment { year_id: number; year_label: string; is_current: number; class_id: number; class_name: string; grade: number; homeroom: string | null }
export interface Alert { level: 'danger' | 'warn' | 'info'; title: string; text: string; schedule_id: number | null }
export interface SubjectRow { subject: string; total: number; done: number; prepared: number; next_date: string | null }
export interface Stats { periods: number; total: number; done: number; upcoming: number; today: number; prepared: number; ready_pct: number }

export interface Overview {
    student: { id: number; code: string; full_name: string };
    now: string; today: string; enrollments: Enrollment[]; school_name: string;
    year: Enrollment | null; periods: Period[]; items: FlatItem[]; upcoming: FlatItem[]; next: FlatItem | null; today_items: FlatItem[];
    alerts: Alert[]; stats: Stats; subjects: SubjectRow[];
}
export interface Task { id: number; title: string; done: boolean }
export interface PeriodDetail {
    period: Omit<Period, 'sbd' | 'room' | 'total' | 'done' | 'prepared' | 'next' | 'year_id'> & { school_year_id: number };
    candidate: Candidate | null; items: ExamItem[]; tasks: Task[]; now: string;
}
export interface Ticket extends PeriodDetail {
    student: { code: string; full_name: string; gender: string; birth_date: string }; school_name: string;
}
export interface Pref { remind?: boolean; prepared?: boolean; note?: string | null }