import { useEffect, useState } from 'react';
import api from '@/services/api';

const d = (r: any) => r.data?.data;

export function errMsg(e: any, fallback = 'Có lỗi xảy ra'): string {
    const r = e?.response;
    if (!r) return 'Không kết nối được máy chủ API. Kiểm tra Laragon đang chạy.';
    return r.data?.message || fallback;
}

/** Cổng Giáo vụ có thể lưu token ở khóa khác. Ưu tiên khóa của Giáo vụ/nhân viên, bỏ qua khóa của kế toán/học sinh. */
function tokenCandidates(): string[] {
    const found: { k: string; t: string }[] = [];
    try {
        const add = (k: string, v: string | null) => {
            const t = (v || '').replace(/^"|"$/g, '');
            if (t.length > 20 && !t.startsWith('{') && !t.startsWith('[') && !found.some((x) => x.t === t)) found.push({ k, t });
        };
        ['academic_token', 'giaovu_token', 'staff_token', 'gv_token', 'access_token', 'auth_token', 'token'].forEach((k) => add(k, localStorage.getItem(k)));
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (/token/i.test(k)) add(k, localStorage.getItem(k)); }
    } catch {}
    const rank = (k: string) => (/academic|giao|gv|staff|admin|bgh/i.test(k) ? 0 : /account|kt_|fee|student|hs_|parent/i.test(k) ? 9 : 5);
    return found.sort((a, b) => rank(a.k) - rank(b.k)).map((x) => x.t);
}
let goodToken: string | null = null;
let prefix: string | null = null;
const PREFIXES = ['/academic/grade-center', '/v1/academic/grade-center'];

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
                if (![401, 403].includes(e?.response?.status)) throw e;
                let ok = false;
                for (const t of tokenCandidates()) {
                    if (t === goodToken) continue;
                    try { r = await once(method, p + path, opts, t); goodToken = t; ok = true; break; } catch (e2: any) { if (![401, 403].includes(e2?.response?.status)) throw e2; }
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

export interface Ctx { year_id?: number; semester: number; class_id?: number }
const cx = (c: Ctx, extra: any = {}) => clean({ year_id: c.year_id, semester: c.semester, ...extra });

export const gcApi = {
    meta: (c: Ctx) => call('get', '/meta', { params: cx(c) }).then(d),
    overview: (c: Ctx) => call('get', '/overview', { params: cx(c) }).then(d),
    book: (c: Ctx, class_id: number) => call('get', '/book', { params: cx(c, { class_id }) }).then(d),
    sheet: (c: Ctx, class_id: number, subject_id: number) => call('get', '/sheet', { params: cx(c, { class_id, subject_id }) }).then(d),
    saveSheet: (c: Ctx, v: any) => call('put', '/sheet', { data: { ...clean({ year_id: c.year_id, semester: c.semester }), ...v } }).then((r) => r.data),
    recompute: (c: Ctx, v: any) => call('post', '/recompute', { data: { ...clean({ year_id: c.year_id, semester: c.semester }), ...v } }).then((r) => r.data),
    students: (c: Ctx, q: string, class_id?: number) => call('get', '/students', { params: cx(c, { q, class_id }) }).then(d),
    student: (c: Ctx, id: number) => call('get', `/student/${id}`, { params: cx(c) }).then(d),
    ranking: (c: Ctx, p: any) => call('get', '/ranking', { params: cx(c, p) }).then(d),
    progress: (c: Ctx) => call('get', '/progress', { params: cx(c) }).then(d),
    remind: (c: Ctx, v: any) => call('post', '/remind', { data: { ...clean({ year_id: c.year_id, semester: c.semester }), ...v } }).then((r) => r.data),
    reminders: (c: Ctx) => call('get', '/reminders', { params: cx(c) }).then(d),
    windows: (c: Ctx) => call('get', '/windows', { params: cx(c) }).then(d),
    openWindow: (c: Ctx, v: any) => call('post', '/windows/open', { data: { ...clean({ year_id: c.year_id, semester: c.semester }), ...v } }).then((r) => r.data),
    closeWindow: (c: Ctx) => call('post', '/windows/close', { data: clean({ year_id: c.year_id, semester: c.semester }) }).then((r) => r.data),
    addException: (c: Ctx, v: any) => call('post', '/windows/exception', { data: { ...clean({ year_id: c.year_id, semester: c.semester }), ...v } }).then((r) => r.data),
    delException: (id: number) => call('delete', `/windows/exception/${id}`).then((r) => r.data),
    quality: (c: Ctx) => call('get', '/quality', { params: cx(c) }).then(d),
    fix: (c: Ctx, type: string) => call('post', '/quality/fix', { data: { ...clean({ year_id: c.year_id, semester: c.semester }), type } }).then((r) => r.data),
    history: (c: Ctx, p: any) => call('get', '/history', { params: cx(c, p) }).then(d),
    requests: (c: Ctx, status?: string) => call('get', '/requests', { params: cx(c, { status }) }).then(d),
    createRequest: (c: Ctx, v: any) => call('post', '/requests', { data: { ...clean({ year_id: c.year_id, semester: c.semester }), ...v } }).then((r) => r.data),
    decide: (id: number, v: any) => call('post', `/requests/${id}/decide`, { data: v }).then((r) => r.data),
    saveSettings: (settings: any) => call('put', '/settings', { data: { settings } }).then((r) => r.data),
    download: async (c: Ctx, p: any, name: string) => {
        const r = await call('get', '/export', { params: cx(c, p), responseType: 'blob' });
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
    return { data, loading, err, setData };
}

export const LEVELS = ['Giỏi', 'Khá', 'Trung bình', 'Yếu', 'Kém'] as const;
export const LEVEL_COLOR: Record<string, string> = { 'Giỏi': '#0e9f8e', 'Khá': '#0b6fc2', 'Trung bình': '#c98a00', 'Yếu': '#e8742a', 'Kém': '#d6403a', 'Chưa đủ điểm': '#94a3b8' };
export const LEVEL_KIND: Record<string, '' | 'ok' | 'warn' | 'bad' | 'info' | 'pri'> = { 'Giỏi': 'ok', 'Khá': 'info', 'Trung bình': 'warn', 'Yếu': 'bad', 'Kém': 'bad' };
export const ACTION: Record<string, [string, '' | 'ok' | 'warn' | 'bad' | 'info' | 'pri']> = {
    edit: ['Sửa điểm', 'info'], override: ['Ghi đè khi khóa', 'warn'], request: ['Theo yêu cầu', 'pri'], recompute: ['Tính lại TBM', ''], fix: ['Sửa lỗi dữ liệu', 'warn'],
    open: ['Mở cổng', 'ok'], close: ['Khóa cổng', 'bad'], settings: ['Cài đặt', ''],
};

export const nf = (n: any, dd = 0) => (n == null || n === '' ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: dd, minimumFractionDigits: dd }));
export const sc = (n: any) => (n == null || n === '' ? '' : Number(n).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const fmtDT = (s?: string | null) => { if (!s) return '—'; const x = new Date(String(s).replace(' ', 'T')); return isNaN(+x) ? String(s) : x.toLocaleString('vi-VN', { hour12: false }); };
export const fmtD = (s?: string | null) => { if (!s) return '—'; const x = new Date(String(s).replace(' ', 'T')); return isNaN(+x) ? String(s) : x.toLocaleDateString('vi-VN'); };
export const ago = (s?: string | null) => {
    if (!s) return '';
    const m = Math.round((Date.now() - +new Date(String(s).replace(' ', 'T'))) / 60000);
    if (isNaN(m)) return '';
    if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`; if (m < 1440) return `${Math.round(m / 60)} giờ trước`; return `${Math.round(m / 1440)} ngày trước`;
};
/** class CSS theo mức điểm: dưới 5 đỏ, từ 8 trở lên xanh */
export const scoreCls = (v: any) => (v == null || v === '' ? '' : Number(v) < 3.5 ? 'bad' : Number(v) < 5 ? 'low' : Number(v) >= 8 ? 'good' : '');
export const semLabel = (s: number) => (s === 0 ? 'Cả năm' : `Học kỳ ${s}`);

export interface PageProps { meta: any; ctx: Ctx; tick: number; refresh: () => void; go: (tab: string, extra?: any) => void; focus?: any; toast: (k: 'ok' | 'err' | 'info', t: string, x?: string) => void }