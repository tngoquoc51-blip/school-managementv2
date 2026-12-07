import axios from 'axios';
import type { Academic, ClassDetail, ClassRow, Conduct, Finance, LogRow, Lookups, Me, Overview, Paged, Profile, Snapshot, StudentRow, TeacherDetail, Teachers, WatchRow, Alert } from './types';

/** Địa chỉ API tự nhận biết: biến NEXT_PUBLIC_API_URL → localhost:8000 khi chạy máy → /api/v1 khi lên server. */
function apiBase(): string {
    if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
    if (typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return '/api/v1';
    return 'http://localhost:8000/api/v1';
}

const TOKEN_KEYS = ['bgh_token', 'principal_token', 'gv_token', 'staff_token', 'academic_token', 'token', 'access_token', 'auth_token', 'jwt', 'authToken'];

/** Các token ứng viên theo thứ tự ưu tiên (cổng Ban Giám hiệu có thể lưu token dưới nhiều tên khác nhau). */
export function tokenCandidates(): string[] {
    if (typeof window === 'undefined') return [];
    const out: string[] = [];
    const add = (v: string | null) => { if (!v) return; const t = v.replace(/^"|"$/g, '').trim(); if (t && !/^demo/i.test(t) && !out.includes(t)) out.push(t); };
    try {
        for (const k of TOKEN_KEYS) add(localStorage.getItem(k));
        for (const store of [localStorage, sessionStorage]) {
            for (let i = 0; i < store.length; i++) { const k = store.key(i) || ''; if (/token/i.test(k)) add(store.getItem(k)); }
        }
    } catch { /* storage bị chặn */ }
    return out;
}
export const getToken = () => tokenCandidates()[0] || null;

const http = axios.create();
http.interceptors.request.use((config) => {
    config.baseURL = apiBase();
    const cfg = config as typeof config & { _ti?: number };
    const t = tokenCandidates()[cfg._ti ?? 0];
    if (t) config.headers.Authorization = `Bearer ${t}`;
    config.headers.Accept = 'application/json';
    return config;
});
// Token đầu tiên bị từ chối (vd token của cổng khác) → thử lần lượt các token còn lại.
http.interceptors.response.use((r) => r, async (err) => {
    const cfg = err?.config as (typeof err.config & { _ti?: number }) | undefined;
    if (err?.response?.status === 401 && cfg) {
        const next = (cfg._ti ?? 0) + 1;
        if (next < tokenCandidates().length) { cfg._ti = next; return http.request(cfg); }
    }
    return Promise.reject(err);
});

export async function loginStaff(username: string, password: string) {
    const res = await axios.post(apiBase() + '/gv/login', { email: username, username, password }, { headers: { Accept: 'application/json' } });
    const d = res.data || {};
    const token = d.token || d.access_token || d.data?.token || d.data?.access_token;
    if (!token) throw new Error('Máy chủ không trả về token');
    try { localStorage.setItem('bgh_token', token); } catch { /* bỏ qua */ }
    return token as string;
}

const BASE = '/bghreports';
const clean = (p?: Record<string, unknown>) => {
    const o: Record<string, unknown> = {};
    Object.entries(p || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== 0 && v !== '0') o[k] = v; });
    return o;
};
/** semester=0 (cả năm) là mặc định phía máy chủ nên được lược bỏ. */
async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> { return (await http.get(BASE + url, { params: clean(params) })).data.data as T; }
async function send<T = unknown>(method: 'post' | 'put' | 'delete', url: string, body?: unknown): Promise<{ data: T; message: string }> {
    const r = await http.request({ method, url: BASE + url, data: body });
    return { data: r.data.data as T, message: r.data.message as string };
}

export function errorMessage(e: unknown): string {
    const x = e as { response?: { data?: { message?: string; errors?: Record<string, string[]> } }; message?: string };
    const d = x?.response?.data;
    if (d?.message) return d.message;
    if (d?.errors) return Object.values(d.errors).flat().join(' ');
    return x?.message === 'Network Error' ? 'Không kết nối được máy chủ API' : x?.message || 'Có lỗi xảy ra';
}

export async function download(type: string, params: Record<string, unknown>, fallback: string) {
    const res = await http.get(`${BASE}/export/${type}`, { params: clean(params), responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = href;
    a.download = /filename="?([^";]+)"?/.exec(String(res.headers['content-disposition'] || ''))?.[1] || fallback;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(href);
}

export interface Scope { year_id: number; semester: number }
type F = Record<string, unknown>;
export const bghApi = {
    me: () => get<Me>('/me'),
    lookups: () => get<Lookups>('/lookups'),
    overview: (sc: Scope) => get<Overview>('/overview', { ...sc }),
    academic: (sc: Scope, f: F) => get<Academic>('/academic', { ...sc, ...f }),
    classes: (sc: Scope, f?: F) => get<ClassRow[]>('/classes', { ...sc, ...f }),
    classDetail: (id: number, sc: Scope) => get<ClassDetail>(`/classes/${id}`, { ...sc }),
    students: (sc: Scope, f: F, page: number, per: number) => get<Paged<StudentRow>>('/students', { ...sc, ...f, page, per_page: per }),
    student: (id: number, year: number) => get<Profile>(`/students/${id}`, { year_id: year }),
    conduct: (sc: Scope, f?: F) => get<Conduct>('/conduct', { ...sc, ...f }),
    teachers: (sc: Scope) => get<Teachers>('/teachers', { ...sc }),
    teacher: (id: number, sc: Scope) => get<TeacherDetail>(`/teachers/${id}`, { ...sc }),
    finance: (sc: Scope) => get<Finance>('/finance', { year_id: sc.year_id }),
    alerts: (sc: Scope) => get<Alert[]>('/alerts', { ...sc }),
    logs: () => get<LogRow[]>('/logs', { limit: 100 }),

    watch: (year: number, status?: string) => get<WatchRow[]>('/watch', { year_id: year, status }),
    addWatch: (body: F) => send<{ id: number }>('post', '/watch', body),
    setWatch: (id: number, status: string, note?: string) => send('put', `/watch/${id}`, { status, note }),
    delWatch: (id: number) => send('delete', `/watch/${id}`),
    notify: (body: F) => send('post', '/notify', body),

    snapshots: () => get<Snapshot[]>('/snapshots'),
    snapshot: (id: number) => get<{ id: number; title: string; year: string; semester: number; note: string; created_by: string; created_at: string; payload: { generated_at: string; overview: Overview; classes: ClassRow[]; teachers: Teachers; finance: Finance; conduct: Conduct } }>(`/snapshots/${id}`),
    addSnapshot: (body: F) => send<{ id: number }>('post', '/snapshots', body),
    delSnapshot: (id: number) => send('delete', `/snapshots/${id}`),
};