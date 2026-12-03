import { getStudentToken } from '@/hooks/useCurrentStudent';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';

export class LgError extends Error {
    status: number;
    constructor(m: string, status: number) { super(m); this.name = 'LgError'; this.status = status; }
}

type Q = Record<string, string | number | boolean | null | undefined>;
export interface Res<T> { data: T; meta?: any; totals?: any }

export async function call<T = any>(path: string, opts: { method?: 'GET' | 'PUT' | 'POST'; body?: unknown; query?: Q } = {}): Promise<Res<T>> {
    const token = getStudentToken();
    if (!token) throw new LgError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 401);
    const qs = new URLSearchParams();
    Object.entries(opts.query ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) qs.set(k, v === true ? '1' : String(v)); });
    let res: Response;
    try {
        res = await fetch(`${API}/hs/ledger${path ? `/${path}` : ''}${qs.toString() ? `?${qs}` : ''}`, {
            method: opts.method ?? 'GET', cache: 'no-store',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        });
    } catch { throw new LgError('Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.', 0); }
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = res.status === 404 && !j?.message ? 'Máy chủ chưa có API Lịch sử giao dịch (chưa dán route vào routes/api.php).' : res.status >= 500 ? 'Máy chủ gặp sự cố. Nếu báo thiếu bảng, hãy import file student_ledger_module.sql.' : j?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
        throw new LgError(msg, res.status);
    }
    return { data: j.data as T, meta: j.meta, totals: j.totals };
}

/* ---------- kiểu dữ liệu ---------- */
export type Kind = 'fee' | 'topup' | 'wallet_pay' | 'refund' | 'other';
export type Status = 'success' | 'pending' | 'failed' | 'cancelled';
export interface Row {
    key: string; source: 'payment' | 'wallet'; id: number; kind: Kind; direction: 'in' | 'out'; amount: number; method: string | null; method_label: string;
    status: Status; status_label: string; title: string; subtitle: string; ref: string | null; invoice_id: number | null; invoice_code: string | null; at: string;
    reason: string | null; note: string | null; starred: boolean; balance_after?: number | null;
}
export interface DueItem { id: number; code: string; title: string; due_date: string; total: number; paid: number; pending: number; remaining: number; days_left: number; overdue: boolean; awaiting: boolean }
export interface MonthRange { from: string; to: string; end: string; label: string; has_prev: boolean; has_next: boolean }
export interface Overview {
    student: { id: number; code: string }; balance: number;
    fee: { paid: number; pending_amount: number; pending_count: number; rejected_count: number; billed: number; outstanding: number; overdue: number; overdue_count: number };
    wallet: { topup: number; spent: number; refund: number; pending_topup: number };
    total_count: number; starred_count: number; months: { month: string; fee: number; topup: number; spent: number }[]; range: MonthRange; by_method: { method: string; amount: number }[]; due: DueItem[]; recent: Row[];
}
export interface Detail {
    item: Row; balance: number; student: { code: string; name: string };
    invoice: { id: number; code: string; title: string; total: number; paid: number; remaining: number; due_date: string } | null;
    timeline: { at: string; text: string; actor: string | null }[];
    actions: { can_cancel: boolean; can_print: boolean; continue_url: string | null; invoice_url: string | null };
}
export interface Statement {
    student: { code: string; name: string }; from: string | null; to: string | null; opening_balance: number; closing_balance: number; wallet_in: number; wallet_out: number; fee_paid: number; rows: Row[]; generated_at: string;
}
export interface Filters { q: string; kind: string; status: string; method: string; from: string; to: string; min: string; max: string; starred: boolean; sort: string }
export const F0: Filters = { q: '', kind: '', status: '', method: '', from: '', to: '', min: '', max: '', starred: false, sort: 'new' };

export const api = {
    overview: (end?: string | null) => call<Overview>('overview', { query: { end } }).then((r) => r.data),
    list: (f: Filters, page: number, all = false) => call<Row[]>('', { query: { ...f, page, per_page: 15, all } }).then((r) => ({ rows: r.data ?? [], meta: r.meta as { total: number; page: number; per_page: number; last_page: number }, totals: r.totals as { in: number; out: number; count: number } })),
    pulse: () => call<{ items: { key: string; status: Status; status_label: string; title: string; amount: number; direction: 'in' | 'out' }[]; balance: number }>('pulse').then((r) => r.data),
    detail: (source: string, id: number) => call<Detail>(`${source}/${id}`).then((r) => r.data),
    note: (source: string, id: number, body: { note?: string; starred?: boolean }) => call<{ note: string | null; starred: boolean }>(`${source}/${id}/note`, { method: 'PUT', body }).then((r) => r.data),
    statement: (from: string, to: string) => call<Statement>('statement', { query: { from, to } }).then((r) => r.data),
};

/* ---------- định dạng ---------- */
export const vnd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${Math.round(n).toLocaleString('vi-VN')} đ`);
export const signed = (r: Pick<Row, 'amount' | 'direction'>) => `${r.direction === 'in' ? '+' : '−'}${vnd(r.amount)}`;
export const fmtDate = (d?: string | null) => { const m = d ? /^(\d{4})-(\d{2})-(\d{2})/.exec(d) : null; return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'; };
export const fmtTime = (d?: string | null) => { const m = d ? /(\d{2}):(\d{2})/.exec(d.slice(10)) : null; return m ? `${m[1]}:${m[2]}` : ''; };
export const fmtDT = (d?: string | null) => (d ? `${fmtTime(d)} ${fmtDate(d)}`.trim() : '—');
export const toISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function dayLabel(d: string): string {
    const day = d.slice(0, 10);
    const t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
    return day === toISO(t) ? 'Hôm nay' : day === toISO(y) ? 'Hôm qua' : fmtDate(day);
}

export const KIND: Record<Kind, { label: string; icon: 'send' | 'arrowD' | 'arrowU' | 'undo' | 'more' }> = {
    fee: { label: 'Nộp học phí', icon: 'send' }, topup: { label: 'Nạp ví', icon: 'arrowD' }, wallet_pay: { label: 'Trừ ví học phí', icon: 'arrowU' }, refund: { label: 'Hoàn tiền', icon: 'undo' }, other: { label: 'Khác', icon: 'more' },
};
export const METHODS: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử', momo: 'MoMo', vnpay: 'VNPay', wallet: 'Ví học phí' };