import type { AuditPage, ClassDetail, DecideResult, Final, Meta, Overview, RetakeList, SearchHit, StudentDetail } from './types';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
// NEXT_PUBLIC_API_URL có thể đã kết thúc bằng /v1 hoặc chưa: không để lặp v1.
const BASE = /\/v\d+$/.test(API) ? `${API}/promotion-center` : `${API}/v1/promotion-center`;

export class ApiError extends Error {
    constructor(message: string, public status: number, public errors: Record<string, string | string[]> = {}) { super(message); }
}

const clean = (raw: string | null): string | null => {
    if (!raw) return null;
    let v = raw.trim().replace(/^"|"$/g, '').replace(/^Bearer\s+/i, '');
    if (v.startsWith('{')) { try { const o = JSON.parse(v); v = String(o.token ?? o.access_token ?? ''); } catch { return null; } }
    return v.length >= 8 ? v : null;
};

/** Gom các mã đăng nhập có thể có (mỗi cổng đăng nhập lưu một khóa khác nhau). */
const tokenCandidates = (): string[] => {
    const out: string[] = [];
    const add = (raw: string | null) => { const v = clean(raw); if (v && !out.includes(v)) out.push(v); };
    try {
        ['token', 'access_token', 'auth_token', 'staff_token', 'gv_token'].forEach((k) => { add(localStorage.getItem(k)); add(sessionStorage.getItem(k)); });
        for (const st of [localStorage, sessionStorage]) {
            for (let i = 0; i < st.length; i++) {
                const k = st.key(i) ?? '';
                if (/token|auth|jwt|bearer/i.test(k) && !/csrf|refresh/i.test(k)) add(st.getItem(k));
            }
        }
    } catch { /* bỏ qua */ }
    return out.slice(0, 6);
};

type Params = Record<string, string | number | null | undefined>;

async function raw(method: 'GET' | 'POST', path: string, params: Params, body?: unknown): Promise<Response> {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') qs.set(k, String(v)); });
    const tokens = tokenCandidates();
    if (tokens.length === 0) throw new ApiError('Trình duyệt chưa có mã đăng nhập. Vui lòng đăng xuất rồi đăng nhập lại bằng tài khoản Giáo vụ.', 401);
    let res: Response | null = null;
    for (const token of tokens) {
        try {
            res = await fetch(`${BASE}/${path}${qs.toString() ? `?${qs}` : ''}`, {
                method,
                headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}` },
                body: body ? JSON.stringify(body) : undefined,
            });
        } catch {
            throw new ApiError('Không kết nối được máy chủ. Hãy kiểm tra backend (php artisan serve) và mạng.', 0);
        }
        if (res.status !== 401) break;
    }
    return res as Response;
}

async function call<T>(method: 'GET' | 'POST', path: string, params: Params = {}, body?: unknown): Promise<T> {
    const res = await raw(method, path, params, body);
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) {
        const msg = json.message || (res.status === 401 ? 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' : `Lỗi ${res.status}`);
        throw new ApiError(json.reason ? `${msg} (${json.reason})` : msg, res.status, json.errors || {});
    }
    return json.data as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Đã có lỗi xảy ra');

export const api = {
    meta: (y?: number | null) => call<Meta>('GET', 'meta', { year_id: y }),
    overview: (y: number) => call<Overview>('GET', 'overview', { year_id: y }),
    search: (q: string, y: number) => call<SearchHit[]>('GET', 'search', { q, year_id: y }),
    classDetail: (id: number, y: number) => call<ClassDetail>('GET', `classes/${id}`, { year_id: y }),
    student: (id: number, y: number) => call<StudentDetail>('GET', `students/${id}`, { year_id: y }),
    decide: (y: number, classId: number, ids: number[], final: Final, reason: string) =>
        call<DecideResult>('POST', 'decisions', { year_id: y }, { class_id: classId, student_ids: ids, final_result: final, reason }),
    applyAuto: (y: number, classId: number) => call<{ applied: number }>('POST', `classes/${classId}/apply-auto`, { year_id: y }, {}),
    lock: (y: number, classId: number, note: string) => call<{ locked: boolean }>('POST', `classes/${classId}/lock`, { year_id: y }, { note }),
    unlock: (y: number, classId: number, note: string) => call<{ locked: boolean }>('POST', `classes/${classId}/unlock`, { year_id: y }, { note }),
    retakes: (y: number, status?: string, classId?: number | null) => call<RetakeList>('GET', 'retakes', { year_id: y, status, class_id: classId }),
    saveRetake: (id: number, score: number | null, exam_date: string | null) => call<{ status: string }>('POST', `retakes/${id}`, {}, { score, exam_date }),
    audits: (y: number, page: number, classId?: number | null) => call<AuditPage>('GET', 'audits', { year_id: y, page, class_id: classId }),
    /** Tải CSV (cần gửi kèm token nên không dùng thẻ <a> trực tiếp). */
    exportCsv: async (y: number, classId?: number | null) => {
        const res = await raw('GET', 'export', { year_id: y, class_id: classId });
        if (!res.ok) throw new ApiError(`Không xuất được file (${res.status})`, res.status);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = classId ? `xet-len-lop-${classId}.csv` : 'xet-len-lop-toan-truong.csv';
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    },
};