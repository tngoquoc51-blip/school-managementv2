export type Paged<T> = {
    data: T[]; total: number; page: number; per_page: number; last_page: number;
    summary?: Record<string, number>; counts?: Record<string, number>;
};

export type Year = { id: number; label: string; is_current: number; start_date: string; end_date: string };
export type Group = {
    id: number; code: string; label: string; description: string | null; student_pay_percent: number;
    proof_docs: string | null; waiver_kind: string | null; is_active: number; sort_order: number;
};
export type Settings = { base_salary: number; rate_percent: number; default_months: number; retain_percent: number; card_warn_days: number };
export type CampaignLite = { id: number; code: string; name: string; school_year_id: number; status: string; months: number; year_label: string };
export type Meta = {
    years: Year[]; current_year_id: number; campaigns: CampaignLite[]; groups: Group[]; settings: Settings;
    methods: string[]; can_write: boolean; me: string;
};

export type Campaign = {
    id: number; code: string; name: string; school_year_id: number; year_label: string; months: number;
    card_from: string | null; card_to: string | null; open_date: string | null; close_date: string | null;
    base_salary: number; rate_percent: number; status: 'draft' | 'open' | 'closed'; note: string | null;
    total: number; school: number; other: number; declined: number; pending: number; expected: number;
    direct_collected: number; monthly_full: number;
};

export type Participation = 'pending' | 'school' | 'other' | 'declined';
export type PayStatus = 'na' | 'paid' | 'partial' | 'unpaid' | 'exempt';
export type CardStatus = 'none' | 'submitted' | 'issued' | 'handed';

export type Enrollment = {
    id: number; campaign_id: number; student_id: number; school_year_id: number; class_id: number | null; group_id: number | null;
    participation: Participation; months: number; premium: number; citizen_id: string | null; hospital_code: string | null;
    hospital_name: string | null; other_card_no: string | null; other_card_to: string | null; other_source: string | null;
    invoice_id: number | null; submission_id: number | null; card_status: CardStatus; card_no: string | null;
    card_from: string | null; card_to: string | null; handed_at: string | null; handed_by: string | null; note: string | null;
    student_code: string; full_name: string; gender: string; birth_date: string; class_name: string | null; grade: number | null;
    group_label: string | null; group_code: string | null; invoice_code: string | null;
    direct_paid: number; invoice_share: number; paid: number; due: number; pay_status: PayStatus; missing: string[];
    card_days_left: number | null; card_state: 'none' | 'valid' | 'expiring' | 'expired';
    invoice_bhyt: number; invoice_diff: number; invoice_mismatch: boolean; ready: boolean;
};

export type PaymentRow = {
    id: number; receipt_code: string; enrollment_id: number; campaign_id: number; student_id: number; amount: number;
    method: string; reference: string | null; payer_note: string | null; status: 'confirmed' | 'cancelled';
    paid_at: string; created_by: string | null; cancelled_at: string | null; cancelled_by: string | null; cancel_reason: string | null;
    full_name?: string; student_code?: string; class_name?: string | null;
};

export type LogRow = {
    id: number; action: string; actor: string | null; detail: string | Record<string, unknown> | null; ip?: string | null;
    created_at: string; full_name?: string | null; student_code?: string | null;
};

export type Submission = {
    id: number; code: string; campaign_id: number; name: string; student_count: number; total_amount: number;
    retained_amount: number; remit_amount: number; status: 'draft' | 'submitted' | 'confirmed'; submitted_at: string | null;
    submitted_by: string | null; bhxh_ref: string | null; confirmed_at: string | null; note: string | null;
    created_by: string | null; created_at: string;
};

export type Eligible = {
    ready: number; complete: number; incomplete: number; amount_complete: number; amount_all: number;
    list: { id: number; student_code: string; full_name: string; class_name: string | null; premium: number; missing: string[]; pay_status: string }[];
};

export type Stats = {
    campaign: Record<string, unknown>; total: number;
    participation: Record<Participation, number>;
    pay: { paid: number; partial: number; unpaid: number; exempt: number };
    money: { expected: number; collected: number; outstanding: number };
    covered: number; coverage_rate: number;
    cards: { ready: number; submitted: number; issued: number; handed: number; expiring: number; expired: number };
    alerts: { missing_info: number; invoice_mismatch: number; pending: number; unpaid: number };
    by_class: { class_id: number; class_name: string; grade: number; total: number; school: number; other: number; declined: number; pending: number; paid: number; covered: number; due: number; rate: number }[];
    by_grade: { grade: number; total: number; covered: number; due: number; rate: number }[];
    daily: { date: string; amount: number; count: number }[];
    recent_payments: { id: number; receipt_code: string; amount: number; method: string; paid_at: string; full_name: string; student_code: string }[];
    recent_logs: LogRow[];
};

export type EnrollmentDetail = {
    enrollment: Enrollment; payments: PaymentRow[]; history: LogRow[];
    previous: { id: number; code: string; name: string; participation: string; card_no: string | null; card_from: string | null; card_to: string | null; card_status: string }[];
    suggested_group: { group_id: number; group_label: string; because: string } | null;
    submission: { id: number; code: string; status: string } | null;
};

export type StudentHit = {
    enrollment_id: number; student_id: number; student_code: string; full_name: string; class_name: string | null;
    premium: number; paid: number; due: number; pay_status: PayStatus;
};

export type ClassRow = { id: number; grade: number; name: string };
export type ImportResult = { updated: number; errors: string[] };