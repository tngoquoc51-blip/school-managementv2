import axios from 'axios';
import { getToken } from '../logs/api';
import type {
    Award, ClassDetail, EntriesPage, LogRow, Lookups, Me, Overview, Period, Ranking, Report, SettingRow,
} from './types';

/** Địa chỉ API tự nhận biết (cùng quy ước với các trang Ban Giám hiệu khác): không phải cấu hình lại khi đưa lên server. */
function apiBase(): string {
    if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
    if (typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return '/api/v1';
    return 'http://localhost:8000/api/v1';
}

const http = axios.create();
http.interceptors.request.use((c) => {
    c.baseURL = apiBase();
    const t = getToken();
    if (t) c.headers.Authorization = `Bearer ${t}`;
    c.headers.Accept = 'application/json';
    return c;
});

const B = '/competition';
type P = Record<string, unknown>;
const clean = (p?: P) => Object.fromEntries(Object.entries(p || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const get = async <T>(u: string, p?: P) => (await http.get(B + u, { params: clean(p) })).data.data as T;
const send = async <T = unknown>(m: 'post' | 'put' | 'delete', u: string, body?: unknown) => (await http.request({ method: m, url: B + u, data: body })).data as { data: T; message: string };

async function download(u: string, p: P) {
    const res = await http.get(B + u, { params: clean(p), responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = /filename="?([^";]+)"?/.exec(String(res.headers['content-disposition'] || ''))?.[1] || 'thi-dua.csv';
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

export const cpApi = {
    me: () => get<Me>('/me'),
    lookups: () => get<Lookups>('/lookups'),
    overview: (period_id: number) => get<Overview>('/overview', { period_id }),
    ranking: (p: P) => get<Ranking>('/ranking', p),
    classDetail: (id: number, period_id: number) => get<ClassDetail>(`/classes/${id}`, { period_id }),
    report: (period_id: number) => get<Report>('/report', { period_id }),
    exportCsv: (period_id: number) => download('/export', { period_id }),
    logs: (period_id?: number, limit = 60) => get<LogRow[]>('/logs', { period_id, limit }),
    settings: () => get<SettingRow[]>('/settings'),
    saveSettings: (values: Record<string, string>) => send<SettingRow[]>('put', '/settings', { values }),

    savePeriod: (id: number | null, b: P) => (id ? send<Period>('put', `/periods/${id}`, b) : send<Period>('post', '/periods', b)),
    periodAction: (id: number, act: 'open' | 'close' | 'reopen' | 'publish' | 'unpublish' | 'sync') => send<unknown>('post', `/periods/${id}/${act}`),
    deletePeriod: (id: number) => send('delete', `/periods/${id}`),

    saveCriterion: (id: number | null, b: P) => (id ? send('put', `/criteria/${id}`, b) : send('post', '/criteria', b)),
    toggleCriterion: (id: number) => send('post', `/criteria/${id}/toggle`),
    deleteCriterion: (id: number) => send('delete', `/criteria/${id}`),

    entries: (p: P) => get<EntriesPage>('/entries', p),
    createEntries: (b: P) => send('post', '/entries', b),
    updateEntry: (id: number, b: P) => send('put', `/entries/${id}`, b),
    approveEntry: (id: number) => send('post', `/entries/${id}/approve`),
    rejectEntry: (id: number, reason: string) => send('post', `/entries/${id}/reject`, { reason }),
    bulkApprove: (period_id: number, ids?: number[]) => send<{ approved: number }>('post', '/entries/bulk-approve', { period_id, ids }),
    deleteEntry: (id: number) => send('delete', `/entries/${id}`),

    awards: (period_id: number) => get<{ period: Period; items: Award[] }>('/awards', { period_id }),
    createAward: (b: P) => send('post', '/awards', b),
    deleteAward: (id: number) => send('delete', `/awards/${id}`),
};