import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, getToken } from './hr-seating';

export { errText, fmtDate, timeAgo, hueOf, downloadCsv, num } from './hr-seating';
export type Params = Record<string, string | number | boolean | undefined | null>;

/** API Liên hệ phụ huynh: /api/v1/homeroom/contact (dùng chung cách đăng nhập với Sơ đồ & Sĩ số lớp). */
const API = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');
const BASE = `${API}/v1/homeroom/contact`;

async function call<T>(method: string, path: string, body?: unknown, params?: Params): Promise<{ data: T; message: string }> {
    const token = getToken();
    const q = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) q.set(k, String(v)); });
    const url = `${BASE}${path.startsWith('/') ? path : '/' + path}${q.toString() ? '?' + q.toString() : ''}`; // luôn có dấu / giữa BASE và đường dẫn
    let res: Response;
    try {
        res = await fetch(url, {
            method, cache: 'no-store', body: body !== undefined ? JSON.stringify(body) : undefined,
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        });
    } catch { throw new ApiError('Không kết nối được máy chủ. Hãy kiểm tra Laragon (Apache/MySQL) và địa chỉ API.', 0); }
    let json: any = null;
    try { json = await res.json(); } catch { /* không phải JSON */ }
    if (!res.ok || json?.success === false) {
        const first = json?.errors && typeof json.errors === 'object' ? (Object.values(json.errors)[0] as any)?.[0] : null;
        const msg = res.status === 401 ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' : res.status === 403 ? 'Bạn không có quyền xem lớp này.' : first || json?.message || `Lỗi máy chủ (${res.status})`;
        throw new ApiError(msg, res.status, json);
    }
    return { data: json?.data as T, message: json?.message || '' };
}

export const hcGet = async <T = any>(path: string, params?: Params) => (await call<T>('GET', path, undefined, params)).data;
export const hcSend = <T = any>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown, params?: Params) => call<T>(method, path, body, params);

/** Tải dữ liệu có loading/error/reload; tự tải lại khi đường dẫn hoặc tham số đổi. */
export function useHc<T = any>(path: string | null, params: Params = {}) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(!!path);
    const [error, setError] = useState<string | null>(null);
    const seq = useRef(0);
    const key = path + '|' + JSON.stringify(params);
    const load = useCallback(async (silent = false) => {
        if (!path) return;
        const n = ++seq.current; if (!silent) setLoading(true);
        try { const d = await hcGet<T>(path, params); if (n === seq.current) { setData(d); setError(null); } }
        catch (e: any) { if (n === seq.current) setError(e?.message || 'Có lỗi xảy ra.'); }
        finally { if (n === seq.current) setLoading(false); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    useEffect(() => { load(); }, [load]);
    return { data, loading, error, reload: () => load(true), refresh: load };
}

export const dmy = (s?: string | null) => { if (!s) return '–'; const d = new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T')); return isNaN(+d) ? s : d.toLocaleDateString('vi-VN'); };
export const hm = (s?: string | null) => { if (!s) return ''; const d = new Date(s.replace(' ', 'T')); return isNaN(+d) ? '' : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); };
export const dow = (s: string) => ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'][new Date(s.length <= 10 ? s + 'T00:00:00' : s.replace(' ', 'T')).getDay()];
export const ago = (s?: string | null) => {
    if (!s) return 'Chưa liên hệ';
    const days = Math.floor((Date.now() - +new Date(s.replace(' ', 'T'))) / 86400000);
    return days <= 0 ? 'Hôm nay' : days === 1 ? 'Hôm qua' : days < 30 ? `${days} ngày trước` : days < 365 ? `${Math.floor(days / 30)} tháng trước` : dmy(s);
};
export const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const CHANNEL_ICON: Record<string, string> = { call: '📞', sms: '💬', zalo: '🟦', message: '🔔', meeting: '🤝', home_visit: '🏠', email: '✉️' };