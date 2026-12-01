export type Level = 'watch' | 'warning' | 'urgent';
export type Gender = 'male' | 'female' | null;
export type Rank = 'gioi' | 'kha' | 'tb' | 'yeu';

export interface Flag {
    level: Level;
    reason: string;
    created_at: string | null;
}

export interface AttStat {
    total: number;
    present: number;
    late: number;
    excused: number;
    unexcused: number;
    rate: number | null;
    last_absent: string | null;
}

export interface StudentRow {
    id: number;
    code: string;
    full_name: string;
    gender: Gender;
    birth_date: string | null;
    att: AttStat;
    avg: number | null;
    rank: Rank | null;
    conduct: string | null;
    pending_leaves: number;
    flag: Flag | null;
    notes: number;
    contacts: number;
    last_contact: string | null;
    reasons: string[];
    attention: boolean;
}

export interface Summary {
    total: number;
    male: number;
    female: number;
    attention: number;
    flagged: number;
    pending_leaves: number;
    attendance: number | null;
    avg: number | null;
    low_attendance: number;
    weak: number;
    no_grade: number;
    dist: Record<Rank, number>;
}

export interface ClassInfo {
    id: number;
    name: string;
    grade: number | string;
}

export interface ListMeta {
    total: number;
    page: number;
    per_page: number;
    pages: number;
}

export interface ListResponse {
    data: StudentRow[];
    meta: ListMeta;
    summary: Summary;
    class: ClassInfo;
    year: string | null;
    teacher: string | null;
}

export interface ListQuery {
    q: string;
    gender: '' | 'male' | 'female';
    filter: string;
    rank: '' | Rank;
    sort: string;
    page: number;
    per_page: number;
}

export interface ProfileItem {
    key: string;
    label: string;
    value: string;
}

export interface Contact {
    key: 'student' | 'father' | 'mother' | 'guardian';
    label: string;
    name: string | null;
    phone: string | null;
}

export interface MonthAtt {
    month: string;
    present: number;
    late: number;
    excused: number;
    unexcused: number;
}

export interface AbsenceRow {
    att_date: string;
    status: 'late' | 'excused' | 'unexcused' | string;
}

export interface GradeRow {
    name: string;
    hk1: number | null;
    hk2: number | null;
    avg: number | null;
}

export interface LeaveRow {
    id: number;
    leave_type: string;
    from_date: string;
    to_date: string;
    reason: string | null;
    status: string;
    reviewer_note: string | null;
    reviewed_at: string | null;
    created_at: string | null;
}

export interface NoteRow {
    id: number;
    category: string;
    content: string;
    pinned: boolean;
    created_at: string | null;
    updated_at: string | null;
}

export interface ContactLog {
    id: number;
    contact_with: string;
    channel: string;
    topic: string | null;
    content: string | null;
    outcome: string;
    follow_up_date: string | null;
    created_at: string | null;
}

export interface StudentDetail {
    student: {
        id: number;
        code: string;
        full_name: string;
        gender: Gender;
        birth_date: string | null;
        admission_year: number | string | null;
        email: string | null;
        status: string | null;
    };
    item: StudentRow;
    class: ClassInfo;
    year: string | null;
    profile: ProfileItem[];
    contacts: Contact[];
    attendance: { totals: AttStat; months: MonthAtt[]; recent: AbsenceRow[] };
    grades: { rows: GradeRow[]; avg: number | null; rank: Rank | null; class_pos: number | null; class_total: number };
    conduct: { hk1: string | null; hk2: string | null; year_result: string | null } | null;
    leaves: LeaveRow[];
    flag: Flag | null;
    notes: NoteRow[];
    logs: ContactLog[];
}

export type TabKey = 'overview' | 'attendance' | 'grades' | 'contact' | 'leaves' | 'notes';