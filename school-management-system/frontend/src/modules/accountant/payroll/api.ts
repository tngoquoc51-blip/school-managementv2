import axios from 'axios';
import { getToken } from '@/modules/accountant/dashboard/api';
import type {
    AllowType, Adjustments, LogRow, Lookups, Me, Overview, PeriodRow, Report, Settings, Slip, SlipPage, StaffDetail, StaffInput, StaffPage, Teaching, Timekeeping,
} from './types';

export { errorMessage, getToken, loginAccountant } from '@/modules/accountant/dashboard/api';

/** Địa chỉ API tự nhận biết: NEXT_PUBLIC_API_URL → localhost:8000 khi chạy máy → /api/v1 khi lên server. */
function apiBase(): string {
    if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
    if (typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return '/api/v1';
    return 'http://localhost:8000/api/v1';
}

const http = axios.create();
http.interceptors.request.use((config) => {
    config.baseURL = apiBase();
    const t = getToken();
    if (t) config.headers.Authorization = `Bearer ${t}`;
    config.headers.Accept = 'application/json';
    return config;
});

const BASE = '/payroll';
type F = Record<string, unknown>;
const clean = (p?: F) => { const o: F = {}; Object.entries(p || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') o[k] = v; }); return o; };
async function get<T>(url: string, params?: F): Promise<T> { return (await http.get(BASE + url, { params: clean(params) })).data.data as T; }
async function send<T = unknown>(method: 'post' | 'put' | 'delete', url: string, body?: unknown): Promise<{ data: T; message: string }> {
    const r = await http.request({ method, url: BASE + url, data: body });
    return { data: r.data.data as T, message: r.data.message as string };
}
async function download(url: string, params: F, fallback: string) {
    const res = await http.get(BASE + url, { params: clean(params), responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = href; a.download = /filename="?([^";]+)"?/.exec(String(res.headers['content-disposition'] || ''))?.[1] || fallback;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(href);
}

export const payApi = {
    me: () => get<Me>('/me'),
    lookups: (year?: number) => get<Lookups>('/lookups', { year_id: year }),
    overview: (month: string) => get<Overview>('/overview', { month }),
    logs: () => get<LogRow[]>('/logs'),
    settings: () => get<Settings>('/settings'),
    saveSettings: (values: Settings) => send<Settings>('put', '/settings', { values }),

    staff: (year: number, f: F, page: number, per: number) => get<StaffPage>('/staff', { year_id: year, ...f, page, per_page: per }),
    staffOne: (id: number, year: number) => get<StaffDetail>(`/staff/${id}`, { year_id: year }),
    saveStaff: (id: number, body: StaffInput) => send<StaffDetail>('put', `/staff/${id}`, body),
    syncStaff: () => send<{ added: number }>('post', '/staff/sync', {}),
    verifyStaff: (ids: number[]) => send<{ verified: number }>('post', '/staff/verify', { ids }),
    teaching: (year: number) => get<Teaching>('/teaching', { year_id: year }),

    types: () => get<AllowType[]>('/allowance-types'),
    saveType: (id: number | null, body: Omit<AllowType, 'id' | 'used'>) => (id ? send('put', `/allowance-types/${id}`, body) : send('post', '/allowance-types', body)),
    delType: (id: number) => send('delete', `/allowance-types/${id}`),

    periods: () => get<PeriodRow[]>('/periods'),
    createPeriod: (month: string) => send<{ id: number }>('post', '/periods', { month }),
    delPeriod: (id: number) => send('delete', `/periods/${id}`),
    calculate: (id: number) => send<{ headcount: number; gross: number; net: number; warnings: { unverified: number; no_bank: number } }>('post', `/periods/${id}/calculate`, {}),
    approve: (id: number) => send('post', `/periods/${id}/approve`, {}),
    reopen: (id: number, reason: string) => send('post', `/periods/${id}/reopen`, { reason }),
    payAll: (id: number, method: string, reference: string) => send<{ paid: number }>('post', `/periods/${id}/pay`, { method, reference }),
    slips: (id: number, f: F, page: number, per: number) => get<SlipPage>(`/periods/${id}/slips`, { ...f, page, per_page: per }),
    slip: (id: number) => get<Slip>(`/slips/${id}`),
    paySlip: (id: number, method: string, reference: string) => send('post', `/slips/${id}/pay`, { method, reference }),
    exportSlips: (id: number) => download(`/periods/${id}/export`, {}, 'bang-luong.csv'),

    adjustments: (month: string) => get<Adjustments>('/adjustments', { month }),
    addAdjustment: (body: { month: string; teacher_id: number; kind: string; name: string; amount: number; taxable: boolean; note: string }) => send('post', '/adjustments', body),
    delAdjustment: (id: number) => send('delete', `/adjustments/${id}`),
    timekeeping: (month: string) => get<Timekeeping>('/timekeeping', { month }),
    saveTimekeeping: (month: string, items: { teacher_id: number; unpaid_days: number; note: string }[]) => send<{ saved: number }>('put', '/timekeeping', { month, items }),

    report: (month: string) => get<Report>('/report', { month }),
    exportReport: (month: string) => download('/report/export', { month }, 'bao-cao-luong.csv'),
};