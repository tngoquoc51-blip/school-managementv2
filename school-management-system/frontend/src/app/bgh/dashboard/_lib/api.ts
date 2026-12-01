'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Token nhân viên (Hiệu trưởng / Phó hiệu trưởng) – cùng nơi lưu với các trang BGH khác; local có thể dùng demo-token. */
function readToken(): string | null {
    try {
        return (
            localStorage.getItem('gv_token') ||
            localStorage.getItem('bgh_token') ||
            localStorage.getItem('staff_token') ||
            localStorage.getItem('token') ||
            null
        );
    } catch {
        return null;
    }
}

/** Gọi API Dashboard BGH thật: {API}/gv/bgh-dash/... (chỉ đọc). */
const BASE = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/v1\/?$/, '').replace(/\/$/, '');

export class DxError extends Error {
    constructor(message: string, public status = 0) { super(message); }
}

type Q = Record<string, string | number | boolean | null | undefined>;

export async function dx<T = any>(path: string, opt: { method?: string; query?: Q; body?: unknown } = {}): Promise<{ data: T; meta: any }> {
    const qs = new URLSearchParams();
    Object.entries(opt.query ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) qs.set(k, String(v)); });
    const url = `${BASE}/gv/bgh-dash/${path.replace(/^\//, '')}${qs.toString() ? `?${qs}` : ''}`;
    const token = readToken();
    let res: Response;
    try {
        res = await fetch(url, {
            method: opt.method ?? 'GET',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined,
        });
    } catch {
        throw new DxError('Không kết nối được máy chủ. Hãy kiểm tra Laragon (Apache/MySQL) và địa chỉ API.');
    }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = res.status === 401 ? 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'
            : res.status === 403 ? 'Chức năng này chỉ dành cho Ban giám hiệu.'
                : (json?.message as string) || `Lỗi máy chủ (${res.status}).`;
        throw new DxError(msg, res.status);
    }
    return { data: json.data as T, meta: json.meta };
}

/** Tải dữ liệu + tự làm mới. `deps` đổi (năm học, bộ lọc…) thì tải lại. */
export function useDx<T = any>(path: string | null, query: Q = {}, opt: { every?: number } = {}) {
    const [data, setData] = useState<T | null>(null);
    const [meta, setMeta] = useState<any>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [updated, setUpdated] = useState<Date | null>(null);
    const key = path ? path + JSON.stringify(query) : '';
    const seq = useRef(0);

    const load = useCallback(async (fresh = false, silent = false) => {
        if (!path) return;
        const n = ++seq.current;
        if (!silent) setLoading(true);
        try {
            const r = await dx<T>(path, { query: { ...query, fresh } });
            if (n !== seq.current) return;
            setData(r.data); setMeta(r.meta); setError(null); setUpdated(new Date());
        } catch (e: any) {
            if (n === seq.current) setError(e?.message || 'Có lỗi xảy ra.');
        } finally {
            if (n === seq.current) setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        if (!opt.every) return;
        const t = setInterval(() => { if (document.visibilityState === 'visible') load(false, true); }, opt.every);
        return () => clearInterval(t);
    }, [load, opt.every]);

    return { data, meta, error, loading, updated, reload: () => load(true), refresh: load };
}

/* ------------------------------------------------------------------ định dạng */
export const n0 = (v: any) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('vi-VN'));
export const n1 = (v: any, d = 1) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const pc = (v: any, d = 1) => (v === null || v === undefined ? '—' : `${n1(v, d)}%`);
export const money = (v: any) => {
    const x = Number(v ?? 0);
    if (Math.abs(x) >= 1e9) return `${n1(x / 1e9, 2)} tỷ`;
    if (Math.abs(x) >= 1e6) return `${n1(x / 1e6, 1)} triệu`;
    return `${n0(x)} đ`;
};
export const vnd = (v: any) => `${n0(v)} đ`;
export const dmy = (v?: string | null) => {
    if (!v) return '—';
    const d = new Date(v.length <= 10 ? v + 'T00:00:00' : v.replace(' ', 'T'));
    return isNaN(+d) ? v : d.toLocaleDateString('vi-VN');
};
export const hm = (v?: string | null) => {
    if (!v) return '';
    const d = new Date(v.replace(' ', 'T'));
    return isNaN(+d) ? '' : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};
