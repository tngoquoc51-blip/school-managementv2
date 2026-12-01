'use client';
// Bộ gọi API riêng cho /bgh/students (dùng chung phiên đăng nhập Ban Giám hiệu với /bgh/attendance)
const BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');
const K_OK = 'sh_token_ok';

/** Các token có thể dùng (giống trang Kế hoạch của BGH): thử lần lượt, gặp 401 thì thử token kế tiếp; cuối cùng là demo-token (chỉ chạy khi APP_ENV=local). */
function tokenCandidates(): string[] {
    const out: string[] = [];
    if (typeof window === 'undefined') return out;
    const add = (v?: string | null) => { const t = (v ?? '').replace(/^"|"$/g, '').trim(); if (t && !out.includes(t)) out.push(t); };
    try { add(sessionStorage.getItem(K_OK)); } catch { /* bỏ qua */ }
    for (const k of ['staff_token', 'gv_token', 'bgh_token', 'sm_staff_token', 'token', 'access_token', 'admin_token', 'auth_token', 'accessToken', 'jwt']) {
        try { add(localStorage.getItem(k) ?? sessionStorage.getItem(k)); } catch { /* bỏ qua */ }
    }
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i) as string;
            if (/token/i.test(k) && !/csrf|refresh|fcm|push|sh_token_ok/i.test(k)) { const v = localStorage.getItem(k); if (v && v.length > 8) add(v); }
        }
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        if (u?.token) add(String(u.token));
    } catch { /* bỏ qua */ }
    add('demo-token');
    return out;
}
export const getToken = (): string => tokenCandidates()[0] ?? '';

export class ApiError extends Error {
    constructor(m: string, public status: number, public errors?: Record<string, string[]> | null) { super(m); }
}
export type Meta = { total: number; page: number; pages: number; per: number };
export type R<T> = { data: T; meta?: Meta; message?: string };

export async function api<T = any>(path: string, o: { method?: string; body?: unknown; q?: Record<string, string | number | undefined | null> } = {}): Promise<R<T>> {
    const p = new URLSearchParams();
    Object.entries(o.q ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); });
    const url = `${BASE}/gv/bgh-students${path ? '/' + path : ''}${p.toString() ? '?' + p : ''}`;
    let res: Response | null = null;
    const tokens = tokenCandidates();
    let used = '';
    for (const tk of tokens.length ? tokens : ['']) {
        try {
            res = await fetch(url, {
                method: o.method ?? 'GET',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${tk}` },
                body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
            });
        } catch { throw new ApiError('Không kết nối được máy chủ. Hãy kiểm tra backend (php artisan serve) đang chạy.', 0); }
        used = tk;
        if (res.status !== 401) break; // 401 → thử token kế tiếp
    }
    if (!res) throw new ApiError('Không kết nối được máy chủ.', 0);
    if (res.ok && used) { try { sessionStorage.setItem(K_OK, used); } catch { /* bỏ qua */ } }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
        const first = j?.errors ? Object.values(j.errors as Record<string, string[]>)[0]?.[0] : '';
        const fb = res.status === 401 ? 'Phiên đăng nhập Ban Giám hiệu đã hết hạn hoặc chưa đăng nhập.' : res.status === 403 ? 'Chỉ Ban Giám hiệu mới dùng được chức năng này.'
            : res.status === 404 ? 'Backend chưa có API này (chưa dán route hoặc chưa chạy migrate).' : 'Có lỗi xảy ra, vui lòng thử lại.';
        throw new ApiError(j?.message || first || fb, res.status, j?.errors);
    }
    return j as R<T>;
}

/* ---------- kiểu dữ liệu ---------- */
export type Cls = { id: number; grade: number; name: string; capacity: number; students: number; teacher: string | null; teacher_code: string | null; reserve: boolean };
export type Hub = {
    year: { id: number; label: string; start: number }; classes: Cls[]; next_code: string;
    kpi: { students: number; main_capacity: number; main_students: number; reserve_students: number; total_capacity: number; alumni: number };
    alumni_years: { year: number; count: number }[]; rules: { cap: number; intake_grade10: number; retention_years: number };
};
export type Stu = { id: number; code: string; full_name: string; gender: string; birth_date: string; admission_year: number; class_id?: number; class_name?: string; grade?: number; reserve?: boolean;
    graduation_year?: number; last_class?: string | null; archived?: boolean };

export const fmtDate = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
export const initials = (n: string) => n.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();