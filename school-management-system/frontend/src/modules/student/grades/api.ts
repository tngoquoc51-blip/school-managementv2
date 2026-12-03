// Client gọi API Bảng điểm học sinh (token hs_token của cổng học sinh)
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/$/, '');
const BASES = ['/v1/hs/grade-center', '/hs/grade-center'];
let okBase: string | null = null;

export function hsToken(): string {
    try { return localStorage.getItem('hs_token') || sessionStorage.getItem('hs_token') || ''; } catch { return ''; }
}

export class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) { super(message); this.status = status; }
}

async function send(base: string, method: string, path: string, body?: any, blob?: boolean): Promise<any> {
    const res = await fetch(API + base + path, {
        method,
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + hsToken(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (blob && res.ok) return { blob: await res.blob(), res };
    let json: any = null;
    try { json = await res.json(); } catch { /* không phải JSON */ }
    return { json, res };
}

export async function call(method: string, path: string, body?: any): Promise<any> {
    const bases = okBase ? [okBase] : BASES;
    let last: any = null;
    for (const b of bases) {
        let r: any;
        try { r = await send(b, method, path, body); } catch { throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng hoặc thử lại.', 0); }
        // 404 của Laravel (route không tồn tại) không có cờ success → thử prefix khác
        if (r.res.status === 404 && !(r.json && 'success' in r.json)) { last = r; continue; }
        okBase = b;
        if (!r.res.ok || (r.json && r.json.success === false)) {
            throw new ApiError((r.json && r.json.message) || 'Có lỗi xảy ra (' + r.res.status + ').', r.res.status);
        }
        return r.json;
    }
    throw new ApiError('Chưa tìm thấy API Bảng điểm. Hãy kiểm tra đã thêm route vào routes/api.php (trước route alias) và chạy optimize:clear.', last ? last.res.status : 404);
}

export const get = (p: string) => call('GET', p);
export const post = (p: string, b?: any) => call('POST', p, b ?? {});
export const put = (p: string, b?: any) => call('PUT', p, b ?? {});
export const del = (p: string) => call('DELETE', p);

export async function download(path: string, filename: string) {
    const base = okBase || BASES[0];
    const { blob, res } = await send(base, 'GET', path, undefined, true);
    if (!blob) throw new ApiError('Không xuất được file (' + res.status + ').', res.status);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const qs = (o: Record<string, any>) =>
    '?' + Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => k + '=' + encodeURIComponent(String(v))).join('&');