export const ago = (v?: string | null) => {
    if (!v) return '';
    const s = (Date.now() - +new Date(v.replace(' ', 'T'))) / 1000;
    if (s < 60) return 'vừa xong';
    if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
    if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
    if (s < 86400 * 30) return `${Math.floor(s / 86400)} ngày trước`;
    return dmy(v);
};

export const LEVEL_COLOR: Record<string, string> = { 'Giỏi': '#0e9f8e', 'Khá': '#2f6fe4', 'Trung bình': '#e0a100', 'Yếu': '#e5702a', 'Kém': '#d6403a' };
export const CONDUCT_COLOR: Record<string, string> = { 'Tốt': '#0e9f8e', 'Khá': '#2f6fe4', 'Đạt': '#e0a100', 'Chưa đạt': '#d6403a' };
export const FLAG_SHORT: Record<string, string> = { hoc_luc: 'Học lực yếu', nhieu_mon_yeu: 'Nhiều môn yếu', vang_khong_phep: 'Vắng KP', hanh_kiem: 'Hạnh kiểm', cong_no: 'Nợ học phí', ky_luat: 'Kỷ luật' };
export const WEEKDAY = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];
export const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank: 'Chuyển khoản', transfer: 'Chuyển khoản', momo: 'MoMo', vnpay: 'VNPay', card: 'Thẻ' };

export function csv(name: string, rows: Record<string, any>[]) {
    if (!rows.length) return;
    const cols = Object.keys(rows[0]);
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = [cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}

/** Gọi API sẵn có của khu Giáo vụ/BGH (ví dụ duyệt đơn: POST approvals/{id}/decide). */
export async function gv<T = any>(path: string, body: unknown, method = 'POST'): Promise<T> {
    const token = readToken();
    let res: Response;
    try {
        res = await fetch(`${BASE}/gv/${path.replace(/^\//, '')}`, {
            method,
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(body),
        });
    } catch { throw new DxError('Không kết nối được máy chủ.'); }
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        const demo = token === 'demo-token' && res.status === 401;
        throw new DxError(demo ? 'Đang dùng tài khoản demo nên chưa duyệt được. Hãy đăng nhập bằng tài khoản Hiệu trưởng / Phó hiệu trưởng.' : (json?.message as string) || `Lỗi máy chủ (${res.status}).`, res.status);
    }
    return json as T;
}

export const ROLE_LABEL: Record<string, string> = { principal: 'Hiệu trưởng', vice_principal: 'Phó hiệu trưởng' };
export const PRIORITY: Record<string, [string, 'bad' | 'warn' | 'gray' | 'info']> = { urgent: ['Khẩn', 'bad'], high: ['Ưu tiên', 'warn'], normal: ['Bình thường', 'gray'], low: ['Thấp', 'gray'] };
export const RATING: Record<string, [string, 'ok' | 'info' | 'warn' | 'bad']> = { excellent: ['Xuất sắc', 'ok'], good: ['Tốt', 'info'], pass: ['Đạt', 'warn'], fail: ['Chưa đạt', 'bad'] };
export const PLAN_STATUS: Record<string, [string, 'ok' | 'info' | 'warn' | 'bad' | 'gray']> = { approved: ['Đã duyệt', 'ok'], pending: ['Chờ duyệt', 'warn'], revision: ['Cần sửa', 'bad'], draft: ['Nháp', 'gray'], running: ['Đang chạy', 'info'], done: ['Hoàn thành', 'ok'] };
export const hours = (h: number | null) => (h === null ? '' : h < 0 ? `trễ ${Math.abs(h) >= 48 ? Math.round(Math.abs(h) / 24) + ' ngày' : Math.abs(h) + ' giờ'}` : `còn ${h >= 48 ? Math.round(h / 24) + ' ngày' : h + ' giờ'}`);
