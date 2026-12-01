import axios from 'axios';
import type {
    Cashbook, Closing, DebtPage, Dispute, InvDetail, InvRow, Lookups, LogRow, Me, Overview, Paged, PayPage, PeriodRow, ReminderRow, Report,
    ClassRow, GradeRow, Settings, StudentFin, StudentHit, Waivers,
} from './types';

/** Địa chỉ API tự nhận biết: biến NEXT_PUBLIC_API_URL → localhost:8000 khi chạy máy → /api/v1 khi lên server. */
function apiBase(): string {
    if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
    if (typeof window !== 'undefined' && !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return '/api/v1';
    return 'http://localhost:8000/api/v1';
}

const TOKEN_KEYS = ['acc_token', 'token', 'access_token', 'auth_token', 'accountant_token', 'staff_token', 'jwt', 'authToken'];

export function getToken(): string | null {
    if (typeof window === 'undefined') return null;
    const cand: string[] = [];
    const add = (v: string | null) => { if (v) cand.push(v.replace(/^"|"$/g, '')); };
    try {
        for (const k of TOKEN_KEYS) add(localStorage.getItem(k));
        for (const store of [localStorage, sessionStorage]) {
            for (let i = 0; i < store.length; i++) { const k = store.key(i) || ''; if (/token/i.test(k)) add(store.getItem(k)); }
        }
    } catch { /* storage bị chặn */ }
    const real = cand.filter((t) => t && !/^demo/i.test(t)); // bỏ token giả của đăng nhập mẫu
    return real.find((t) => /^\d+\|/.test(t)) || real[0] || null;
}

export async function loginAccountant(email: string, password: string) {
    const res = await axios.post(apiBase() + '/auth/login', { email, password }, { headers: { Accept: 'application/json' } });
    const { token, user, roles } = res.data || {};
    if (!token) throw new Error('Máy chủ không trả về token');
    try { localStorage.setItem('acc_token', token); if (user) localStorage.setItem('user', JSON.stringify(user)); if (roles) localStorage.setItem('roles', JSON.stringify(roles)); } catch { /* bỏ qua */ }
    return token as string;
}

const http = axios.create();
http.interceptors.request.use((config) => {
    config.baseURL = apiBase();
    const t = getToken();
    if (t) config.headers.Authorization = `Bearer ${t}`;
    config.headers.Accept = 'application/json';
    return config;
});

const BASE = '/accdash';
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

async function download(url: string, params: Record<string, unknown>, fallback: string) {
    const res = await http.get(BASE + url, { params: clean(params), responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = href;
    a.download = /filename="?([^";]+)"?/.exec(String(res.headers['content-disposition'] || ''))?.[1] || fallback;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(href);
}

type F = Record<string, unknown>;
export const accApi = {
    me: () => get<Me>('/me'),
    lookups: (year?: number) => get<Lookups>('/lookups', { year_id: year }),
    overview: (year: number) => get<Overview>('/overview', { year_id: year }),
    classes: (year: number, term?: string) => get<{ items: ClassRow[]; by_grade: GradeRow[] }>('/classes', { year_id: year, term }),
    debts: (year: number, f: F, page: number, per: number) => get<DebtPage>('/debts', { year_id: year, ...f, page, per_page: per }),
    student: (id: number, year: number) => get<StudentFin>(`/students/${id}`, { year_id: year }),
    searchStudents: (q: string, year: number) => get<StudentHit[]>('/students/search', { q, year_id: year }),
    remind: (year: number, body: { student_ids: number[]; channel: string; message: string }) => send<{ sent: number; skipped: number }>('post', `/reminders?year_id=${year}`, body),
    reminders: (page: number) => get<Paged<ReminderRow>>('/reminders', { page, per_page: 20 }),
    payments: (year: number, f: F, page: number, per: number) => get<PayPage>('/payments', { year_id: year, ...f, page, per_page: per }),
    collect: (body: { invoice_id: number; amount: number; method: string; reference?: string; note?: string }) => send<{ id: number; receipt_code: string; balance_after: number }>('post', '/payments', body),
    confirm: (id: number) => send('post', `/payments/${id}/confirm`, {}),
    reject: (id: number, reason: string) => send('post', `/payments/${id}/reject`, { reason }),
    voidPay: (id: number, reason: string) => send('post', `/payments/${id}/void`, { reason }),
    bulkConfirm: (ids: number[]) => send<{ confirmed: number; failed: { id: number; message: string }[] }>('post', '/payments/bulk-confirm', { ids }),
    invoices: (year: number, f: F, page: number, per: number) => get<Paged<InvRow>>('/invoices', { year_id: year, ...f, page, per_page: per }),
    invoice: (id: number) => get<InvDetail>(`/invoices/${id}`),
    disputes: (year: number, status: string) => get<Dispute[]>('/disputes', { year_id: year, status }),
    reply: (id: number, reply: string) => send('post', `/disputes/${id}/reply`, { reply }),
    periods: (year: number) => get<PeriodRow[]>('/periods', { year_id: year }),
    extend: (id: number, due_date: string, reason: string) => send('post', `/periods/${id}/extend`, { due_date, reason }),
    waivers: (year: number, q?: string) => get<Waivers>('/waivers', { year_id: year, q }),
    addWaiver: (year: number, body: { student_id: number; kind: string; percent: number; note?: string }) => send('post', `/waivers?year_id=${year}`, body),
    delWaiver: (id: number) => send('delete', `/waivers/${id}`),
    cashbook: (date: string) => get<Cashbook>('/cashbook', { date }),
    closeDay: (body: { date: string; cash_counted: number; note?: string }) => send<Cashbook>('post', '/cashbook/close', body),
    report: (year: number, term?: string) => get<Report>('/report', { year_id: year, term }),
    logs: () => get<LogRow[]>('/logs'),
    settings: () => get<Settings>('/settings'),
    saveSettings: (values: Record<string, string>) => send<Settings>('put', '/settings', { values }),
    exportDebts: (year: number, f: F) => download('/debts/export', { year_id: year, ...f }, 'cong-no.csv'),
    exportPayments: (year: number, f: F) => download('/payments/export', { year_id: year, ...f }, 'phieu-thu.csv'),
    exportReport: (year: number, term?: string) => download('/report/export', { year_id: year, term }, 'bao-cao.csv'),
};
export type { Closing };