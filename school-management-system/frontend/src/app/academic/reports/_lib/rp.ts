'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, qs } from '../../_lib/api';
export { api, qs };

/** GET /api/gv/reports-hub/<path>?... (dữ liệu thật) */
export const rget = <T = any>(path: string, q: Record<string, string | number | null | undefined> = {}) => api<T>(`reports-hub/${path}${qs(q)}`);
export const rpost = <T = any>(path: string, body?: unknown) => api<T>(`reports-hub/${path}`, { method: 'POST', body });
export const rdel = <T = any>(path: string) => api<T>(`reports-hub/${path}`, { method: 'DELETE' });

export function useGet<T = any>(path: string, q: Record<string, any> = {}, tick = 0) {
    const [data, setData] = useState<T | null>(null);
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(true);
    const key = JSON.stringify(q);
    const load = useCallback(() => {
        setLoading(true);
        rget<T>(path, JSON.parse(key)).then((d) => { setData(d); setErr(''); }).catch((e) => setErr(e.message || 'Lỗi tải dữ liệu')).finally(() => setLoading(false));
    }, [path, key]);
    useEffect(() => { load(); }, [load, tick]);
    return { data, err, loading, reload: load };
}

export type Toast = (m: string, k?: 'ok' | 'err', t?: string) => void;
export type Filters = { semester: string; grade: string; classId: string };
export type Summary = { students: number; male: number; female: number; avg: number | null; ranks: Record<string, number>; conduct: Record<string, number>; pct_good: number; pct_weak: number; pct_conduct_good: number; abs_unexcused: number; att_rate: number | null };
export type ClassRow = Summary & { id: number; name: string; grade: number; teacher: string | null };

export const RANKS = ['Giỏi', 'Khá', 'Trung bình', 'Yếu', 'Kém'];
export const CONDUCT = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'];
export const RANK_COLOR: Record<string, string> = { 'Giỏi': '#10b981', 'Khá': '#0ea5e9', 'Trung bình': '#f59e0b', 'Yếu': '#f97316', 'Kém': '#ef4444' };
export const CON_COLOR: Record<string, string> = { 'Tốt': '#10b981', 'Khá': '#0ea5e9', 'Đạt': '#f59e0b', 'Chưa đạt': '#ef4444' };
export const SEM: Record<string, string> = { year: 'Cả năm', '1': 'Học kỳ 1', '2': 'Học kỳ 2' };
export const fmt = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? '—' : n.toFixed(d));
export const pct = (n: number, t: number) => (t ? Math.round((n * 1000) / t) / 10 : 0);
export const scoreTone = (v: number | null) => (v === null ? '' : v >= 8 ? 'g' : v >= 6.5 ? 'b' : v >= 5 ? 'a' : 'r');
export const rankPill = (r: string | null) => (r === 'Giỏi' ? 'g' : r === 'Khá' ? 'b' : r === 'Trung bình' ? 'a' : r ? 'r' : '');
export const conPill = (c: string | null) => (c === 'Tốt' ? 'g' : c === 'Khá' ? 'b' : c === 'Đạt' ? 'a' : c ? 'r' : '');
export const fmtDT = (s?: string | null) => (s ? `${s.slice(11, 16)} ${s.slice(0, 10).split('-').reverse().join('/')}` : '');

export function downloadCsv(name: string, head: string[], rows: (string | number | null | undefined)[][]) {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '\ufeff' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name; a.click(); URL.revokeObjectURL(a.href);
}