export type Level = 'good' | 'ok' | 'warn' | 'bad' | 'none';
export type AttStatus = 'present' | 'late' | 'absent_excused' | 'absent_unexcused';

export interface Child { id: number; code: string; name: string; gender: string; class_name: string | null; grade: number | null; unread_messages: number; pending_leaves: number }
export interface Me { name: string; key: string; children: Child[]; unread_notices: number }

export interface Homeroom { id: number; code: string; name: string; gender: string; subject: string | null }

export interface Profile {
    id: number; code: string; full_name: string; gender: string; birth_date: string; age: number; admission_year: number;
    class_name: string | null; grade: number | null; school_year: string | null; homeroom: Homeroom | null;
    personal: { ethnicity: string | null; religion: string | null; birth_place: string | null; hometown: string | null; permanent_address: string | null; current_address: string | null; phone: string | null; youth_union: boolean } | null;
    family: {
        father: { name: string | null; job: string | null; phone: string | null; birth_year: number | null };
        mother: { name: string | null; job: string | null; phone: string | null; birth_year: number | null };
        guardian: { name: string | null; relation: string | null; phone: string | null };
        emergency: { name: string | null; relation: string | null; phone: string | null };
    } | null;
    health: { blood_type: string | null; height_cm: number | null; weight_kg: number | null; note: string | null } | null;
    account: { username: string; email: string; last_login_at: string | null } | null;
}

export interface SubjectRow {
    subject_id: number; subject: string; code: string; kind: 'score' | 'pass'; teacher: string | null;
    tx: number[]; gk: number | null; ck: number | null; tbm: number | null; assessment: string | null; updated_at: string | null;
    class_avg: number | null; delta: number | null; level: Level;
}
export interface AcademicSummary {
    gpa: number | null; classification: string | null; min_score: number | null; rank: number | null; class_size: number;
    class_avg: number | null; top_gpa: number | null; best: { subject: string; tbm: number } | null; weakest: { subject: string; tbm: number } | null; below5: number;
}
export interface TrendPoint { year_id: number; label: string; semester: number; gpa: number }
export interface ConductRow { year_id: number; label: string; hk1: string; hk2: string; year_result: string }
export interface Academics {
    years: { year_id: number; label: string; class_name: string; is_current: boolean }[];
    year: { year_id: number; label: string; class_name: string; grade: number } | null;
    semesters: number[]; semester: number; subjects: SubjectRow[]; summary: AcademicSummary | null; trend: TrendPoint[]; conduct: ConductRow[];
}

export interface AttDay { date: string; day: number; dow: number; status: AttStatus | null; note: string | null; is_sunday: boolean; is_future: boolean }
export interface AttStats { present: number; late: number; absent_excused: number; absent_unexcused: number; recorded: number; rate: number | null }
export interface Attendance {
    month: string; days: AttDay[]; stats: AttStats; overall: Record<AttStatus, number>; streak: number;
    recent: { date: string; status: AttStatus; label: string; note: string | null }[]; labels: Record<AttStatus, string>;
}

export interface Period { period: number; start: string; end: string }
export interface TtRow { weekday: number; period: number; subject: string; code: string; teacher: string | null }
export interface Timetable { class_name: string | null; periods: Period[]; rows: TtRow[]; today: TtRow[]; today_weekday: number | null }

export interface Invoice {
    id: number; code: string; title: string; term: string; year: string | null; issue_date: string; due_date: string;
    subtotal: number; discount: number; total: number; paid: number; pending: number; remain: number;
    state: 'paid' | 'partial' | 'unpaid' | 'cancelled'; overdue: boolean;
}
export interface PaymentRow {
    id: number; receipt_code: string | null; amount: number; method: string; method_label: string; status: string; status_label: string;
    paid_at: string | null; reject_reason: string | null; invoice_code: string | null; title: string | null;
}
export interface FeeSummary { total: number; paid: number; pending: number; debt: number; overdue: number; percent: number; next_due: { code: string; title: string; due_date: string; remain: number } | null }
export interface Fees { summary: FeeSummary; invoices: Invoice[]; payments: PaymentRow[] }

export interface Notice { id: number; title: string; body: string; type: string; type_label: string; priority: string; sender: string; created_at: string; read: boolean }
export interface NoticePage { items: Notice[]; meta: { page: number; per_page: number; total: number; last_page: number }; unread: number }

export interface Message { id: number; sender: 'parent' | 'teacher'; body: string; created_at: string; read: boolean }
export interface Messages { teacher: Homeroom | null; items: Message[] }

export interface Leave {
    id: number; from_date: string; to_date: string; days: number; type: 'sick' | 'family' | 'other'; reason: string;
    status: 'pending' | 'approved' | 'rejected' | 'cancelled'; reviewed_by: string | null; reviewed_at: string | null; review_note: string | null; created_at: string; can_cancel: boolean;
}
export interface Leaves { items: Leave[]; counts: { pending: number; approved: number; rejected: number } }

export interface Alert { level: 'danger' | 'warn' | 'info' | 'ok'; icon: string; title: string; text: string; go: string | null }
export interface Overview {
    child: Profile;
    kpis: {
        gpa: number | null; classification: string | null; rank: number | null; class_size: number | null; conduct: string | null;
        absent_month: number; late_month: number; attendance_rate: number | null; debt: number; unread_notices: number; unread_messages: number; pending_leaves: number;
    };
    summary: AcademicSummary | Record<string, never>;
    subjects: SubjectRow[]; trend: TrendPoint[]; year: Academics['year']; semester: number | null;
    attendance_days: { date: string; status: AttStatus; label: string }[]; attendance_stats: AttStats; streak: number;
    today: { weekday: number | null; periods: Period[]; rows: TtRow[]; date: string };
    notices: Notice[]; fees: FeeSummary; alerts: Alert[];
}

export type TabKey = 'overview' | 'academics' | 'attendance' | 'timetable' | 'fees' | 'notices' | 'messages' | 'leaves' | 'profile';