import { useEffect, useState } from 'react';
import api from '@/services/api';

const d = (r: any) => r.data?.data;

export function errMsg(e: any, fallback = 'Có lỗi xảy ra'): string {
    const r = e?.response;
    if (!r) return 'Không kết nối được máy chủ API. Kiểm tra Laragon đang chạy.';
    return r.data?.message || fallback;
}

/** Tự dò tiền tố route: /statistics hoặc /v1/statistics (tùy cấu hình ModuleLoader & NEXT_PUBLIC_API_URL) */
let prefix: string | null = null;
const PREFIXES = ['/statistics', '/v1/statistics'];
async function call(method: string, path: string, opts: any = {}) {
    const list = prefix ? [prefix] : PREFIXES;
    let last: any;
    for (const p of list) {
        try {
            const r = await api.request({ method, url: p + path, ...opts });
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

export const reportApi = {
    meta: (p: any = {}) => call('get', '/meta', { params: clean(p) }).then(d),
    overview: (p: any) => call('get', '/overview', { params: clean(p) }).then(d),
    students: (p: any) => call('get', '/students', { params: clean(p) }).then(d),
    classDetail: (id: number, p: any) => call('get', `/students/class/${id}`, { params: clean(p) }).then(d),
    academic: (p: any) => call('get', '/academic', { params: clean(p) }).then(d),
    attendance: (p: any) => call('get', '/attendance', { params: clean(p) }).then(d),
    finance: (p: any) => call('get', '/finance', { params: clean(p) }).then(d),
    teachers: (p: any) => call('get', '/teachers', { params: clean(p) }).then(d),
    exportTypes: () => call('get', '/export-types').then(d),
    exportLogs: () => call('get', '/export-logs').then(d),
    saved: () => call('get', '/saved').then(d),
    saveFilter: (v: any) => call('post', '/saved', { data: v }),
    deleteSaved: (id: number) => call('delete', `/saved/${id}`),
    download: async (type: string, p: any) => {
        const r = await call('get', `/export/${type}`, { params: clean(p), responseType: 'blob' });
        const url = URL.createObjectURL(r.data);
        const a = document.createElement('a');
        a.href = url; a.download = `bao-cao-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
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

/* ---- định dạng ---- */
export const nf = (n: any, d = 0) => (n == null || n === '' ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
export const vnd = (n: any) => (n == null ? '—' : `${Number(n).toLocaleString('vi-VN')} đ`);
export const vndShort = (n: any) => {
    const v = Number(n || 0);
    if (Math.abs(v) >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`;
    if (Math.abs(v) >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
    if (Math.abs(v) >= 1e3) return `${(v / 1e3).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} N`;
    return String(v);
};
export const pct = (n: any) => (n == null ? '—' : `${Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`);
export const fmtDT = (s?: string | null) => {
    if (!s) return '—';
    const x = new Date(s.replace(' ', 'T'));
    return isNaN(+x) ? s : x.toLocaleString('vi-VN', { hour12: false });
};
export const fmtD = (s?: string | null) => {
    if (!s) return '—';
    const x = new Date(String(s).slice(0, 10) + 'T00:00:00');
    return isNaN(+x) ? s : x.toLocaleDateString('vi-VN');
};