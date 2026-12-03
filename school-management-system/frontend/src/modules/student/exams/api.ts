import { getStudentToken } from '@/hooks/useCurrentStudent';
import type { Overview, PeriodDetail, Pref, Task, Ticket } from './types';

/** Địa chỉ gốc API: ưu tiên NEXT_PUBLIC_API_URL (có thể kết thúc bằng /api hoặc /api/v1), nếu không thì tự đoán theo tên miền đang mở. */
function origin(): string {
    const env = (process.env.NEXT_PUBLIC_API_URL || '').trim();
    if (env) return env.replace(/\/+$/, '').replace(/\/api(\/v1)?$/, '');
    if (typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return '';
    return 'http://127.0.0.1:8000';
}
const BASE = () => origin() + '/api/v1/studentexams';

export class ApiError extends Error {
    constructor(message: string, public status = 0) { super(message); }
}
export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e || 'Có lỗi xảy ra'));

function tokens(): string[] {
    const out: string[] = [];
    try { const t = getStudentToken(); if (t) out.push(String(t)); } catch { /* bỏ qua */ }
    if (typeof window !== 'undefined') {
        for (const st of [window.localStorage, window.sessionStorage]) {
            try {
                for (let i = 0; i < st.length; i++) {
                    const k = st.key(i) || '';
                    if (/token/i.test(k) && !/(gv|staff|teacher|admin)/i.test(k)) { const v = st.getItem(k); if (v && v.length > 20 && !v.startsWith('{') && !out.includes(v)) out.push(v); }
                }
            } catch { /* bỏ qua */ }
        }
    }
    return out;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const list = tokens();
    if (!list.length) throw new ApiError('Bạn chưa đăng nhập. Hãy đăng nhập lại bằng tài khoản học sinh.', 401);
    let last: ApiError = new ApiError('Không kết nối được máy chủ');
    for (const t of list) {
        let res: Response;
        try {
            res = await fetch(BASE() + path, {
                method, headers: { Accept: 'application/json', Authorization: 'Bearer ' + t, ...(body ? { 'Content-Type': 'application/json' } : {}) },
                body: body ? JSON.stringify(body) : undefined,
            });
        } catch { throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng hoặc địa chỉ API.'); }
        let j: { success?: boolean; message?: string; data?: unknown } = {};
        try { j = await res.json(); } catch { /* không phải JSON */ }
        if (res.status === 401) { last = new ApiError(j.message || 'Phiên đăng nhập hết hạn, vui lòng đăng nhập lại', 401); continue; }
        if (!res.ok || j.success === false) throw new ApiError(j.message || `Lỗi máy chủ (${res.status})`, res.status);
        return j.data as T;
    }
    throw last;
}

export const api = {
    overview: (yearId?: number | null) => call<Overview>('GET', '/overview' + (yearId ? `?year_id=${yearId}` : '')),
    period: (id: number) => call<PeriodDetail>('GET', `/periods/${id}`),
    ticket: (id: number) => call<Ticket>('GET', `/periods/${id}/ticket`),
    pref: (itemId: number, p: Pref) => call<{ schedule_id: number; remind: boolean; prepared: boolean; note: string | null }>('PUT', `/items/${itemId}/pref`, p),
    addTask: (periodId: number, title: string) => call<{ id: number; tasks: Task[] }>('POST', `/periods/${periodId}/tasks`, { title }),
    setTask: (id: number, p: { done?: boolean; title?: string }) => call<{ id: number }>('PUT', `/tasks/${id}`, p),
    delTask: (id: number) => call<{ id: number }>('DELETE', `/tasks/${id}`),
};