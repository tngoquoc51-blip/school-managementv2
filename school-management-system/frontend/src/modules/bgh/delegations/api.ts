import { useEffect, useState } from 'react';
import api from '@/services/api';

const d = (r: any) => r.data?.data;

export function errMsg(e: any, fallback = 'Có lỗi xảy ra'): string {
    const r = e?.response;
    if (!r) return 'Không kết nối được máy chủ API. Kiểm tra Laragon đang chạy.';
    return r.data?.message || fallback;
}

/** Cổng Ban giám hiệu có thể lưu token ở khóa khác → thử lần lượt các token đang có trong trình duyệt. */
function tokenCandidates(): string[] {
    const out: string[] = [];
    try {
        const add = (v: string | null) => { const t = (v || '').replace(/^"|"$/g, ''); if (t.length > 20 && !t.startsWith('{') && !t.startsWith('[') && !out.includes(t)) out.push(t); };
        ['bgh_token', 'staff_token', 'access_token', 'auth_token', 'token', 'gv_token'].forEach((k) => add(localStorage.getItem(k)));
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i) || ''; if (/token/i.test(k)) add(localStorage.getItem(k)); }
    } catch {}
    return out;
}
let goodToken: string | null = null;

let prefix: string | null = null;
const PREFIXES = ['/bgh/delegations', '/v1/bgh/delegations'];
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

export const dgApi = {
    meta: () => call('get', '/meta').then(d),
    overview: () => call('get', '/overview').then(d),
    list: (p: any) => call('get', '/list', { params: clean(p) }).then(d),
    calendar: (p: any) => call('get', '/calendar', { params: clean(p) }).then(d),
    show: (id: number) => call('get', `/item/${id}`).then(d),
    create: (v: any) => call('post', '', { data: v }).then(d),
    update: (id: number, v: any) => call('put', `/item/${id}`, { data: v }).then(d),
    extend: (id: number, v: any) => call('post', `/item/${id}/extend`, { data: v }).then(d),
    revoke: (id: number, reason: string) => call('post', `/item/${id}/revoke`, { data: { reason } }).then(d),
    remove: (id: number) => call('delete', `/item/${id}`).then(d),
    check: (p: any) => call('get', '/check', { params: clean(p) }).then(d),
    matrix: () => call('get', '/matrix').then(d),
    inbox: (staff_id?: number | string) => call('get', '/inbox', { params: clean({ staff_id }) }).then(d),
    acts: (p: any = {}) => call('get', '/acts', { params: clean(p) }).then(d),
    logs: (p: any = {}) => call('get', '/logs', { params: clean(p) }).then(d),
    notices: (p: any = {}) => call('get', '/notices', { params: clean(p) }).then(d),
    readNotices: (v: any) => call('post', '/notices/read', { data: v }).then(d),
    templates: () => call('get', '/templates').then(d),
    saveTemplate: (v: any, id?: number) => (id ? call('put', `/templates/${id}`, { data: v }) : call('post', '/templates', { data: v })).then(d),
    delTemplate: (id: number) => call('delete', `/templates/${id}`),
    settings: () => call('get', '/settings').then(d),
    saveSettings: (v: any) => call('put', '/settings', { data: v }).then(d),
    download: async (p: any, name: string) => {
        const r = await call('get', '/export', { params: clean(p), responseType: 'blob' });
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

export type Kind = '' | 'ok' | 'warn' | 'bad' | 'info' | 'pri';
export const STATE: Record<string, [string, Kind]> = { active: ['Đang hiệu lực', 'ok'], scheduled: ['Sắp hiệu lực', 'info'], expired: ['Đã hết hạn', ''], revoked: ['Đã thu hồi', 'bad'] };
export const STATE_COLOR: Record<string, string> = { active: '#16a34a', scheduled: '#0b63ce', expired: '#94a3b8', revoked: '#e11d48' };
export const ROLE: Record<string, string> = { principal: 'Ban giám hiệu', vice_principal: 'Phó hiệu trưởng', academic: 'Giáo vụ', super_admin: 'Quản trị hệ thống', accountant: 'Kế toán', teacher: 'Giáo viên', homeroom_teacher: 'GV chủ nhiệm', department_head: 'Tổ trưởng' };
export const PRIORITY: Record<string, [string, Kind]> = { urgent: ['Khẩn', 'bad'], high: ['Cao', 'warn'], normal: ['Thường', ''], low: ['Thấp', ''] };
export const ACTION: Record<string, [string, Kind]> = { approve: ['Đã duyệt', 'ok'], reject: ['Từ chối', 'bad'], return: ['Trả lại', 'warn'], forward: ['Chuyển cấp trên', 'info'] };
export const LOG_ACTION: Record<string, [string, Kind]> = { create: ['Tạo mới', 'ok'], update: ['Cập nhật', 'info'], extend: ['Gia hạn', 'pri'], revoke: ['Thu hồi', 'bad'], delete: ['Xóa', 'bad'], setting: ['Quy tắc', 'warn'], template: ['Mẫu', ''] };

export const nf = (n: any, d = 0) => (n == null || n === '' ? '—' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: d }));
export const money = (n: any) => (n == null ? 'Không giới hạn' : `${Number(n).toLocaleString('vi-VN')}đ`);
export const fmtD = (s?: string | null) => { if (!s) return '—'; const x = new Date(String(s).replace(' ', 'T')); return isNaN(+x) ? String(s) : x.toLocaleDateString('vi-VN'); };
export const fmtDT = (s?: string | null) => { if (!s) return '—'; const x = new Date(String(s).replace(' ', 'T')); return isNaN(+x) ? String(s) : x.toLocaleString('vi-VN', { hour12: false }); };
export const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
export const addDays = (s: string, n: number) => { const x = new Date(s + 'T00:00:00'); x.setDate(x.getDate() + n); return iso(x); };
export const diffDays = (a: string, b: string) => Math.round((+new Date(b + 'T00:00:00') - +new Date(a + 'T00:00:00')) / 86400000);
export const ago = (s?: string | null) => {
    if (!s) return '';
    const m = Math.round((Date.now() - +new Date(String(s).replace(' ', 'T'))) / 60000);
    if (isNaN(m)) return '';
    if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`; if (m < 1440) return `${Math.round(m / 60)} giờ trước`; return `${Math.round(m / 1440)} ngày trước`;
};

export interface PageProps { meta: any; tick: number; refresh: () => void; go: (tab: string, extra?: any) => void; openDetail: (id: number) => void; openForm: (init?: any) => void; focus?: any }