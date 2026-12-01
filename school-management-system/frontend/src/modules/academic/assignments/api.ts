// Đặt tại: frontend/src/modules/academic/assignments/api.ts
import { api, qs, getToken } from '@/app/academic/_lib/api';

const RAW = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';
const BASE = RAW.replace(/\/v1\/?$/, '');
const P = 'assign';
type Q = Record<string, string | number | null | undefined>;

export const asg = {
    meta: (year?: number) => api<any>(`${P}/meta${qs({ year })}`),
    overview: (year: number) => api<any>(`${P}/overview${qs({ year })}`),
    matrix: (year: number, grade?: number | '') => api<any>(`${P}/matrix${qs({ year, grade: grade || '' })}`),
    classDetail: (id: number, year: number) => api<any>(`${P}/classes/${id}${qs({ year })}`),
    teachers: (year: number, q: Q = {}) => api<any[]>(`${P}/teachers${qs({ year, ...q })}`),
    teacher: (id: number, year: number) => api<any>(`${P}/teachers/${id}${qs({ year })}`),
    candidates: (csId: number) => api<any>(`${P}/candidates/${csId}`),
    suggest: (year: number) => api<any>(`${P}/suggest${qs({ year })}`),
    conflicts: (year: number) => api<any[]>(`${P}/conflicts${qs({ year })}`),
    history: (year: number, q: Q = {}) => api<any>(`${P}/history${qs({ year, ...q })}`),

    reassign: (b: { cs_id: number; teacher_id: number; confirm_overload?: boolean }) => api<any>(`${P}/reassign`, { method: 'POST', body: b }),
    bulk: (b: { subject_id: number; teacher_id: number; class_ids: number[]; confirm_overload?: boolean }) => api<any>(`${P}/bulk`, { method: 'POST', body: b }),
    swap: (cs_a: number, cs_b: number) => api<any>(`${P}/swap`, { method: 'POST', body: { cs_a, cs_b } }),
    apply: (items: { cs_id: number; teacher_id: number }[]) => api<any>(`${P}/suggest/apply`, { method: 'POST', body: { items } }),
    addSubject: (b: { class_id: number; subject_id: number; teacher_id: number }) => api<any>(`${P}/subjects`, { method: 'POST', body: b }),
    removeSubject: (csId: number) => api<any>(`${P}/subjects/${csId}`, { method: 'DELETE' }),
    undo: (id: number) => api<any>(`${P}/history/${id}/undo`, { method: 'POST', body: {} }),

    /** Tải CSV (cần gửi token nên dùng fetch + blob). */
    exportCsv: async (type: 'matrix' | 'teachers' | 'history', q: Q = {}) => {
        const res = await fetch(`${BASE}/gv/${P}/export/${type}${qs(q)}`, { headers: { Authorization: `Bearer ${getToken() ?? ''}` } });
        if (!res.ok) throw new Error('Không xuất được file.');
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a'); a.href = url; a.download = `phan-cong-${type}-${Date.now()}.csv`; a.click();
        URL.revokeObjectURL(url);
    },
};

export const errCode = (e: any): string | undefined => e?.errors?.code;