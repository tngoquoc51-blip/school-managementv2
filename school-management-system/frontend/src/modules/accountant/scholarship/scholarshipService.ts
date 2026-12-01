import axios from 'axios';
import base from '@/services/api';
import type { Application, AlertItem, Filters, Meta, Paged, Program, Settings, StudentHit } from './types';

const B = '/scholarship';

/** Token đăng nhập của khu Kế toán. Nếu hệ thống lưu ở khóa khác, thêm tên khóa vào đầu danh sách. */
export const TOKEN_KEYS = ['kt_token', 'fee_token', 'staff_token', 'accountant_token', 'token', 'auth_token', 'access_token'];
export const getToken = (): string | null => {
    if (typeof window === 'undefined') return null;
    for (const k of TOKEN_KEYS) { const v = localStorage.getItem(k); if (v) return v.replace(/^"|"$/g, ''); }
    return null;
};

const api = axios.create({ baseURL: base.defaults.baseURL });
api.interceptors.request.use((cfg) => {
    const tk = getToken();
    if (tk) cfg.headers.Authorization = `Bearer ${tk}`;
    cfg.headers.Accept = 'application/json';
    return cfg;
});

type P = Record<string, string | number | boolean | undefined | null>;
const clean = (p: P = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null && v !== false));
const get = <T,>(url: string, params?: P) => api.get<T>(B + url, { params: clean(params) }).then((r) => r.data);
const post = <T = any,>(url: string, body?: unknown) => api.post<T>(B + url, body).then((r) => r.data);
const put = <T = any,>(url: string, body?: unknown) => api.put<T>(B + url, body).then((r) => r.data);
const del = <T = any,>(url: string) => api.delete<T>(B + url).then((r) => r.data);

export const isAuthError = (e: any) => e?.response?.status === 401;
export const errMsg = (e: any): string => {
    const d = e?.response?.data;
    if (d?.errors) return Object.values(d.errors).flat()[0] as string;
    return d?.message || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
};
export const errData = (e: any) => e?.response?.data;

async function download(path: string, params: P, name: string) {
    const r = await api.get(B + path, { params: clean(params), responseType: 'blob' });
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a'); a.href = url; a.download = `${name}-${Date.now()}.csv`; a.click(); URL.revokeObjectURL(url);
}

export const sch = {
    meta: (year_id?: number) => get<Meta>('/meta', { year_id }),
    overview: (p: P) => get<any>('/overview', p),
    alerts: () => get<{ alerts: AlertItem[]; total: number }>('/alerts'),
    reports: (p: P) => get<any>('/reports', p),
    exportCsv: (type: 'applications' | 'awards' | 'payouts', p: P) => download('/export', { ...p, type }, `hoc-bong-${type}`),
    logs: (p: P) => get<Paged<any>>('/logs', p),

    programs: (p: P = {}) => get<Program[]>('/programs', p),
    program: (id: number) => get<any>(`/programs/${id}`),
    saveProgram: (b: any) => (b.id ? put(`/programs/${b.id}`, b) : post('/programs', b)),
    programStatus: (id: number, status: string) => post(`/programs/${id}/status`, { status }),
    deleteProgram: (id: number) => del(`/programs/${id}`),
    candidates: (id: number, p: P) => get<any>(`/programs/${id}/candidates`, p),
    applyCandidates: (id: number, student_ids: number[], year_id: number) => post(`/programs/${id}/candidates/apply?year_id=${year_id}`, { student_ids }),

    funds: () => get<any[]>('/funds'),
    saveFund: (b: any) => (b.id ? put(`/funds/${b.id}`, b) : post('/funds', b)),
    depositFund: (id: number, amount: number, note?: string) => post(`/funds/${id}/deposit`, { amount, note }),
    deleteFund: (id: number) => del(`/funds/${id}`),
    settings: () => get<Settings>('/settings'),
    saveSettings: (b: Settings) => put('/settings', b),

    applications: (p: P) => get<{ counts: Record<string, number>; list: Paged<Application> }>('/applications', p),
    application: (id: number) => get<any>(`/applications/${id}`),
    createApplication: (b: any, year_id: number) => post(`/applications?year_id=${year_id}`, b),
    saveDocs: (id: number, docs: Record<string, boolean>) => put(`/applications/${id}/docs`, { docs }),
    action: (id: number, b: any) => post(`/applications/${id}/action`, b),
    bulk: (b: any) => post('/applications/bulk', b),

    waivers: (p: P) => get<any>('/waivers', p),
    saveWaiver: (b: any, year_id: number) => (b.id ? put(`/waivers/${b.id}`, b) : post(`/waivers?year_id=${year_id}`, b)),
    deleteWaiver: (id: number) => del(`/waivers/${id}`),

    searchStudents: (q: string, year_id: number) => get<StudentHit[]>('/students/search', { q, year_id }),
    student: (id: number, year_id: number) => get<any>(`/students/${id}/profile`, { year_id }),

    awards: (p: P) => get<any>('/awards', p),
    award: (id: number) => get<any>(`/awards/${id}`),
    awardStatus: (id: number, status: string, note?: string) => post(`/awards/${id}/status`, { status, note }),
    payouts: (p: P) => get<any>('/payouts', p),
    pay: (id: number, b: any) => post(`/payouts/${id}/pay`, b),
    bulkPay: (b: any) => post('/payouts/bulk-pay', b),
    cancelPayout: (id: number, note: string) => post(`/payouts/${id}/cancel`, { note }),
};
export type { Filters };