import axios from 'axios';
import type { AllocSummary, Board, Candidate, Conflict, LogRow, Lookups, Me, Overview, Paged, Period, PrintData, Room, Sched, SupGrid, TeacherLoad, DutyRow } from './types';

/** Địa chỉ API tự nhận biết: biến NEXT_PUBLIC_API_URL → localhost:8000 khi chạy máy → /api/v1 khi lên server. */
function apiBase(): string {
    if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
    if (typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return '/api/v1';
    return 'http://localhost:8000/api/v1';
}

const TOKEN_KEYS = ['gv_token', 'academic_token', 'staff_token', 'token', 'access_token', 'auth_token', 'jwt', 'authToken'];

/** Các token ứng viên theo thứ tự ưu tiên (cổng Giáo vụ có thể lưu token dưới nhiều tên khác nhau). */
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
// Nếu token đầu tiên bị từ chối (vd token của cổng khác), thử lần lượt các token còn lại.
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
    try { localStorage.setItem('gv_token', token); } catch { /* bỏ qua */ }
    return token as string;
}

const BASE = '/examsched';
const clean = (p?: Record<string, unknown>) => {
    const o: Record<string, unknown> = {};
    Object.entries(p || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') o[k] = v; });
    return o;
};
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

export async function download(url: string, params: Record<string, unknown>, fallback: string) {
    const res = await http.get(BASE + url, { params: clean(params), responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = href;
    a.download = /filename="?([^";]+)"?/.exec(String(res.headers['content-disposition'] || ''))?.[1] || fallback;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(href);
}

type F = Record<string, unknown>;
export const exApi = {
    me: () => get<Me>('/me'),
    lookups: () => get<Lookups>('/lookups'),
    overview: (year: number) => get<Overview>('/overview', { year_id: year }),
    logs: (periodId?: number) => get<LogRow[]>('/logs', { period_id: periodId, limit: 100 }),

    periods: (year: number) => get<Period[]>('/periods', { year_id: year }),
    period: (id: number) => get<{ period: Period; conflicts: Conflict[] }>(`/periods/${id}`),
    savePeriod: (id: number | null, body: F) => (id ? send<{ id: number }>('put', `/periods/${id}`, body) : send<{ id: number }>('post', '/periods', body)),
    deletePeriod: (id: number) => send('delete', `/periods/${id}`),
    clonePeriod: (id: number, body: F) => send<{ id: number }>('post', `/periods/${id}/clone`, body),
    setStatus: (id: number, status: string, notify: boolean) => send<{ status: string; notified: number }>('post', `/periods/${id}/status`, { status, notify }),
    notify: (id: number, message: string) => send('post', `/periods/${id}/notify`, { message }),
    shift: (id: number, days: number) => send('post', `/periods/${id}/shift`, { days }),

    schedules: (id: number, grade?: number) => get<Sched[]>(`/periods/${id}/schedules`, { grade }),
    saveSchedule: (pid: number, sid: number | null, body: F) => (sid ? send<{ id: number }>('put', `/periods/${pid}/schedules/${sid}`, body) : send<{ id: number }>('post', `/periods/${pid}/schedules`, body)),
    deleteSchedule: (pid: number, sid: number) => send('delete', `/periods/${pid}/schedules/${sid}`),
    autoSchedule: (pid: number, body: F) => send<{ created: number; skipped: number; days: number }>('post', `/periods/${pid}/schedules/auto`, body),

    rooms: (periodId?: number) => get<Room[]>('/rooms', { period_id: periodId }),
    saveRoom: (id: number | null, body: F) => (id ? send<{ id: number }>('put', `/rooms/${id}`, body) : send<{ id: number }>('post', '/rooms', body)),
    deleteRoom: (id: number) => send('delete', `/rooms/${id}`),
    board: (pid: number) => get<Board>(`/periods/${pid}/rooms`),
    candidates: (pid: number, f: F, page: number, per: number) => get<Paged<Candidate>>(`/periods/${pid}/candidates`, { ...f, page, per_page: per }),
    allocate: (pid: number, body: F) => send<AllocSummary[]>('post', `/periods/${pid}/allocate`, body),
    clearAlloc: (pid: number, grades: number[]) => send('post', `/periods/${pid}/allocate/clear`, { grades }),
    moveCandidate: (pid: number, cid: number, roomId: number) => send('put', `/periods/${pid}/candidates/${cid}/room`, { room_id: roomId }),

    grid: (pid: number, sid: number) => get<SupGrid>(`/periods/${pid}/supervision/${sid}`),
    load: (pid: number) => get<TeacherLoad[]>(`/periods/${pid}/supervision/load`),
    duty: (pid: number, tid: number) => get<DutyRow[]>(`/periods/${pid}/supervision/teacher/${tid}`),
    assign: (pid: number, body: { schedule_id: number; room_id: number; teacher_id: number }) => send<{ id: number }>('post', `/periods/${pid}/supervision`, body),
    unassign: (pid: number, xid: number) => send('delete', `/periods/${pid}/supervision/${xid}`),
    autoSupervise: (pid: number, body: F) => send<{ created: number; unfilled: number; own_subject: number; kept: number }>('post', `/periods/${pid}/supervision/auto`, body),

    print: (pid: number, type: string, f: F) => get<PrintData>(`/periods/${pid}/print`, { type, ...f }),
    exportCsv: (pid: number, type: string) => download(`/periods/${pid}/export`, { type }, `${type}.csv`),
};