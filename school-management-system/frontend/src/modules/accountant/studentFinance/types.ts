// Đặt tại: frontend/src/modules/accountant/studentFinance/types.ts

export interface Meta {
    current_year: number;
    years: { id: number; label: string; is_current: number }[];
    classes: { id: number; name: string; grade: number }[];
    waiver_kinds: { kind: string; label: string; percent: number }[];
    reminder_templates: { id: number; name: string; level: number; subject: string; body: string }[];
}

export interface Overview {
    students: number; billed: number; paid: number; debt: number; overdue_amt: number;
    debtors: number; overdue_students: number; waivers: number; promises: number;
    rate: number; pending_payments: number; open_disputes: number;
}

export interface StudentRow {
    id: number; code: string; full_name: string; gender: string; birth_date: string;
    class_id: number; class_name: string; grade: number;
    billed: number; paid: number; debt: number; overdue_amt: number; oldest_due: string | null;
    invoice_count: number; has_waiver: number; open_promises: number;
}

export interface ListResult {
    items: StudentRow[];
    meta: { total: number; page: number; per_page: number; last_page: number };
}

export type InvoiceState = 'paid' | 'partial' | 'unpaid' | 'overdue' | 'cancelled';

export interface InvoiceLine { id: number; description: string; quantity: number; unit_price: number; discount: number; amount: number }
export interface Invoice {
    id: number; code: string; term: string; title: string; issue_date: string; due_date: string;
    subtotal: number; discount: number; total: number; paid: number; balance: number;
    status: string; state: InvoiceState; note: string | null; lines: InvoiceLine[];
}
export interface Payment {
    id: number; receipt_code: string; invoice_code: string; amount: number; method: string;
    reference: string | null; status: string; paid_at: string; confirmed_by: string | null; reject_reason: string | null;
}
export interface WalletTx { id: number; type: string; amount: number; method: string | null; status: string; title: string | null; created_at: string }
export interface Waiver { id: number; kind: string; label: string; percent: number; note: string | null; approved_by: string | null; created_at: string }
export interface DebtNote {
    id: number; kind: 'note' | 'contact' | 'promise'; channel: string | null; note: string;
    promise_date: string | null; promise_amount: number | null; status: string;
    created_by: string; created_at: string; resolved_by: string | null; resolved_at: string | null;
}
export interface Reminder { id: number; level: number; channel: string; subject: string; body: string; debt_amount: number; overdue_days: number; status: string; created_by: string; created_at: string; sent_at: string | null }
export interface Dispute { id: number; invoice_code: string; message: string; status: string; reply: string | null; replied_by: string | null; created_at: string; replied_at: string | null }

export interface StudentDetail {
    student: { id: number; code: string; full_name: string; gender: string; birth_date: string; admission_year: number };
    profile: { father_name: string | null; mother_name: string | null; guardian_name: string | null; guardian_relation: string | null; current_address: string | null } | null;
    class: { id: number; name: string; grade: number } | null;
    year_id: number;
    summary: { billed: number; paid: number; debt: number; overdue: number; discount: number; invoice_count: number; oldest_due: string | null };
    invoices: Invoice[]; payments: Payment[];
    wallet: { balance: number; transactions: WalletTx[] };
    waivers: Waiver[]; notes: DebtNote[]; reminders: Reminder[]; disputes: Dispute[];
    history: { id: number; label: string; billed: number; paid: number; debt: number }[];
}

/* ---------- Tiện ích định dạng ---------- */
export const fmtMoney = (n: number | null | undefined) => (Number(n || 0)).toLocaleString('vi-VN') + ' đ';
export const fmtShort = (n: number) =>
    n >= 1e9 ? (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + ' tỷ'
        : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + ' tr'
            : n.toLocaleString('vi-VN');
export const fmtDate = (d?: string | null) => {
    if (!d) return '—';
    const x = new Date(d.replace(' ', 'T'));
    return isNaN(x.getTime()) ? d : x.toLocaleDateString('vi-VN');
};
export const fmtDateTime = (d?: string | null) => {
    if (!d) return '—';
    const x = new Date(d.replace(' ', 'T'));
    return isNaN(x.getTime()) ? d : x.toLocaleString('vi-VN', { hour12: false });
};
export const METHOD_LABEL: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử', momo: 'MoMo', vnpay: 'VNPay', wallet: 'Ví HS' };
export const TERM_LABEL: Record<string, string> = { YEAR: 'Đầu năm', HK1: 'Học kỳ 1', HK2: 'Học kỳ 2' };
export const CHANNEL_LABEL: Record<string, string> = { phone: 'Điện thoại', zalo: 'Zalo', sms: 'SMS', direct: 'Trực tiếp', email: 'Email', other: 'Khác', inapp: 'Trong ứng dụng', print: 'Giấy mời' };

/** Liên kết sang các chức năng khác của cổng Kế toán — sửa lại cho đúng đường dẫn thật của bạn. */
export const ACCOUNTANT_NAV = [
    { label: 'Hồ sơ tài chính HS', href: '/accountant/students' },
    { label: 'Hóa đơn / Biên lai', href: '/accountant/invoices' },
    { label: 'Phiếu thu', href: '/accountant/students/payments' },
    { label: 'Nhắc nợ', href: '/accountant/students/reminders' },
];