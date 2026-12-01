export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'mute';

export interface Me { user: { id: number; full_name: string; role: string }; can_write: boolean }
export interface Year { id: number; label: string; is_current: boolean }
export interface ClassLite { id: number; name: string; grade: number }
export interface PeriodLite { id: number; code: string; name: string; term: string; status: string }
export interface Settings { target_rate: string; alert_due_days: string; remind_template: string }
export interface Lookups {
    years: Year[]; default_year: number; classes: ClassLite[]; periods: PeriodLite[];
    methods: Record<string, string>; terms: Record<string, string>; categories: Record<string, string>;
    settings: Settings; today: string;
}
export interface Kpi {
    expected: number; collected: number; balance: number; rate: number; discount: number; overdue: number; overdue_inv: number;
    invoices: number; paid_invoices: number; students: number; owing_students: number; cleared_students: number; overdue_students: number;
    pending_count: number; pending_amount: number; today_count: number; today_amount: number; month_count: number; month_amount: number;
    disputes_open: number; waivers: number;
}
export interface TrendPt { month: string; label: string; collected: number; receipts: number; issued: number }
export interface MethodRow { key: string; label: string; count: number; amount: number; pct: number }
export interface CatRow { key: string; label: string; expected: number; collected: number; rate: number }
export interface GradeRow { grade: number; students: number; expected: number; collected: number; balance: number; rate: number }
export interface TermRow { term: string; label: string; invoices: number; expected: number; collected: number; balance: number; rate: number }
export interface AgingRow { key: number; label: string; invoices: number; amount: number }
export interface ClassRow { id: number; name: string; grade: number; homeroom: string | null; students: number; expected: number; collected: number; balance: number; owing: number; rate: number }
export interface DebtRow {
    id: number; code: string; full_name: string; class_id: number | null; class_name: string | null; grade: number | null; homeroom: string | null;
    inv_count: number; invoiced: number; paid: number; balance: number; overdue: number; oldest_due: string | null; days_overdue: number; last_reminder: string | null;
}
export interface PayRow {
    id: number; receipt_code: string; amount: number; method: string; status: string; paid_at: string;
    student_id: number; student_code: string; student: string; class_name: string | null; invoice_code: string;
    invoice_id?: number; reference?: string | null; payer_note?: string | null; confirmed_by?: string | null; confirmed_at?: string | null; reject_reason?: string | null; term?: string;
}
export interface AlertRow { level: 'ok' | 'warn' | 'danger' | 'info'; icon: string; title: string; detail: string; tab: string; filter: string }
export interface Overview {
    year: { id: number; label: string } | null; today: string; target_rate: number; kpi: Kpi; trend: TrendPt[]; by_method: MethodRow[]; by_category: CatRow[];
    by_grade: GradeRow[]; by_term: TermRow[]; aging: AgingRow[]; lowest_classes: ClassRow[]; highest_classes: ClassRow[]; top_debtors: DebtRow[]; recent: PayRow[]; alerts: AlertRow[];
}
export interface Paged<T> { items: T[]; total: number; page: number; per_page: number }
export interface DebtPage extends Paged<DebtRow> { sum_balance: number; sum_overdue: number; aging: AgingRow[] }
export interface PayPage extends Paged<PayRow> { sum_amount: number; counts: Record<'confirmed' | 'pending' | 'rejected' | 'cancelled', { count: number; amount: number }> }
export interface InvRow {
    id: number; code: string; term: string; title: string; issue_date: string; due_date: string; total: number; discount: number; paid: number; balance: number;
    student_id: number; student_code: string; student: string; class_name: string | null;
}
export interface InvDetail extends InvRow {
    subtotal: number; year_label: string; homeroom: string | null; overdue_days: number; status: string;
    lines: { id: number; description: string; quantity: number; unit_price: number; discount: number; amount: number; category: string | null }[];
    payments: { id: number; receipt_code: string; amount: number; method: string; reference: string | null; status: string; paid_at: string; confirmed_by: string | null; reject_reason: string | null }[];
    disputes: { id: number; message: string; status: string; reply: string | null; replied_by: string | null; created_at: string; replied_at: string | null }[];
}
export interface StudentFin {
    id: number; code: string; full_name: string; gender: string; birth_date: string;
    class: { id: number; name: string; grade: number; homeroom: string | null; year_label: string } | null;
    totals: { invoiced: number; paid: number; balance: number; overdue: number };
    invoices: { id: number; code: string; term: string; title: string; school_year_id: number; year_label: string; due_date: string; total: number; discount: number; paid: number; balance: number }[];
    payments: { id: number; receipt_code: string; amount: number; method: string; status: string; paid_at: string; invoice_code: string }[];
    waivers: { id: number; label: string; percent: number; note: string | null; approved_by: string | null; year_label: string }[];
    reminders: { id: number; channel: string; message: string; amount: number; created_by: string; created_at: string }[];
    disputes: { id: number; invoice_id: number; message: string; status: string; created_at: string }[];
    wallet: number | null;
}
export interface StudentHit { id: number; code: string; full_name: string; class_name: string | null; balance: number }
export interface Dispute {
    id: number; invoice_id: number; message: string; status: 'open' | 'answered'; reply: string | null; replied_by: string | null; created_at: string; replied_at: string | null;
    invoice_code: string; total: number; student_id: number; student_code: string; student: string; class_name: string | null;
}
export interface PeriodRow {
    id: number; code: string; name: string; term: string; grade: number | null; open_date: string; due_date: string; status: string; note: string | null; days_left: number;
    invoices: number; students: number; expected: number; collected: number; balance: number; paid_inv: number; rate: number;
    items: { name: string; category: string; amount: number }[]; log: { action: string; detail: string; actor: string; created_at: string }[];
}
export interface WaiverRow { id: number; student_id: number; kind: string; label: string; percent: number; note: string | null; approved_by: string | null; created_at: string; student_code: string; student: string; class_name: string | null; discount_total: number }
export interface Waivers { items: WaiverRow[]; by_kind: { kind: string; label: string; c: number }[] }
export interface CashItem { id: number; receipt_code: string; amount: number; method: string; reference: string | null; paid_at: string; confirmed_by: string | null; student_code: string; student: string; invoice_code: string }
export interface Closing { id: number; close_date: string; receipts: number; total_collected: number; cash_expected: number; cash_counted: number; diff: number; note: string | null; closed_by: string; created_at: string }
export interface Cashbook {
    date: string; items: CashItem[]; total: number; receipts: number; by_method: { key: string; label: string; amount: number }[];
    by_staff: { name: string; count: number; amount: number }[]; cash_expected: number; closing: Closing | null; closings: Closing[];
}
export interface Report {
    year: { id: number; label: string } | null; term: string; generated_at: string; kpi: Kpi; by_grade: GradeRow[]; by_term: TermRow[]; by_method: MethodRow[];
    by_category: CatRow[]; classes: ClassRow[]; aging: AgingRow[]; school: Record<string, string>;
}
export interface LogRow { id: number; actor: string; action: string; summary: string; created_at: string }
export interface ReminderRow { id: number; student_id: number; channel: string; message: string; amount: number; created_by: string; created_at: string; student_code: string; student: string }