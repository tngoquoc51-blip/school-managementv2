import { useEffect, useState } from 'react';
import api from '@/services/api';

const d = (r: any) => r.data?.data;

export function errMsg(e: any, fallback = 'Có lỗi xảy ra'): string {
    const r = e?.response;
    if (!r) return 'Không kết nối được máy chủ API. Kiểm tra Laragon đang chạy.';
    return r.data?.message || fallback;
}

/** Cổng giáo viên có thể lưu token ở khóa khác với trang admin → thử lần lượt các token đang có trong trình duyệt. */
function tokenCandidates(): string[] {
    const out: string[] = [];
    try {
        const add = (v: string | null) => { const t = (v || '').replace(/^"|"$/g, ''); if (t.length > 20 && !t.startsWith('{') && !t.startsWith('[') && !out.includes(t)) out.push(t); };
        ['gv_token', 'staff_token', 'teacher_token', 'gvToken', 'access_token', 'auth_token', 'token'].forEach((k) => add(localStorage.getItem(k)));
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (/token/i.test(k)) add(localStorage.getItem(k)); }
    } catch {}
    return out;
}
let goodToken: string | null = null;

/** Tự dò tiền tố route: /homeroom/conduct hoặc /v1/homeroom/conduct */
let prefix: string | null = null;
const PREFIXES = ['/homeroom/conduct', '/v1/homeroom/conduct'];
async function once(method: string, url: string, opts: any, token: string | null) {
    const headers = token ? { ...(opts.headers || {}), Authorization: `Bearer ${token}` } : opts.headers;
    return api.request({ method, url, ...opts, headers });
}
async function call(method: string, path: string, opts: any = {}) {
    const list = prefix ? [prefix] : PREFIXES;
    let last: any;
    for (const p of list) {
        try {
            let r;
            try {
                r = await once(method, p + path, opts, goodToken);
            } catch (e: any) {
                if (e?.response?.status !== 401) throw e;
                let ok = false;
                for (const t of tokenCandidates()) {
                    if (t === goodToken) continue;
                    try { r = await once(method, p + path, opts, t); goodToken = t; ok = true; break; } catch (e2: any) { if (e2?.response?.status !== 401) throw e2; }
                }
                if (!ok) throw e;
            }
            prefix = p;
            return r;
        } catch (e: any) {
            last = e;
            const miss = e?.response?.status === 404 && /could not be found|not found/i.test(String(e?.response?.data?.message || ''));
            if (!miss) throw e;
        }
    }
    throw last;
}
const clean = (p: Record<string, any>) => Object.fromEntries(Object.entries(p || {}).filter(([, v]) => v !== '' && v != null));

export interface Ctx { year?: string; semester?: string; class_id?: string }

export const hcApi = {
    meta: (p: any = {}) => call('get', '/meta', { params: clean(p) }).then(d),
    overview: (c: Ctx) => call('get', '/overview', { params: clean(c) }).then(d),
    roster: (c: Ctx) => call('get', '/roster', { params: clean(c) }).then(d),
    save: (id: number, c: Ctx, v: any) => call('put', `/reviews/${id}`, { params: clean(c), data: { ...v, class_id: c.class_id } }).then(d),
    bulk: (c: Ctx, v: any) => call('post', '/reviews/bulk', { params: clean(c), data: { ...v, class_id: c.class_id } }).then(d),
    student: (id: number, c: Ctx) => call('get', `/student/${id}`, { params: clean(c) }).then(d),
    submit: (c: Ctx, v: any = {}) => call('post', '/submit', { params: clean(c), data: { ...v, class_id: c.class_id } }).then(d),
    review: (c: Ctx, action: string, note: string) => call('post', '/review', { params: clean(c), data: { action, note, class_id: c.class_id } }).then(d),
    board: (c: Ctx) => call('get', '/board', { params: clean(c) }).then(d),
    logs: (c: Ctx) => call('get', '/logs', { params: clean(c) }).then(d),
    saveSettings: (v: any) => call('put', '/settings', { data: v }).then(d),
    notes: (c: Ctx, p: any = {}) => call('get', '/notes', { params: clean({ ...c, ...p }) }).then(d),
    addNote: (c: Ctx, v: any) => call('post', '/notes', { params: clean(c), data: { ...v, class_id: c.class_id } }).then(d),
    delNote: (id: number, c: Ctx) => call('delete', `/notes/${id}`, { params: clean(c) }),
    awards: (c: Ctx) => call('get', '/awards', { params: clean(c) }).then(d),
    propose: (c: Ctx, v: any) => call('post', '/awards', { params: clean(c), data: { ...v, class_id: c.class_id } }).then(d),
    templates: (p: any = {}) => call('get', '/templates', { params: clean(p) }).then(d),
    saveTemplate: (v: any, id?: number) => (id ? call('put', `/templates/${id}`, { data: v }) : call('post', '/templates', { data: v })).then(d),
    delTemplate: (id: number) => call('delete', `/templates/${id}`),
    download: async (c: Ctx, name: string) => {
        const r = await call('get', '/export', { params: clean(c), responseType: 'blob' });
        const url = URL.createObjectURL(r.data);
        const a = document.createElement('a'); a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
};

export function useData<T = any>(fn: () => Promise<T>, deps: any[]) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    useEffect(() => {
        let on = true;
        setLoading(true); setErr(null);
        fn().then((x) => on && setData(x)).catch((e) => on && setErr(errMsg(e))).finally(() => on && setLoading(false));
        return () => { on = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    return { data, loading, err };
}

export const LEVELS = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'] as const;
export const LV_KIND: Record<string, 'ok' | 'pri' | 'warn' | 'bad'> = { 'Tốt': 'ok', 'Khá': 'pri', 'Đạt': 'warn', 'Chưa đạt': 'bad' };
export const LV_COLOR: Record<string, string> = { 'Tốt': '#16a34a', 'Khá': '#0b63ce', 'Đạt': '#f59e0b', 'Chưa đạt': '#e11d48' };
export const STATUS: Record<string, [string, '' | 'ok' | 'warn' | 'bad' | 'info']> = { open: ['Đang nhập', 'info'], submitted: ['Chờ duyệt', 'warn'], approved: ['Đã duyệt', 'ok'], returned: ['Bị trả lại', 'bad'] };
export const NOTE_TYPES: Record<string, [string, string]> = { praise: ['Khen ngợi', 'ok'], warning: ['Nhắc nhở', 'warn'], violation: ['Vi phạm', 'bad'], parent: ['Liên hệ phụ huynh', 'info'], health: ['Sức khỏe', 'info'], other: ['Khác', ''] };
export const KIND: Record<string, [string, string]> = { khen_thuong: ['Khen thưởng', 'ok'], nhac_nho: ['Nhắc nhở', 'warn'], ky_luat: ['Kỷ luật', 'bad'] };

export const nf = (n: any, d = 0) => (n == null || n === '' ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: d }));
export const fmtD = (s?: string | null) => { if (!s) return '—'; const x = new Date(String(s).replace(' ', 'T')); return isNaN(+x) ? String(s) : x.toLocaleDateString('vi-VN'); };
export const fmtDT = (s?: string | null) => { if (!s) return '—'; const x = new Date(String(s).replace(' ', 'T')); return isNaN(+x) ? String(s) : x.toLocaleString('vi-VN', { hour12: false }); };

export interface PageProps { ctx: Ctx; meta: any; cls: any; tick: number; refresh: () => void; go: (tab: string, extra?: any) => void; focus?: any }