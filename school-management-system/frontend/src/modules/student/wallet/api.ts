import type { Ledger, OrderView, PayResult, Payable, Receipt, Summary, TopupResult } from './types';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const BASE = `${API}/hs/wallet`;

export class ApiError extends Error {
    constructor(message: string, public status: number, public errors: Record<string, string | string[]> = {}) { super(message); }
}

/** Mã đăng nhập học sinh: cùng cách lấy với các trang cổng học sinh khác (hs_token hoặc token). */
const token = (): string => {
    try {
        const v = localStorage.getItem('hs_token') || localStorage.getItem('token') || '';
        return v.trim().replace(/^"|"$/g, '').replace(/^Bearer\s+/i, '');
    } catch { return ''; }
};

type Params = Record<string, string | number | null | undefined>;

async function call<T>(method: 'GET' | 'POST', path: string, params: Params = {}, body?: unknown): Promise<T> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') qs.set(k, String(v)); });
    const t = token();
    if (!t) throw new ApiError('Chưa có mã đăng nhập. Vui lòng đăng xuất rồi đăng nhập lại bằng tài khoản học sinh.', 401);
    let res: Response;
    try {
        res = await fetch(`${BASE}/${path}${qs.toString() ? `?${qs}` : ''}`, {
            method,
            headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${t}` },
            body: body ? JSON.stringify(body) : undefined,
        });
    } catch {
        throw new ApiError('Không kết nối được máy chủ. Vui lòng kiểm tra mạng hoặc báo nhà trường.', 0);
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
        const first = json.errors && typeof json.errors === 'object' ? Object.values(json.errors as Record<string, string[] | string>)[0] : null;
        const msg = (Array.isArray(first) ? first[0] : first) || json.message || (res.status === 401 ? 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' : `Lỗi ${res.status}`);
        throw new ApiError(String(msg), res.status, json.errors || {});
    }
    return json.data as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Đã có lỗi xảy ra');

export const api = {
    summary: () => call<Summary>('GET', 'summary'),
    ledger: (f: { type?: string; status?: string; month?: string; q?: string; page?: number }) => call<Ledger>('GET', 'ledger', f),
    receipt: (id: number) => call<Receipt>('GET', `tx/${id}`),
    topup: (amount: number, method: 'momo' | 'vnpay') => call<TopupResult>('POST', 'topup', {}, { amount, method }),
    order: (ref: string) => call<OrderView>('GET', `orders/${encodeURIComponent(ref)}`),
    cancelOrder: (ref: string) => call<OrderView>('POST', `orders/${encodeURIComponent(ref)}/cancel`, {}, {}),
    invoices: () => call<Payable>('GET', 'invoices'),
    pay: (invoice_id: number, amount: number) => call<PayResult>('POST', 'pay', {}, { invoice_id, amount }),
};