export type ViewKey = 'overview' | 'requests' | 'suggest' | 'approve' | 'pay' | 'report' | 'settings';
export type RStatus = 'draft' | 'pending' | 'approved' | 'paid' | 'rejected' | 'cancelled';

export interface Settings { approval_threshold: number; evidence_required_over: number; max_single_refund: number; sla_days: number }

export interface Meta {
    actor: { id: number | null; name: string; role: string; is_approver: boolean };
    reasons: Record<string, string>; methods: Record<string, string>; statuses: Record<string, string>;
    settings: Settings; school_year: { id: number; label: string } | null; today: string;
}

export interface RefundRow {
    id: number; code: string; student_id: number; student_code: string; student_name: string; class_name: string | null;
    source: 'invoice' | 'wallet'; invoice_id: number | null; invoice_code: string | null; invoice_title: string | null;
    reason: string; amount: number; payout_method: string; bank_name: string | null; bank_account_no: string | null; bank_account_name: string | null;
    offset_invoice_id: number | null; status: RStatus; note: string | null; evidence: string | null;
    requested_by: string; requested_by_id: number | null; submitted_at: string | null; approved_by: string | null; approved_at: string | null;
    decision_note: string | null; paid_by: string | null; paid_at: string | null; payout_ref: string | null; voucher_no: string | null; created_at: string;
}

export interface InvoiceState {
    id: number; code: string; title: string; status: string; student_id: number; school_year_id: number;
    total: number; paid: number; refunded: number; outstanding: number; excess: number;
}
export interface WalletState { balance: number; reserved: number; available: number }

export interface RefundDetail extends RefundRow {
    events: { id: number; action: string; actor: string; detail: string | null; created_at: string }[];
    invoice: InvoiceState | null; offset_invoice: InvoiceState | null; wallet: WalletState | null;
}

export interface RefundPage { items: RefundRow[]; total: number; sum_amount: number; page: number; per_page: number }

export interface Refundable {
    student: { id: number; code: string; full_name: string }; wallet: WalletState; invoices: InvoiceState[];
    recent: { id: number; code: string; amount: number; status: RStatus; reason: string; created_at: string }[];
}

export interface StudentHit { id: number; code: string; full_name: string; class_name: string | null }

export interface Suggestion {
    invoice_id: number; invoice_code: string; title: string; invoice_status: string; student_id: number; student_code: string; full_name: string;
    total: number; paid: number; refunded: number; excess: number; reason: string;
}

export interface Overview {
    counts: Record<RStatus, number>; amounts: { pending: number; approved: number; paid: number }; paid_this_month: number;
    overdue: number; need_bgh: number; suggestions: number;
    by_reason: { key: string; label: string; count: number; amount: number }[]; by_method: { key: string; label: string; count: number; amount: number }[];
    trend: { month: string; count: number; requested: number; paid: number }[]; recent: RefundRow[]; settings: Settings;
}

export interface Report {
    from: string; to: string; total_count: number; total_amount: number;
    by_reason: { key: string; label: string; count: number; amount: number }[]; by_method: { key: string; label: string; count: number; amount: number }[];
    monthly: { key: string; count: number; amount: number }[]; rows: RefundRow[];
}

export interface FormState {
    id?: number; student: StudentHit | null; source: 'invoice' | 'wallet'; invoice_id: number | null; reason: string; amount: number;
    payout_method: string; bank_name: string; bank_account_no: string; bank_account_name: string; offset_invoice_id: number | null;
    note: string; evidence: string;
}

export interface Ctx {
    meta: Meta; tick: number; refresh: () => void; reloadMeta: () => void; goto: (v: ViewKey) => void;
    openRequest: (id: number) => void; newRequest: (preset?: Partial<FormState>) => void; editRequest: (r: RefundRow) => void;
}