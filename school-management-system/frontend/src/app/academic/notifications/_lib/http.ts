import { clearSession, getToken } from '../../_lib/api';

/**
 * Gọi API Trung tâm thông báo Giáo vụ: /api/gv/an/...  (token đăng nhập Giáo vụ lưu ở localStorage 'gv_token').
 * Khác api() chung của cổng Giáo vụ ở chỗ trả về TOÀN BỘ JSON (data + meta + counts + message) vì danh sách có phân trang.
 *
 * Lưu ý về giờ: máy chủ ghi giờ theo múi giờ Asia/Ho_Chi_Minh. Với giờ hẹn gửi / hết hạn, bộ máy thông báo
 * lưu đúng chuỗi giờ nhận được (xem toServerTime bên dưới) nên toàn bộ thời gian đều hiển thị theo giờ Việt Nam.
 */
const RAW = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';
const BASE = RAW.replace(/\/v1\/?$/, '');

export class PlError extends Error {
    status: number;
    errors?: Record<string, string>;
    constructor(m: string, status: number, errors?: Record<string, string>) { super(m); this.status = status; this.errors = errors; }
}

type Q = Record<string, string | number | boolean | null | undefined>;
export interface Res<T> { data: T; meta?: any; counts?: any; message?: string; raw: any }

const qs = (o?: Q) => {
    const p = new URLSearchParams();
    Object.entries(o || {}).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') p.set(k, String(v)); });
    const s = p.toString();
    return s ? `?${s}` : '';
};

const headers = () => ({ Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${getToken() ?? ''}` });

function fail(res: Response, json: any): never {
    if (res.status === 401) {
        clearSession();
        if (typeof window !== 'undefined') window.location.href = '/login/academic';
    }
    const errs = json?.errors && typeof json.errors === 'object'
        ? Object.fromEntries(Object.entries(json.errors).map(([k, v]) => [k, Array.isArray(v) ? String(v[0]) : String(v)]))
        : undefined;
    throw new PlError(json?.message || 'Có lỗi xảy ra, vui lòng thử lại.', res.status, errs as Record<string, string> | undefined);
}

export async function call<T = any>(path: string, opts: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; query?: Q } = {}): Promise<Res<T>> {
    let res: Response;
    try {
        res = await fetch(`${BASE}/gv/an/${path}${qs(opts.query)}`, {
            method: opts.method || 'GET', headers: headers(), body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        });
    } catch {
        throw new PlError('Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.', 0);
    }
    let json: any = null;
    try { json = await res.json(); } catch { /* không phải JSON */ }
    if (!res.ok) fail(res, json);
    return { data: (json?.data ?? json) as T, meta: json?.meta, counts: json?.counts, message: json?.message, raw: json };
}

/** Tải file (CSV) có kèm token. */
export async function download(path: string, filename: string) {
    const res = await fetch(`${BASE}/gv/an/${path}`, { headers: { Authorization: `Bearer ${getToken() ?? ''}` } });
    if (!res.ok) { let j: any = null; try { j = await res.json(); } catch { /* */ } fail(res, j); }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Giờ hẹn gửi / hết hạn: nhập theo giờ Việt Nam (datetime-local) → gửi lên dạng 'YYYY-MM-DDTHH:mm:00Z' để máy chủ lưu đúng giờ đó. */
export const toServerTime = (local: string) => (local ? `${local.length === 16 ? local : local.slice(0, 16)}:00Z` : '');
/** Chuỗi giờ máy chủ (YYYY-MM-DD HH:mm:ss) → giá trị cho input datetime-local. */
export const toInputTime = (s?: string | null) => (s ? s.replace(' ', 'T').slice(0, 16) : '');