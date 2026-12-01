export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'mute';

export interface Year { id: number; label: string; start_date: string; end_date: string; is_current: number; status: string }
export interface Subject { id: number; code: string; name: string; kind: string; periods_per_week: number }
export interface Lookups {
    years: Year[]; subjects: Subject[]; formats: string[]; grades: number[]; status: Record<string, string>; today: string; per_room: number; school_name: string;
}
export interface Me { id: number; full_name: string; username?: string; role: string; can_admin: boolean }

export interface PeriodStats {
    sessions: number; first: string | null; last: string | null; grades: number[]; candidates: number; allocated: number; rooms: number;
    sup_need: number; sup_done: number; done: number; upcoming: number;
}
export interface Period {
    id: number; school_year_id: number; grade: number; code: string; name: string; semester: number; start_date: string; end_date: string;
    status: 'draft' | 'published' | 'closed'; status_label: string; published_at: string | null; note: string | null; created_by: string | null;
    days: number; phase: 'draft' | 'soon' | 'live' | 'over'; stats: PeriodStats; year_label?: string;
}
export interface Conflict { level: 'error' | 'warn' | 'info'; code: string; count: number; text: string }

export interface Sched {
    id: number; period_id: number; grade: number; subject_id: number; subject: string; subject_code: string; date: string; weekday: string;
    start: string; end: string; duration: number; format: string; note: string | null; status: 'done' | 'live' | 'today' | 'upcoming';
    rooms: number; candidates: number; sup_need: number; sup_done: number;
}
export interface NextSession { id: number; period_id: number; period_name: string; period_status: string; grade: number; subject: string; date: string; weekday: string; start: string; end: string; duration: number; format: string }
export interface Overview {
    kpi: { periods: number; draft: number; published: number; closed: number; sessions: number; upcoming: number; today: number; candidates: number; rooms: number; teachers: number; students: number };
    periods: Period[]; next: NextSession[]; alerts: { period_id: number; period: string; level: 'error' | 'warn' | 'info'; text: string }[];
    by_grade: { grade: number; n: number }[]; by_subject: { name: string; n: number }[]; today: string;
}

export interface Room { id: number; code: string; name: string; building: string | null; capacity: number; active: boolean; use: { grade: number; count: number } | null }
export interface RoomBoardRow { id: number; code: string; name: string; building: string | null; capacity: number; grade: number; count: number; sbd_from: string; sbd_to: string; classes: { name: string; n: number }[]; sup_done: number; sup_need: number }
export interface Board { rooms: RoomBoardRow[]; classes: { id: number; name: string; grade: number }[] }
export interface AllocSummary { grade: number; students: number; rooms: number; sbd_from: string | null; sbd_to: string | null; warning: string | null }

export interface Candidate {
    id: number; student_id: number; student_code: string; full_name: string; gender: string; birth_date: string; class_id: number; class_name: string; grade: number;
    sbd: string; room_id: number | null; room_code: string | null; room_name: string | null; seat_no: number | null;
}
export interface Paged<T> { items: T[]; total: number; page: number; per_page: number }

export interface Supervisor { id: number; teacher_id: number; duty: 'chief' | 'second'; full_name: string; code: string; main_subject: string }
export interface SupGrid { schedule: Sched; rooms: { id: number; code: string; name: string; count: number; supervisors: Supervisor[] }[]; per_room: number }
export interface TeacherLoad { id: number; code: string; full_name: string; main_subject: string; sessions: number; minutes: number }
export interface DutyRow { date: string; weekday: string; start: string; end: string; duration: number; grade: number; subject: string; room: string; room_name: string; duty: 'chief' | 'second' }

export interface LogRow { id: number; period_id: number | null; period_name: string | null; actor: string; action: string; summary: string; created_at: string }

export interface PrintBase { period: { id: number; name: string; year: string; semester: number; start_date: string; end_date: string }; type: string; printed_at: string }
export interface PrintSchedule extends PrintBase { sections: { grade: number; items: Sched[] }[] }
export interface PrintRooms extends PrintBase { rooms: { room: { id: number; code: string; name: string; grade: number }; items: { seat: number; sbd: string; full_name: string; birth_date: string; gender: string; class_name: string }[] }[] }
export interface PrintTickets extends PrintBase { tickets: { sbd: string; grade: number; seat_no: number | null; room_code: string | null; room_name: string | null; student_code: string; full_name: string; birth_date: string; class_name: string }[]; schedule: Record<string, Sched[]> }
export interface PrintDuty extends PrintBase { teachers: { id: number; code: string; full_name: string; items: DutyRow[] }[] }
export type PrintData = PrintSchedule | PrintRooms | PrintTickets | PrintDuty;