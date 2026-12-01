import type { Meta } from '@/modules/admin/categories/types';

export type { Meta };
export type Direction = 'in' | 'out' | 'transfer';
export type VoucherStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'void';
export type AccountType = 'cash' | 'bank' | 'ewallet';

export interface Account {
    id: number; code: string; name: string; type: AccountType; bank_name: string | null; account_no: string | null; account_holder: string | null;
    methods: string[]; opening_balance: number; opening_date: string; color: string | null; note: string | null; sort_order: number; is_active: boolean;
    total_in: number; total_out: number; balance: number; entries: number; last_at: string | null;
}
export interface Category { id: number; code: string; name: string; direction: 'in' | 'out'; color: string | null; is_system: boolean; is_active: boolean; sort_order: number; vouchers: number }

export interface Lookups {
    accounts: Account[]; categories: Category[]; methods: Record<string, string>; account_types: Record<string, string>;
    directions: Record<string, string>; statuses: Record<string, string>; denominations: number[]; actor: string;
}

export interface LedgerRow {
    entry_key: string; account_id: number; account_name: string; account_code: string; account_type: AccountType; account_color: string | null;
    entry_at: string; entry_date: string; direction: 'in' | 'out'; amount: number; source: 'payment' | 'voucher' | 'transfer'; source_id: number; code: string | null;
    category_code: string; category_name: string; category_color: string | null; counterparty: string | null; description: string | null; method: string | null;
    student_id: number | null; reference: string | null; balance: number;
}
export interface LedgerSummary { total_in: number; total_out: number; net: number; count: number }

export interface Voucher {
    id: number; code: string; direction: Direction; account_id: number; account_name: string; account_color: string | null; to_account_id: number | null; to_account_name: string | null;
    category_id: number | null; category_name: string | null; category_color: string | null; category_code: string | null; amount: number; voucher_at: string;
    counterparty: string | null; student_id: number | null; student_name: string | null; student_code: string | null; description: string; reference: string | null;
    status: VoucherStatus; created_by: string | null; submitted_at: string | null; approved_by: string | null; approved_at: string | null; reject_reason: string | null;
    void_reason: string | null; voided_by: string | null; voided_at: string | null; created_at: string;
    log?: { action: string; detail: string | null; actor: string; created_at: string }[];
}
export interface VoucherInput {
    direction: Direction; account_id: number; to_account_id?: number | null; category_id?: number | null; amount: number; voucher_at: string;
    counterparty?: string | null; student_id?: number | null; description: string; reference?: string | null; mode: 'draft' | 'submit' | 'post';
}

export interface Overview {
    range: { from: string; to: string; prev_from: string; prev_to: string };
    accounts: Account[]; total_balance: number;
    today: { in: number; out: number; count: number }; period: { in: number; out: number; net: number; count: number }; prev: { in: number; out: number };
    daily: { date: string; in: number; out: number }[];
    by_category: { direction: 'in' | 'out'; code: string; name: string; color: string | null; total: number; count: number }[];
    by_method: { method: string; total: number; count: number }[];
    pending_payments: { count: number; amount: number }; pending_vouchers: { count: number; amount: number }; draft_vouchers: number;
    open_shifts: { id: number; account_id: number; account_name: string; opened_at: string; opened_by: string }[];
    recent_counts: { id: number; counted_at: string; system_balance: number; counted_amount: number; diff_amount: number; account_name: string }[];
    recent: LedgerRow[];
    budgets: BudgetRow[]; active_accounts: number;
}
export interface BudgetRow { category_id: number; code: string; name: string; color: string | null; limit: number; spent: number; percent: number | null }

export interface Shift {
    id: number; account_id: number; account_name: string; account_color: string | null; opened_at: string; opened_by: string; opening_amount: number;
    closed_at: string | null; closed_by: string | null; total_in: number; total_out: number; expected_amount: number | null; counted_amount: number | null; diff_amount: number | null;
    status: 'open' | 'closed'; note: string | null; live_in?: number; live_out?: number; live_balance?: number;
}
export interface CountRow { id: number; account_id: number; account_name: string; shift_id: number | null; counted_at: string; counted_by: string; system_balance: number; counted_amount: number; diff_amount: number; denominations: Record<string, number> | null; note: string | null }

export interface PendingPayment {
    id: number; receipt_code: string; amount: number; method: string; reference: string | null; payer_note: string | null; paid_at: string; created_at: string;
    invoice_code: string; invoice_title: string; student_id: number; student_code: string; full_name: string; class_name: string | null;
}

export interface Report {
    group: 'day' | 'month'; from: string; to: string; opening: number; closing: number; total_in: number; total_out: number;
    rows: { period: string; in: number; out: number; net: number; count: number; closing: number }[];
    by_category: { direction: 'in' | 'out'; name: string; color: string | null; total: number; count: number }[];
    by_account: { name: string; in: number; out: number }[]; best_days: { date: string; total: number }[];
}
export interface Reconcile {
    shifts: Shift[];
    summary: { closed: number; shortage: number; surplus: number; pending_payments: number; pending_amount: number; cash_outside_shift: number; cash_outside_amount: number };
}
export interface AuditRow { id: number; entity: string; entity_id: number | null; label: string | null; action: string; detail: string | null; actor: string; created_at: string }
export interface StudentLite { id: number; code: string; full_name: string }