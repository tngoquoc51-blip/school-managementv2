/**
 * Bộ gọi API riêng cho trang Giáo án (Cổng Giáo viên) – không phụ thuộc file nào khác của dự án.
 * - Dùng lại địa chỉ API & token mà Sổ đầu bài đã dò được (khóa ll_*), nên thường chạy ngay không cần cấu hình.
 * - Gặp 401 thì thử token kế tiếp; token chạy được sẽ được nhớ cho lần sau.
 */
const ENV = process.env.NEXT_PUBLIC_API_URL || '';
const K_BASE = 'gn_api_base';
const K_TOKEN = 'gn_token_ok';
const DEFAULT_BASE = 'http://127.0.0.1:8000/api/v1';
const PREFIX = process.env.NEXT_PUBLIC_TEACHER_PREFIX || '/gv/teacher';

export const CANDIDATES: string[] = Array.from(new Set([
    ENV, 'http://127.0.0.1:8000/api/v1', 'http://127.0.0.1:8000/api', 'http://localhost:8000/api/v1', 'http://localhost:8000/api',
].filter(Boolean).map((s) => s.replace(/\/+$/, ''))));

const ls = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };

export const getBase = (): string => {
    if (typeof window !== 'undefined') { const v = ls(K_BASE) || ls('ll_api_base'); if (v) return v; }
    return (ENV || DEFAULT_BASE).replace(/\/+$/, '');
};
export const setBase = (base: string) => { try { localStorage.setItem(K_BASE, base.replace(/\/+$/, '')); } catch { /* bỏ qua */ } };

export function tokenCandidates(): string[] {
    if (typeof window === 'undefined') return [];
    const out: string[] = [];
    const add = (v?: string | null) => { const t = (v ?? '').replace(/^"|"$/g, '').trim(); if (t && !out.includes(t)) out.push(t); };
    try { add(sessionStorage.getItem(K_TOKEN)); add(sessionStorage.getItem('ll_token_ok')); } catch { /* bỏ qua */ }
    for (const k of ['staff_token', 'gv_token', 'bgh_token', 'sm_staff_token', 'token', 'access_token', 'auth_token', 'accessToken', 'jwt']) {
        add(ls(k)); try { add(sessionStorage.getItem(k)); } catch { /* bỏ qua */ }
    }
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i) as string;
            if (/token/i.test(k) && !/csrf|refresh|fcm|push|_ok$/i.test(k)) { const v = localStorage.getItem(k); if (v && v.length > 8) add(v); }
        }
        const u = JSON.parse(localStorage.getItem('user') || '{}');
        if (u?.token) add(String(u.token));
    } catch { /* bỏ qua */ }
    add('demo-token');
    return out;
}

export class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) { super(message); this.name = 'ApiError'; this.status = status; }
}

const hasVi = (s: string) => /[\u00C0-\u1EF9]/.test(s);
type Query = Record<string, string | number | boolean | null | undefined>;
export interface Res<T> { data: T; message?: string; meta?: any }

async function send(url: string, method: string, body: unknown, form: FormData | undefined, token: string, ms: number): Promise<Response> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
        const headers: Record<string, string> = { Accept: 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        if (!form) headers['Content-Type'] = 'application/json';
        return await fetch(url, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined), signal: ctrl.signal });
    } finally { clearTimeout(timer); }
}

let autoProbed = false;
export type Scope = 'teacher' | 'bgh';
const rootOf = (scope?: Scope) => (scope === 'bgh' ? '/gv/ln' : `${PREFIX}/lesson-notes`);

