'use client';
import { useCallback, useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '');
const readStore = (k: string) => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } };

export class LvError extends Error { constructor(m: string, public status: number) { super(m); } }

export async function api<T = any>(path: string, o: { method?: string; body?: unknown; q?: Record<string, string | number | undefined | null> } = {}): Promise<T> {
    const p = new URLSearchParams();
    Object.entries(o.q ?? {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); });
    let res: Response;
    try {
        res = await fetch(`${API}/gv/teacher/homeroom/lv${path ? '/' + path : ''}${p.toString() ? '?' + p : ''}`, {
            method: o.method ?? 'GET',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${readStore('token') ?? ''}` },
            body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
        });
    } catch { throw new LvError('Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.', 0); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
        const first = j?.errors ? (Object.values(j.errors as Record<string, string[]>)[0] ?? [])[0] : '';
        const fb = res.status === 401 ? 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.' : res.status === 403 ? 'Chỉ tài khoản giáo viên chủ nhiệm mới dùng được chức năng này.' : res.status === 404 ? 'Không tìm thấy dữ liệu (hoặc backend chưa có API này).' : 'Có lỗi xảy ra, vui lòng thử lại.';
        throw new LvError(j?.message || first || fb, res.status);
    }
    return (j && 'data' in j ? j.data : j) as T;
}

export function useGet<T = any>(path: string | null, q: Record<string, any> = {}, tick = 0) {
    const [data, setData] = useState<T | null>(null);
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(true);
    const key = JSON.stringify(q);
    const load = useCallback(() => {
        if (path === null) return;
        setLoading(true);
        api<T>(path, { q: JSON.parse(key) }).then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message)).finally(() => setLoading(false));
    }, [path, key]);
    useEffect(() => { load(); }, [load, tick]);
    return { data, err, loading, reload: load };
}

export type Row = { id: number; student_id: number; code: string; full_name: string; leave_type: string; type_label: string; from_date: string; to_date: string; days: number; reason: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; reviewer_note: string | null; reviewed_at: string | null; created_at: string; overdue: boolean; age_days: number };
export type Overview = {
    class: { id: number; name: string; grade: number; students: number };
    counts: { total: number; pending: number; approved: number; rejected: number; cancelled: number; overdue: number };
    on_leave: { id: number; code: string; full_name: string; to_date: string; leave_type: string }[];
    upcoming: { id: number; code: string; full_name: string; from_date: string; to_date: string; leave_type: string }[];
    by_type: Record<string, number>; months: { m: string; count: number; days: number }[]; top: { id: number; code: string; full_name: string; n: number; days: number }[];
    avg_hours: number | null; alerts: { level: 'info' | 'warn' | 'bad'; text: string }[];
};
export type Toast = (m: string, k?: 'ok' | 'err', t?: string) => void;

export const STATUS: Record<string, { label: string; tone: string }> = {
    pending: { label: 'Chờ duyệt', tone: 'amber' }, approved: { label: 'Đã duyệt', tone: 'green' }, rejected: { label: 'Từ chối', tone: 'red' }, cancelled: { label: 'Đã hủy', tone: 'gray' },
};
export const TYPES: Record<string, string> = { sick: 'Ốm đau', family: 'Việc gia đình', other: 'Lý do khác' };
export const EV: Record<string, string> = { create: 'Lập đơn', approve: 'Duyệt đơn', reject: 'Từ chối đơn', cancel: 'Hủy đơn', reopen: 'Mở lại đơn' };
export const ATT: Record<string, { label: string; tone: string }> = { present: { label: 'Có mặt', tone: 'green' }, late: { label: 'Đi muộn', tone: 'amber' }, excused: { label: 'Vắng có phép', tone: 'blue' }, unexcused: { label: 'Vắng không phép', tone: 'red' } };
export const fmtDate = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
export const fmtDT = (s?: string | null) => (s ? `${s.slice(11, 16)} ${fmtDate(s)}` : '—');
export const range = (a: string, b: string) => (a === b ? fmtDate(a) : `${fmtDate(a)} – ${fmtDate(b)}`);
export const initials = (n: string) => n.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();
export const QUICK_OK = ['Đồng ý, chúc em mau khỏe.', 'Đồng ý, em nhớ xin bài học còn thiếu.', 'Đồng ý, gia đình lưu ý nộp giấy xác nhận khi em đi học lại.'];
export const QUICK_NO = ['Cần bổ sung giấy xác nhận của cơ sở y tế.', 'Thời gian nghỉ trùng lịch kiểm tra, đề nghị đổi ngày.', 'Lý do chưa rõ, đề nghị phụ huynh liên hệ giáo viên chủ nhiệm.'];