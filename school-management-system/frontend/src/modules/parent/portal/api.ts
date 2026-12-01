import type { Academics, Attendance, Fees, Leaves, Me, Messages, NoticePage, Overview, Profile, Timetable } from './types';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
// NEXT_PUBLIC_API_URL có thể đã kết thúc bằng /v1 (…/api/v1) hoặc chưa (…/api): không để lặp v1.
const BASE = /\/v\d+$/.test(API) ? `${API}/parent-portal` : `${API}/v1/parent-portal`;
const TOKEN_KEY = process.env.NEXT_PUBLIC_PARENT_TOKEN_KEY || 'token';

export class ApiError extends Error {
    constructor(message: string, public status: number, public errors: Record<string, string | string[]> = {}) { super(message); }
}

/** Dạng token Sanctum: "12|abcDEF…" hoặc chuỗi ngẫu nhiên dài. */
const SANCTUM = /^\d+\|[A-Za-z0-9]{20,}$/;
const LONG = /^[A-Za-z0-9._\-|]{32,}$/;

/** Tìm token trong một giá trị bất kỳ (chuỗi thường, JSON lồng nhau). */
const harvest = (raw: string | null, out: string[], depth = 0) => {
    if (!raw || depth > 4) return;
    let v = raw.trim().replace(/^"|"$/g, '').replace(/^Bearer\s+/i, '');
    if (v.startsWith('{') || v.startsWith('[')) {
        try {
            const walk = (o: unknown, key = ''): void => {
                if (typeof o === 'string') {
                    if (SANCTUM.test(o) || (/token/i.test(key) && LONG.test(o))) harvest(o, out, depth + 1);
                } else if (o && typeof o === 'object') {
                    Object.entries(o as Record<string, unknown>).forEach(([k, x]) => walk(x, k));
                }
            };
            walk(JSON.parse(v));
        } catch { /* không phải JSON */ }
        return;
    }
    if (SANCTUM.test(v) && !out.includes(v)) out.unshift(v); // token Sanctum rõ ràng thì ưu tiên
    else if (LONG.test(v) && !out.includes(v)) out.push(v);
};

/** Gom các ứng viên token (tên khóa khác nhau tùy trang đăng nhập). */
const tokenCandidates = (): string[] => {
    const out: string[] = [];
    const scan = (st: Storage, onlyTokenKeys: boolean) => {
        for (let i = 0; i < st.length; i++) {
            const k = st.key(i) ?? '';
            if (/csrf|refresh|theme|lang/i.test(k)) continue;
            if (onlyTokenKeys && !/token|auth|session|jwt|bearer/i.test(k)) continue;
            harvest(st.getItem(k), out);
        }
    };
    try {
        // Khóa chính do trang đăng nhập lưu: chấp nhận mọi dạng chuỗi (không kiểm tra độ dài/ký tự).
        [TOKEN_KEY, 'token'].forEach((k) => {
            const raw = localStorage.getItem(k);
            if (!raw) return;
            let v = raw.trim().replace(/^"|"$/g, '').replace(/^Bearer\s+/i, '');
            if (v.startsWith('{')) { try { const o = JSON.parse(v); v = String(o.token ?? o.access_token ?? ''); } catch { return; } }
            if (v.length >= 8 && !out.includes(v)) out.unshift(v);
        });
        harvest(localStorage.getItem(TOKEN_KEY), out);
        scan(localStorage, true); scan(sessionStorage, true);
        scan(localStorage, false); scan(sessionStorage, false);
        document.cookie.split(';').forEach((c) => { const [k, ...v] = c.split('='); if (/token|auth/i.test(k)) harvest(decodeURIComponent(v.join('=')), out); });
    } catch { /* bỏ qua */ }
    return out.slice(0, 6);
};

type Params = Record<string, string | number | null | undefined>;

async function call<T>(method: 'GET' | 'POST', path: string, params: Params = {}, body?: unknown): Promise<T> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') qs.set(k, String(v)); });
    const tokens = tokenCandidates();
    if (tokens.length === 0) {
        throw new ApiError('Trình duyệt chưa có mã đăng nhập (localStorage.token trống). Vui lòng đăng xuất rồi đăng nhập lại bằng tài khoản phụ huynh.', 401);
    }
    let res: Response | null = null;
    for (const token of tokens.length ? tokens : [null]) {
        try {
            res = await fetch(`${BASE}/${path}${qs.toString() ? `?${qs}` : ''}`, {
                method,
                headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: body ? JSON.stringify(body) : undefined,
            });
        } catch {
            throw new ApiError('Không kết nối được máy chủ. Vui lòng kiểm tra mạng hoặc báo nhà trường.', 0);
        }
        if (res.status !== 401) break; // thử token khác nếu bị từ chối
    }
    if (!res) throw new ApiError('Không kết nối được máy chủ.', 0);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
        const msg = json.message || (res.status === 401 ? 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' : `Lỗi ${res.status}`);
        throw new ApiError(json.reason ? `${msg} (${json.reason})` : msg, res.status, json.errors || {});
    }
    return json.data as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Đã có lỗi xảy ra');
export const fieldErrors = (e: unknown): Record<string, string> => {
    if (!(e instanceof ApiError)) return {};
    return Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
};

export const api = {
    me: () => call<Me>('GET', 'me'),
    overview: (c: number) => call<Overview>('GET', 'overview', { child_id: c }),
    academics: (c: number, year_id?: number | null, semester?: number | null) => call<Academics>('GET', 'academics', { child_id: c, year_id, semester }),
    attendance: (c: number, month?: string) => call<Attendance>('GET', 'attendance', { child_id: c, month }),
    timetable: (c: number) => call<Timetable>('GET', 'timetable', { child_id: c }),
    fees: (c: number) => call<Fees>('GET', 'fees', { child_id: c }),
    profile: (c: number) => call<Profile>('GET', 'profile', { child_id: c }),
    notices: (filter: string, page: number) => call<NoticePage>('GET', 'notices', { filter, page }),
    readNotice: (id: number) => call<{ unread: number }>('POST', `notices/${id}/read`),
    readAll: () => call<{ unread: number }>('POST', 'notices/read-all'),
    messages: (c: number) => call<Messages>('GET', 'messages', { child_id: c }),
    sendMessage: (c: number, body: string) => call<{ id: number }>('POST', 'messages', { child_id: c }, { body }),
    leaves: (c: number) => call<Leaves>('GET', 'leaves', { child_id: c }),
    createLeave: (c: number, b: { from_date: string; to_date: string; leave_type: string; reason: string }) => call<{ id: number }>('POST', 'leaves', { child_id: c }, b),
    cancelLeave: (c: number, id: number) => call<{ id: number }>('POST', `leaves/${id}/cancel`, { child_id: c }),
};