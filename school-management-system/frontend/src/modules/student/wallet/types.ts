export type TabKey = 'overview' | 'topup' | 'pay' | 'history' | 'guide';
export type TxStatus = 'success' | 'pending' | 'failed';

export interface Tx {
    id: number; type: string; type_label: string; title: string; amount: number; method: string | null; method_label: string;
    status: TxStatus; status_label: string; ref: string | null; time: string;
}
export interface PendingOrder { order_ref: string; amount: number; method: string; created_at: string; expires_at: string }
export interface Summary {
    student: { code: string; name: string; class: string | null };
    balance: number; month_in: number; month_out: number; total_topup: number; total_fee: number; tx_count: number;
    series: { month: string; label: string; in: number; out: number }[];
    pending_orders: PendingOrder[]; recent: Tx[];
    limits: { min: number; max: number; daily: number; max_pending: number; today_used: number };
    gateways: { momo: boolean; vnpay: boolean; demo: boolean };
    fees: { count: number; balance: number; overdue: number };
}
export interface Ledger {
    items: Tx[]; total: number; page: number; pages: number; sum_in: number; sum_out: number; months: string[];
    types: Record<string, string>; statuses: Record<string, string>;
}
export interface Receipt extends Tx {
    student: { code: string; name: string; class: string | null }; amount_words: string; receipt_code: string;
    gateway_trans_id: string | null; paid_at: string | null;
    invoice: { code: string; title: string; receipt_code: string; status: string } | null;
    school: { name: string; address: string; hotline: string };
}
export interface TopupResult { order_ref: string; amount: number; method: string; pay_url: string | null; demo: boolean }
export interface OrderView { order_ref: string; status: 'pending' | 'paid' | 'failed' | 'cancelled' | 'expired' | 'mismatch'; amount: number; method: string; created_at: string; paid_at: string | null; balance: number }
export interface Invoice { id: number; code: string; title: string; term: string; year: string; due_date: string; total: number; paid: number; pending: number; balance: number; payable: number; overdue: boolean }
export interface Payable { items: Invoice[]; balance: number; total_balance: number; overdue_count: number; min: number }
export interface PayResult { reference: string; receipt_code: string; amount: number; invoice_code: string; remaining: number; balance: number }