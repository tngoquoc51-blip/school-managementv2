'use client';
import { useCallback, useEffect, useState } from 'react';
export { api, KtError, qs, vnd, vndShort, fmtDate, fmtDateTime, downloadCsv } from '../../periods/_lib/api';
import { api } from '../../periods/_lib/api';

export type Line = { id: number; kind: 'revenue' | 'expense'; category: string; name: string; planned: number; note: string | null; actual: number; invoiced: number | null; pending: number; pct: number };
export type Plan = {
    id: number; code: string; name: string; status: 'draft' | 'submitted' | 'approved' | 'rejected' | 'locked'; note: string | null; school_year_id: number;
    submitted_by: string | null; decided_by: string | null; decided_at: string | null; reject_reason: string | null; lines: Line[];
    totals: { rev_planned: number; rev_actual: number; exp_planned: number; exp_actual: number; exp_pending: number };
};
export type Meta = { years: { id: number; label: string; is_current: boolean }[]; current_year_id: number; revenue_categories: Record<string, string>; expense_categories: Record<string, string>; can_approve: boolean };
export type Overview = { plan: Plan | null; invoiced: number; collected: number; debt: number; students: number; months: { m: string; collected: number; spent: number }[]; alerts: { level: 'info' | 'warn' | 'bad'; text: string }[] };

export const STATUS: Record<string, { label: string; tone: string }> = {
    draft: { label: 'Bản nháp', tone: 'gray' }, submitted: { label: 'Chờ phê duyệt', tone: 'amber' }, approved: { label: 'Đã phê duyệt', tone: 'green' },
    rejected: { label: 'Bị từ chối', tone: 'red' }, locked: { label: 'Đã khóa sổ', tone: 'blue' },
    pending: { label: 'Chờ duyệt', tone: 'amber' },
};
export const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử' };
export const LOG_LABEL: Record<string, string> = { create: 'Tạo dự toán', update: 'Cập nhật', submit: 'Trình duyệt', approve: 'Phê duyệt', reject: 'Từ chối', reopen: 'Mở lại', lock: 'Khóa sổ',
    line_add: 'Thêm dòng', line_update: 'Sửa dòng', line_delete: 'Xóa dòng', exp_add: 'Lập phiếu chi', exp_update: 'Sửa phiếu chi', exp_delete: 'Xóa phiếu chi', exp_approve: 'Duyệt phiếu chi', exp_reject: 'Từ chối phiếu chi' };
export const monthLabel = (m: string) => `T${Number(m.slice(5, 7))}/${m.slice(2, 4)}`;

/** Gọi GET /api/kt/budget/<path> và tự tải lại khi path hoặc tick đổi. */
export function useGet<T = any>(path: string | null, tick = 0) {
    const [data, setData] = useState<T | null>(null);
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(true);
    const load = useCallback(() => {
        if (!path) return;
        setLoading(true);
        api<T>(`budget/${path}`).then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message || 'Lỗi tải dữ liệu')).finally(() => setLoading(false));
    }, [path]);
    useEffect(() => { load(); }, [load, tick]);
    return { data, err, loading, reload: load };
}
export type Toast = (m: string, k?: 'ok' | 'err', t?: string) => void;