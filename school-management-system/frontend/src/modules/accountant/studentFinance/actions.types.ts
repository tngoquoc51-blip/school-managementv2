// Đặt tại: frontend/src/modules/accountant/studentFinance/actions.types.ts
import type { Invoice, InvoiceLine } from './types';

export interface PaymentRow {
    id: number; receipt_code: string; amount: number; method: string; reference: string | null; payer_note: string | null;
    status: 'pending' | 'confirmed' | 'rejected' | 'cancelled'; paid_at: string; confirmed_by: string | null; confirmed_at: string | null;
    reject_reason: string | null; invoice_code: string; invoice_total: number; student_code: string; full_name: string; class_name: string | null;
}
export interface PaymentList {
    items: PaymentRow[];
    meta: { total: number; page: number; per_page: number; last_page: number };
    counts: Record<string, { status: string; c: number; a: number }>;
    today_total: number;
}
export interface ReceiptData {
    payment: { id: number; receipt_code: string; amount: number; method: string; reference: string | null; payer_note: string | null; status: string; paid_at: string; confirmed_by: string | null };
    invoice: Invoice; student: { id: number; code: string; full_name: string; gender: string; birth_date: string };
    class_name: string | null; year_label: string | null; lines: InvoiceLine[]; invoice_paid: number; invoice_balance: number;
    school: Record<string, string>;
}
export interface Candidate {
    id: number; code: string; full_name: string; class_name: string; grade: number;
    debt: number; overdue_amt: number; oldest_due: string | null; next_due: string | null; inv_count: number; overdue_days: number;
    last_reminder: string | null; open_promises: number; promise_date: string | null; promise_amount: number | null;
}
export interface CandidateResult { items: Candidate[]; total: number; gap_days: number; year: number; sum_debt: number }
export interface Batch {
    id: number; name: string; level: number; channel: string; subject: string; cancelled: number; created_by: string; created_at: string; note: string | null;
    total: number; queued: number; sent: number; read_count: number; cancelled_count: number; debt: number;
}