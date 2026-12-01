import axios from 'axios';
import base from '@/services/api';
import type { ActorRow, AlertRow, Ev, Filters, Meta, Paged, RiskCheck, SavedView, Settings } from './types';

const B = '/accountantaudit';

/**
 * Token đăng nhập của khu Kế toán. Thử lần lượt các khóa thường dùng trong localStorage.
 * Nếu hệ thống của bạn lưu token ở khóa khác, thêm tên khóa đó vào đầu danh sách.
 */
export const TOKEN_KEYS = ['kt_token', 'fee_token', 'staff_token', 'accountant_token', 'token', 'auth_token', 'access_token'];
export const getToken = (): string | null => {
    if (typeof window === 'undefined') return null;
    for (const k of TOKEN_KEYS) {
        const v = localStorage.getItem(k);
        if (v) return v.replace(/^"|"$/g, '');
    }
    return null;
};

// Dùng chung baseURL với api chính nhưng tự gắn đúng token, không phụ thuộc interceptor của trang khác.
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
const post = <T,>(url: string, body?: unknown) => api.post<T>(B + url, body).then((r) => r.data);

export const isAuthError = (e: any) => e?.response?.status === 401;
export const errMsg = (e: any): string => {
    const d = e?.response?.data;
    if (d?.errors) return Object.values(d.errors).flat()[0] as string;
    return d?.message || e?.message || 'Có lỗi xảy ra, vui lòng thử lại.';
};

export const auditService = {
    meta: () => get<Meta>('/meta'),
    overview: (p: P) => get<any>('/overview', p),
    live: (since?: string) => get<{ count: number; critical: number; latest_at: string | null; items: Pick<Ev, 'uid' | 'summary' | 'severity' | 'actor_name' | 'occurred_at'>[] }>('/live', { since }),
    events: (p: P) => get<Paged<Ev>>('/events', p),
    event: (uid: string) => get<{ event: Ev; detail: any; related: Ev[]; around: Ev[] }>(`/events/${encodeURIComponent(uid)}`),
    mark: (uid: string, status: 'reviewed' | 'flagged', note?: string) => post<any>(`/events/${encodeURIComponent(uid)}/mark`, { status, note }),
    unmark: (uid: string) => api.delete(`${B}/events/${encodeURIComponent(uid)}/mark`).then((r) => r.data),
    exportCsv: async (p: P) => {
        const r = await api.get(B + '/export', { params: clean(p), responseType: 'blob' });
        const url = URL.createObjectURL(r.data);
        const a = document.createElement('a'); a.href = url; a.download = `nhat-ky-ke-toan-${Date.now()}.csv`; a.click(); URL.revokeObjectURL(url);
    },
    views: () => get<SavedView[]>('/views'),
    saveView: (name: string, filters: Filters) => post<any>('/views', { name, filters }),
    deleteView: (id: number) => api.delete(`${B}/views/${id}`).then((r) => r.data),
    anomalies: (p: P) => get<{ generated_at: string; checks: RiskCheck[]; totals: Record<string, number>; issues: number }>('/anomalies', p),
    alerts: (p: P) => get<{ counts: { open: number; ack: number; resolved: number }; list: Paged<AlertRow> }>('/alerts', p),
    ack: (id: number) => post<any>(`/alerts/${id}/ack`),
    resolve: (id: number, note: string) => post<any>(`/alerts/${id}/resolve`, { note }),
    actors: (p: P) => get<ActorRow[]>('/actors', p),
    integrity: () => get<any>('/integrity'),
    verify: () => post<any>('/integrity/verify'),
    settings: () => get<Settings>('/settings'),
    saveSettings: (b: Settings) => api.put(`${B}/settings`, b).then((r) => r.data),
    accessLog: (p: P) => get<Paged<any>>('/access-log', p),
};