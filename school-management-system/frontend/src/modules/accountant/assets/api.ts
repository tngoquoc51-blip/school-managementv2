/**
 * API Tài sản & vật tư - gọi backend Laravel (Modules/Assets), prefix /api/v1/assets.
 * Token đăng nhập lấy từ localStorage / sessionStorage giống các trang Kế toán khác.
 */
const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
const TOKEN_KEYS = ['kt_token', 'token', 'staff_token', 'sm_staff_token', 'accessToken', 'access_token'];

export class ApiError extends Error {
    status: number;
    errors?: Record<string, string[]>;
    constructor(message: string, status: number, errors?: Record<string, string[]>) {
        super(message);
        this.status = status;
        this.errors = errors;
    }
}

function token(): string | null {
    if (typeof window === 'undefined') return null;
    for (const k of TOKEN_KEYS) {
        const v = localStorage.getItem(k) ?? sessionStorage.getItem(k);
        if (v) return v;
    }
    return null;
}

export const qs = (params?: Record<string, unknown>) => {
    if (!params) return '';
    const p = Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null && v !== false);
    return p.length ? '?' + p.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v === true ? 1 : v))}`).join('&') : '';
};

function headers(json = true): HeadersInit {
    const t = token();
    return { Accept: 'application/json', ...(json ? { 'Content-Type': 'application/json' } : {}), ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

function fail(res: Response, json: any): never {
    if (res.status === 401 && typeof window !== 'undefined') setTimeout(() => (window.location.href = '/login'), 1200);
    const first = json?.errors ? (Object.values(json.errors)[0] as string[])?.[0] : undefined;
    throw new ApiError(first || json?.message || `Lỗi ${res.status}`, res.status, json?.errors);
}

async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`${BASE}/assets/${path}`, { method, headers: headers(), body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
        throw new ApiError('Không kết nối được máy chủ. Hãy kiểm tra backend (php artisan serve) và MySQL.', 0);
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) fail(res, json);
    return (json?.data ?? json) as T;
}

export const api = {
    get: <T = any>(path: string, params?: Record<string, unknown>) => call<T>('GET', path + qs(params)),
    post: <T = any>(path: string, body?: unknown) => call<T>('POST', path, body ?? {}),
    put: <T = any>(path: string, body?: unknown) => call<T>('PUT', path, body ?? {}),
    del: <T = any>(path: string) => call<T>('DELETE', path),
    /** Tải file CSV có kèm token (không mở tab mới được vì cần header Authorization). */
    async download(path: string, params?: Record<string, unknown>) {
        let res: Response;
        try {
            res = await fetch(`${BASE}/assets/${path}${qs(params)}`, { headers: headers(false) });
        } catch {
            throw new ApiError('Không kết nối được máy chủ.', 0);
        }
        if (!res.ok) fail(res, await res.json().catch(() => ({})));
        const blob = await res.blob();
        const cd = res.headers.get('content-disposition') || '';
        const name = /filename="?([^";]+)"?/.exec(cd)?.[1] || 'bao-cao.csv';
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    },
};