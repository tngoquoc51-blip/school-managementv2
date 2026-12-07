export type Period = { period: number; start: string; end: string };

export type ClassInfo = {
    id: number;
    school_year_id: number;
    grade: number;
    name: string;
    room: string | null;
    capacity: number;
    homeroom_teacher_id: number | null;
    homeroom_name: string | null;
    homeroom_phone: string | null;
    homeroom_email: string | null;
    student_count: number;
};

export type Context = {
    user: { id: number; name: string; email: string };
    roles: string[];
    teacher_id: number | null;
    is_admin: boolean;
    year: { id: number; label: string } | null;
    semester: { id: number; name: string; start: string; end: string } | null;
    classes: ClassInfo[];
    periods: Period[];
    locked: boolean;
    lock_note: string;
    server_now: string;
};

export type Exam = {
    id: number;
    date: string;
    start: string;
    end: string;
    duration: number;
    format: string;
    note: string | null;
    period_name: string;
    subject: string;
    color: string;
};

export type Change = {
    type: 'swap' | 'makeup' | 'room' | 'absent';
    dir: 'in' | 'out';
    status: 'pending' | 'approved';
    to_date?: string | null;
    to_period?: number | null;
    to_room?: string | null;
    from_date?: string;
    from_period?: number;
    id: number;
};

export type Cell = {
    weekday: number;
    period: number;
    date: string;
    tt_id: number;
    cs_id: number;
    subject: { id: number; code: string; name: string; color: string };
    teacher: { id: number; name: string; phone: string | null };
    room: string | null;
    att: { taken: boolean; total: number; present: number; late: number; excused: number; unexcused: number };
    sub: { teacher_id: number; name: string } | null;
    changes: Change[];
    notes: number;
    pending: number;
};

export type Day = { weekday: number; label: string; date: string; is_today: boolean; exams: Exam[] };

export type WeekData = {
    week: { start: string; end: string; iso_week: number; label: string; prev: string; next: string };
    days: Day[];
    cells: Cell[];
    summary: {
        lessons: number;
        taken: number;
        subjects: number;
        teachers: number;
        substitutions: number;
        pending_requests: number;
        exams: number;
    };
};

export type AttStatus = 'present' | 'late' | 'excused' | 'unexcused';

export type LessonStudent = {
    id: number;
    code: string;
    name: string;
    gender: string;
    birth_date: string;
    officer: string | null;
    status: AttStatus | null;
    note: string | null;
    totals: { late: number; excused: number; unexcused: number };
};

export type Note = {
    id: number;
    class_subject_id: number;
    weekday: number;
    period: number;
    att_date: string | null;
    kind: 'note' | 'plan' | 'room';
    room: string | null;
    title: string | null;
    content: string | null;
    color: string;
    pinned: number;
    subject?: string;
};

export type TtRequest = {
    id: number;
    kind: 'swap' | 'makeup' | 'room' | 'absent';
    class_subject_id: number;
    class_id: number;
    att_date: string;
    period: number;
    to_date: string | null;
    to_period: number | null;
    to_room: string | null;
    reason: string;
    status: 'pending' | 'approved' | 'rejected' | 'cancelled';
    review_note: string | null;
    created_at: string | null;
    subject?: string;
    color?: string;
    teacher?: string | null;
};

export type Lesson = {
    date: string;
    weekday: number;
    period: number;
    day_label: string;
    time: string | null;
    cs_id: number;
    tt_id: number;
    subject: { id: number; code: string; name: string; color: string };
    teacher: { id: number; name: string; phone: string | null; email: string | null };
    substitute: { id: number; name: string; phone: string | null } | null;
    attendance: { taken: boolean; total: number; present: number; late: number; excused: number; unexcused: number };
    students: LessonStudent[];
    log: { lesson_no: number | null; title: string | null; content: string | null; equipment: string | null; homework: string | null; teacher_name: string | null; rating: string | null } | null;
    notes: Note[];
    requests: TtRequest[];
};

export type TeacherRow = {
    cs_id: number;
    subject: string;
    color: string;
    required: number;
    scheduled: number;
    teacher_id: number;
    name: string;
    gender: string;
    phone: string | null;
    email: string | null;
    position: string;
    status: string;
    is_homeroom: boolean;
};

export type Stats = {
    total_lessons: number;
    subjects: { subject: string; color: string; required: number; scheduled: number }[];
    days: { weekday: number; label: string; lessons: number; subjects: string[] }[];
    teachers: { teacher_id: number; name: string; periods: number }[];
    warnings: string[];
    max_same_day: number;
};

export type AuditRow = {
    id: number;
    staff_name: string;
    action: string;
    class_name: string | null;
    weekday: number | null;
    period: number | null;
    old_label: string | null;
    new_label: string | null;
    note: string | null;
    created_at: string;
};