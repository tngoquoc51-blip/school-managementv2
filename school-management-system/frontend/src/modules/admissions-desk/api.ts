import axios, { AxiosError } from 'axios';

const ROOT = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');
// Tự thêm /v1 nếu NEXT_PUBLIC_API_URL chỉ trỏ tới .../api
const BASE = (/\/v\d+$/.test(ROOT) ? ROOT : ROOT + '/v1') + '/admissionsdesk';

export const http = axios.create({ baseURL: BASE, headers: { Accept: 'application/json' }, timeout: 30000 });

/** Dùng lại token đăng nhập nhân sự của hệ thống (nếu có) để ghi đúng tên người thao tác. */
const KEYS = ['staff_token', 'academic_token', 'giaovu_token', 'accountant_token', 'token', 'access_token', 'auth_token'];
http.interceptors.request.use((cfg) => {
    try { for (const k of KEYS) { const v = localStorage.getItem(k); if (v && v.length >= 32) { cfg.headers.Authorization = `Bearer ${v}`; break; } } } catch { /* bỏ qua */ }
    return cfg;
});

export function errMsg(e: unknown): string {
    const ax = e as AxiosError<{ message?: string }>;
    if (ax?.response?.data?.message) return ax.response.data.message;
    if (ax?.code === 'ERR_NETWORK') return 'Không kết nối được máy chủ API. Hãy kiểm tra Laragon (Apache/MySQL) và địa chỉ NEXT_PUBLIC_API_URL.';
    if (ax?.code === 'ECONNABORTED') return 'Máy chủ phản hồi quá lâu, vui lòng thử lại.';
    return (e as Error)?.message || 'Có lỗi xảy ra.';
}
export const errStatus = (e: unknown) => (e as AxiosError)?.response?.status;

interface Envelope<T> { success: boolean; message: string; data: T }
function clean(p?: Record<string, unknown>) {
    const o: Record<string, unknown> = {};
    Object.entries(p || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) o[k] = v; });
    return o;
}
export async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
    return (await http.get<Envelope<T>>(url, { params: clean(params) })).data.data;
}
export async function send<T = unknown>(method: 'post' | 'put' | 'delete', url: string, body?: unknown): Promise<{ data: T; message: string }> {
    const r = await http.request<Envelope<T>>({ method, url, data: body });
    return { data: r.data.data, message: r.data.message };
}
export async function download(params: Record<string, unknown>, fallback: string) {
    const r = await http.get('/admissions/export', { params: clean(params), responseType: 'blob' });
    const m = /filename="?([^";]+)"?/.exec(String(r.headers['content-disposition'] || ''));
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url; a.download = m?.[1] || fallback; document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
}