export async function call<T = any>(path: string, opts: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; form?: FormData; query?: Query; timeout?: number; scope?: Scope } = {}): Promise<Res<T>> {
    const baseUsed = getBase();
    const qs = new URLSearchParams();
    Object.entries(opts.query ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') qs.set(k, String(v)); });
    const url = `${getBase()}${rootOf(opts.scope)}${path ? `/${path.replace(/^\//, '')}` : ''}${qs.toString() ? `?${qs}` : ''}`;
    const tokens = tokenCandidates();
    const list = tokens.length ? tokens : [''];

    let res: Response | null = null;
    let used = '';
    for (const t of list) {
        try {
            res = await send(url, opts.method ?? 'GET', opts.body, opts.form, t, opts.timeout ?? 60000);
        } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') throw new ApiError('Máy chủ phản hồi quá chậm. Vui lòng thử lại.', 0);
            throw new ApiError('Không kết nối được máy chủ API. Hãy kiểm tra Laragon đã bật và backend đang chạy.', 0);
        }
        used = t;
        if (res.status !== 401) break;
    }
    const r = res as Response;
    // 404 thường do sai địa chỉ gốc (/api hay /api/v1): tự dò một lần rồi gọi lại, không cần người dùng làm gì.
    if (r.status === 404 && !autoProbed) {
        autoProbed = true;
        const found = await probeBase();
        if (found && found !== baseUsed) return call<T>(path, opts);
    }
    if (r.ok && used) { try { sessionStorage.setItem(K_TOKEN, used); } catch { /* bỏ qua */ } }

    const json = await r.json().catch(() => ({}));
    if (!r.ok) {
        const first = json?.errors ? (Object.values(json.errors as Record<string, string[]>)[0]?.[0] ?? '') : '';
        const msg: string = json?.message && hasVi(json.message) ? json.message : first;
        const fb = r.status === 401 ? 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Hãy đăng xuất rồi đăng nhập lại.'
            : r.status === 403 ? 'Tài khoản không có quyền thực hiện thao tác này.'
                : r.status === 404 ? 'Máy chủ chưa có API Giáo án (chưa dán dòng route vào routes/api.php hoặc sai địa chỉ API).'
                    : r.status === 413 ? 'Tệp quá lớn so với cấu hình máy chủ.'
                        : r.status === 419 || r.status === 422 ? 'Dữ liệu gửi lên không hợp lệ.'
                            : r.status >= 500 ? 'Máy chủ gặp sự cố. Xem backend/storage/logs/laravel.log. Nếu báo thiếu bảng, hãy import file lesson_notes_module.sql.' : 'Đã có lỗi xảy ra.';
        throw new ApiError(msg || fb, r.status);
    }
    return { data: json.data as T, message: json.message, meta: json.meta };
}

/** Tự dò địa chỉ API đang chạy và ghi nhớ. Trả về địa chỉ tìm được hoặc null. */
export async function probeBase(): Promise<string | null> {
    const tokens = tokenCandidates();
    const list = tokens.length ? tokens : [''];
    for (const base of CANDIDATES) {
        for (const t of list) {
            try {
                const res = await send(`${base}${PREFIX}/lesson-notes/meta`, 'GET', undefined, undefined, t, 4000);
                if (res.status === 200 || res.status === 403) { setBase(base); return base; }
                if (res.status !== 401) break;
            } catch { break; }
        }
    }
    return null;
}

/** Tải tệp đính kèm từ kho riêng tư: gửi kèm token, nhận về dạng blob rồi lưu xuống máy (không có đường dẫn công khai). */
export async function downloadFile(path: string, filename: string, scope: Scope = 'teacher'): Promise<void> {
    const url = `${getBase()}${rootOf(scope)}/${path.replace(/^\//, '')}`;
    const tokens = tokenCandidates();
    let res: Response | null = null;
    for (const t of tokens.length ? tokens : ['']) {
        try {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 180000);
            const headers: Record<string, string> = {};
            if (t) headers.Authorization = `Bearer ${t}`;
            res = await fetch(url, { headers, signal: ctrl.signal }).finally(() => clearTimeout(timer));
        } catch {
            throw new ApiError('Không kết nối được máy chủ để tải tệp.', 0);
        }
        if (res.status !== 401) break;
    }
    const r = res as Response;
    if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new ApiError(j?.message && hasVi(j.message) ? j.message : r.status === 404 ? 'Không tìm thấy tệp hoặc bạn không có quyền tải.' : 'Chưa tải được tệp.', r.status);
    }
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}