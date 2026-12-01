import { clearSession, getToken } from '@/app/academic/_lib/api';

/** API Giáo vụ: /api/gv/website/inbox/*  (+ /inbox-x/* cho phần liên kết học sinh / GVCN). */
const RAW = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api';
export const BASE = RAW.replace(/\/v1\/?$/, '');

export class ContactApiError extends Error {
    status: number;
    errors?: Record<string, string>;
    constructor(m: string, status: number, errors?: Record<string, string>) { super(m); this.status = status; this.errors = errors; }
}

/**
 * Khác hàm api() cũ: có thời gian chờ tối đa và báo lỗi RÕ RÀNG khi máy chủ trả về rỗng / không phải JSON
 * (trước đây trường hợp này làm trang đứng mãi ở “Đang tải…”).
 */
async function call(path: string, method = 'GET', body?: unknown, ms = 20000): Promise<any> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    let res: Response;
    try {
        res = await fetch(`${BASE}/gv/${path}`, {
            method, signal: ctl.signal,
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${getToken() ?? ''}` },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    } catch (e: any) {
        clearTimeout(timer);
        throw new ContactApiError(e?.name === 'AbortError'
            ? `Máy chủ không phản hồi sau ${ms / 1000} giây. Hãy kiểm tra backend (php artisan serve) và MySQL trong Laragon.`
            : 'Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy ở cổng 8000.', 0);
    }
    clearTimeout(timer);
    const text = await res.text();
    let json: any = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* không phải JSON */ }
    if (res.status === 401 && path !== 'login') {
        clearSession();
        if (typeof window !== 'undefined') window.location.href = '/login/academic';
    }
    if (!res.ok) throw new ContactApiError(json?.message || `Máy chủ báo lỗi ${res.status}.`, res.status, json?.errors);
    if (json === null) throw new ContactApiError(`Máy chủ trả về dữ liệu không hợp lệ (mã ${res.status}). Mở F12 → Network để xem phản hồi.${text ? ' Nội dung: ' + text.slice(0, 140) : ''}`, res.status);
    return json;
}

const qs = (o: Record<string, any>) => {
    const p = new URLSearchParams();
    Object.entries(o).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '' && v !== false) p.set(k, v === true ? '1' : String(v)); });
    const s = p.toString();
    return s ? `?${s}` : '';
};
const I = 'website/inbox';

export const academicContact = {
    staff: () => call('website/staff'),
    overview: () => call(`${I}/overview`),
    inbox: (params: Record<string, any>) => call(`${I}${qs(params)}`),
    exportRows: (params: Record<string, any>) => call(`${I}/export${qs(params)}`),
    show: (id: number) => call(`${I}/${id}`),
    update: (id: number, body: Record<string, any>) => call(`${I}/${id}`, 'PUT', body),
    addEvent: (id: number, body: Record<string, any>) => call(`${I}/${id}/events`, 'POST', body),
    destroy: (id: number) => call(`${I}/${id}`, 'DELETE'),
    bulk: (body: { ids: number[]; action: string; value?: string }) => call(`${I}/bulk`, 'POST', body),

    templates: () => call(`${I}/templates`),
    templateSave: (id: number | null, body: Record<string, any>) => call(id ? `${I}/templates/${id}` : `${I}/templates`, id ? 'PUT' : 'POST', body),
    templateDelete: (id: number) => call(`${I}/templates/${id}`, 'DELETE'),

    report: (days: number) => call(`${I}/report?days=${days}`),
    settings: () => call(`${I}/settings`),
    saveSettings: (body: { sla_hours: number; signature: string }) => call(`${I}/settings`, 'PUT', body),

    directory: () => call('website/inbox-x/directory'),
    students: (q: string) => call(`website/inbox-x/students${qs({ q })}`),
    forward: (id: number, body: { class_id: number; note?: string }) => call(`website/inbox-x/${id}/forward`, 'POST', body),
    linkStudent: (id: number, student_id: number) => call(`website/inbox-x/${id}/link-student`, 'POST', { student_id }),

    /** Kiểm tra kết nối: dùng ở tab Cài đặt để chẩn đoán lỗi “Đang tải…”. */
    async diagnose(): Promise<{ name: string; ok: boolean; ms: number; detail: string }[]> {
        const out: { name: string; ok: boolean; ms: number; detail: string }[] = [];
        const t0 = performance.now();
        try { const r = await fetch(`${BASE}/health`, { headers: { Accept: 'application/json' } }); out.push({ name: 'Máy chủ backend (/api/health)', ok: r.ok, ms: Math.round(performance.now() - t0), detail: r.ok ? 'Đang chạy' : `Mã ${r.status}` }); }
        catch { out.push({ name: 'Máy chủ backend (/api/health)', ok: false, ms: Math.round(performance.now() - t0), detail: 'Không kết nối được – chưa chạy php artisan serve?' }); }
        for (const [name, path] of [['Đăng nhập Giáo vụ + dữ liệu hộp thư', `${I}/overview`], ['Danh sách lớp & GVCN', 'website/inbox-x/directory']] as const) {
            const t = performance.now();
            try { await call(path, 'GET', undefined, 12000); out.push({ name, ok: true, ms: Math.round(performance.now() - t), detail: 'Hoạt động tốt' }); }
            catch (e: any) { out.push({ name, ok: false, ms: Math.round(performance.now() - t), detail: e.message }); }
        }
        return out;
    },
};