// Đặt tại: frontend/src/modules/student/subjects/api.ts
import { getStudentToken } from '@/hooks/useCurrentStudent';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';

export class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) { super(message); this.status = status; }
}

type Opt = { method?: string; body?: unknown; params?: Record<string, string | number | null | undefined> };

async function call<T = any>(path: string, opt: Opt = {}): Promise<T> {
    const q = Object.entries(opt.params ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)]);
    const qs = q.length ? `?${new URLSearchParams(q as [string, string][]).toString()}` : '';
    const res = await fetch(`${API}/hs/subjects${path}${qs}`, {
        method: opt.method ?? 'GET',
        headers: { Accept: 'application/json', ...(opt.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${getStudentToken() ?? ''}` },
        body: opt.body ? JSON.stringify(opt.body) : undefined,
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status === 401 ? 'Phiên đăng nhập hết hạn, vui lòng đăng nhập lại' : j?.message || `Lỗi ${res.status}`, res.status);
    return (j?.data ?? j) as T;
}

export const sb = {
    overview: (year: string | number | null, sem: number) => call<any>('/overview', { params: { year_id: year, sem } }),
    detail: (id: number, year: string | number | null, sem: number) => call<any>(`/${id}`, { params: { year_id: year, sem } }),
    setGoal: (b: { year_id: number; semester: number; subject_id: number; target: number }) => call<any>('/goals', { method: 'POST', body: b }),
    deleteGoal: (year_id: number, semester: number, subject_id: number) => call<any>('/goals', { method: 'DELETE', params: { year_id, semester, subject_id } }),
    addNote: (b: { year_id: number; subject_id: number; content: string }) => call<any>('/notes', { method: 'POST', body: b }),
    deleteNote: (id: number) => call<any>(`/notes/${id}`, { method: 'DELETE' }),
    createReview: (b: { grade_id: number; column: string; reason: string }) => call<any>('/reviews', { method: 'POST', body: b }),
    cancelReview: (id: number) => call<any>(`/reviews/${id}`, { method: 'DELETE' }),

    /** Tải CSV (cần token nên dùng fetch + blob) */
    exportCsv: async (year: string | number | null) => {
        const res = await fetch(`${API}/hs/subjects/export${year ? `?year_id=${year}` : ''}`, { headers: { Authorization: `Bearer ${getStudentToken() ?? ''}` } });
        if (!res.ok) throw new ApiError('Không xuất được file.', res.status);
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a'); a.href = url; a.download = `bang-diem-${Date.now()}.csv`; a.click();
        URL.revokeObjectURL(url);
    },
};