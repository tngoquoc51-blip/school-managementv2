// Đặt tại: frontend/src/modules/accountant/invoices/types.ts
import type { Invoice, Payment } from '../studentFinance/types';

export type InvState = 'paid' | 'partial' | 'unpaid' | 'overdue' | 'cancelled';

export interface InvMeta {
    current_year: number;
    years: { id: number; label: string; is_current: number }[];
    periods: { id: number; code: string; name: string; term: string; grade: number | null; status: string }[];
    classes: { id: number; name: string; grade: number }[];
    fee_items: { id: number; code: string; name: string; category: string; amount: number; unit: string; grade: number | null; is_mandatory: number }[];
}
export interface InvOverview {
    total_count: number; billed: number; collected: number; outstanding: number; overdue_amt: number; rate: number;
    c_paid: number; c_partial: number; c_unpaid: number; c_overdue: number; c_cancelled: number; c_disputes: number;
    by_term: { term: string; n: number; billed: number; collected: number }[];
    pending_payments: number; open_disputes: number;
}
export interface InvRow {
    id: number; code: string; term: string; title: string; issue_date: string; due_date: string;
    subtotal: number; discount: number; total: number; status: string; period_id: number | null;
    student_code: string; full_name: string; class_id: number | null; class_name: string | null; grade: number | null;
    paid: number; pending: number; state: InvState; open_disputes: number;
}
export interface InvList { items: InvRow[]; meta: { total: number; page: number; per_page: number; last_page: number } }
export interface PeriodRow {
    id: number; code: string; name: string; term: string; grade: number | null; open_date: string; due_date: string; status: string;
    issued_at: string | null; issued_by: string | null; invoices: number; billed: number; collected: number; overdue: number;
}
export interface DisputeItem {
    id: number; message: string; status: 'open' | 'answered'; reply: string | null; replied_by: string | null; created_at: string; replied_at: string | null;
    invoice_code: string; total: number; student_code: string; full_name: string; class_name: string | null;
}
export interface LookupStudent {
    id: number; code: string; full_name: string; class_name: string; grade: number;
    waivers: { label: string; percent: number }[]; waiver_percent: number; invoice_count: number;
}
export interface TimelineItem { t: string; type: string; title: string; detail: string | null; by: string | null }
export interface InvDetail {
    invoice: Invoice & { pending: number; school_year_id: number; period_id: number | null };
    student: { id: number; code: string; full_name: string; gender: string; birth_date: string };
    class: { id: number; name: string; grade: number } | null;
    profile: { father_name: string | null; mother_name: string | null; guardian_name: string | null } | null;
    period: { id: number; code: string; name: string; status: string } | null;
    year_label: string;
    payments: Payment[];
    disputes: { id: number; message: string; status: string; reply: string | null; replied_by: string | null; created_at: string; replied_at: string | null }[];
    timeline: TimelineItem[];
    verify: { code: string; sig: string; path: string };
    school: Record<string, string>;
}
export interface VerifyResult {
    valid: boolean; code: string; title: string; student: string; issue_date: string; due_date: string;
    total: number; paid: number; state: InvState; year_label: string; school_name: string; hotline: string;
}

export const STATE_LABEL: Record<InvState, { kind: 'ok' | 'warn' | 'bad' | 'info' | 'mut'; label: string }> = {
    paid: { kind: 'ok', label: 'Đã thanh toán' }, partial: { kind: 'info', label: 'Thanh toán một phần' },
    unpaid: { kind: 'warn', label: 'Chưa thanh toán' }, overdue: { kind: 'bad', label: 'Quá hạn' }, cancelled: { kind: 'mut', label: 'Đã hủy' },
};
export const PERIOD_STATUS: Record<string, { kind: 'ok' | 'warn' | 'bad' | 'info' | 'mut'; label: string }> = {
    draft: { kind: 'mut', label: 'Nháp' }, open: { kind: 'ok', label: 'Đang thu' }, closed: { kind: 'info', label: 'Đã đóng' }, cancelled: { kind: 'bad', label: 'Đã hủy' },
};
export const CATEGORY_LABEL: Record<string, string> = { tuition: 'Học phí', insurance: 'Bảo hiểm', fund: 'Quỹ', service: 'Dịch vụ', uniform: 'Đồng phục', other: 'Khác' };
export const SEND_CHANNELS: Record<string, string> = { inapp: 'Trong ứng dụng', email: 'Email', sms: 'SMS', zalo: 'Zalo', direct: 'Đưa trực tiếp' };