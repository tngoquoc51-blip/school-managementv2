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

/** Tự dò tiền tố route: /teacher-report hoặc /v1/teacher-report */
let prefix: string | null = null;
const PREFIXES = ['/teacher-report', '/v1/teacher-report'];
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

export const trApi = {
    meta: (p: any = {}) => call('get', '/meta', { params: clean(p) }).then(d),
    overview: (p: any) => call('get', '/overview', { params: clean(p) }).then(d),
    results: (p: any) => call('get', '/results', { params: clean(p) }).then(d),
    resultDetail: (id: number, p: any) => call('get', `/results/${id}`, { params: clean(p) }).then(d),
    attendance: (p: any) => call('get', '/attendance', { params: clean(p) }).then(d),
    homework: (p: any) => call('get', '/homework', { params: clean(p) }).then(d),
    plans: (p: any) => call('get', '/plans', { params: clean(p) }).then(d),
    docs: (p: any) => call('get', '/documents', { params: clean(p) }).then(d),
    prefill: (p: any) => call('get', '/documents/prefill', { params: clean(p) }).then(d),
    doc: (id: number) => call('get', `/documents/${id}`).then(d),
    createDoc: (v: any, p: any) => call('post', '/documents', { data: v, params: clean(p) }).then(d),
    updateDoc: (id: number, v: any) => call('put', `/documents/${id}`, { data: v }).then(d),
    deleteDoc: (id: number) => call('delete', `/documents/${id}`),
    submitDoc: (id: number) => call('post', `/documents/${id}/submit`),
    reviewDoc: (id: number, action: 'approve' | 'return', note: string) => call('post', `/documents/${id}/review`, { data: { action, note } }),
    download: async (type: string, p: any) => {
        const r = await call('get', `/export/${type}`, { params: clean(p), responseType: 'blob' });
        const url = URL.createObjectURL(r.data);
        const a = document.createElement('a');
        a.href = url; a.download = `chuyen-mon-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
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

export const nf = (n: any, d = 0) => (n == null || n === '' ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
export const pct = (n: any) => (n == null ? '—' : `${Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`);
export const fmtDT = (s?: string | null) => {
    if (!s) return '—';
    const x = new Date(String(s).replace(' ', 'T'));
    return isNaN(+x) ? String(s) : x.toLocaleString('vi-VN', { hour12: false });
};
export const levelOf = (v: number | null) => (v == null ? '—' : v >= 8 ? 'Giỏi' : v >= 6.5 ? 'Khá' : v >= 5 ? 'Trung bình' : v >= 3.5 ? 'Yếu' : 'Kém');

export interface Filters { year?: string; semester?: string; teacher_id?: string }
export interface TabProps { f: Filters; meta: any; tick: number; go: (tab: string, extra?: any) => void; focus?: any }