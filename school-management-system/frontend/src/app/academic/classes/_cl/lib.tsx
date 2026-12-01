'use client';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

/* ---------------- API: /api/gv/cls/... ---------------- */
const ROOT = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '').replace(/\/v1$/, '');
export class ClError extends Error { status: number; constructor(m: string, s = 0) { super(m); this.status = s; } }
function getToken(): string {
    if (typeof window === 'undefined') return '';
    for (const k of ['token', 'gv_token', 'staff_token', 'academic_token', 'bgh_token', 'access_token']) { try { const v = localStorage.getItem(k) || sessionStorage.getItem(k); if (v) return v; } catch { /* ignore */ } }
    return '';
}
const msgFor = (s: number, j: any) => j?.message || (s === 404 ? 'Chưa có API Quản lý lớp – kiểm tra dòng require trong api.php rồi chạy `php artisan optimize:clear`.' : s === 401 ? 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.' : s === 403 ? 'Bạn không có quyền thực hiện thao tác này.' : s === 409 ? 'Dữ liệu vừa được người khác thay đổi, hãy tải lại.' : s >= 500 ? 'Máy chủ gặp lỗi, vui lòng thử lại.' : 'Có lỗi xảy ra.');
export async function cl<T = any>(path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
    let res: Response;
    try { res = await fetch(`${ROOT}/gv/cls/${path}`, { method: o.method || 'GET', headers: { Accept: 'application/json', Authorization: `Bearer ${getToken()}`, ...(o.body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: o.body !== undefined ? JSON.stringify(o.body) : undefined }); }
    catch { throw new ClError('Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.', 0); }
    let j: any = null; try { j = await res.json(); } catch { /* không phải JSON */ }
    if (!res.ok) throw new ClError(msgFor(res.status, j), res.status);
    return (j ?? {}) as T;
}
export const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
    const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== 0 && v !== false) p.set(k, String(v)); });
    const s = p.toString(); return s ? `?${s}` : '';
};

/* ---------------- kiểu dữ liệu ---------------- */
export type Teacher = { id: number; code: string; name: string; position: string | null; phone: string | null; class_name: string | null };
export type Meta = {
    year_id: number; current_year_id: number; editable: boolean; years: { id: number; label: string; is_current: number }[]; classes: { id: number; name: string; grade: number; capacity: number; status: string }[];
    teachers: Teacher[]; subjects: { id: number; code: string; name: string; color: string | null; periods_per_week: number }[]; roles: Record<string, string>; shifts: Record<string, string>; kinds: Record<string, string>;
    settings: { default_capacity: number; min_size: number; att_warn: number; avg_warn: number }; me: { name: string; role: string };
};
export type ClassRow = {
    id: number; name: string; grade: number; room: string | null; capacity: number; status: string; school_year_id: number; teacher_id: number | null; teacher_name: string | null; teacher_code: string | null; teacher_phone: string | null;
    shift: string; track: string | null; n: number; male: number; female: number; fill: number; avg: number | null; n_avg: number; gioi: number; kha: number; tb: number; yeu: number; good_rate: number | null;
    att_rate: number | null; absent: number; officers: number; groups: number; disc: number; flags: string[];
    conduct_tot?: number; conduct_kha?: number; conduct_tb?: number; conduct_yeu?: number;
};
export type Alert = { key: string; level: 'danger' | 'warn' | 'info'; title: string; text: string; tab: string; filter?: Record<string, string> };
export type Hist = { id: number; kind: string; summary: string; reason?: string | null; actor: string | null; created_at: string | null; class_name?: string | null; student_name?: string | null };
export type Overview = {
    year_id: number; kpi: { classes: number; students: number; male: number; female: number; teachers: number; with_teacher: number; no_teacher: number; free_teachers: number; empty: number; over: number; pool: number; avg: number | null; good_rate: number | null; att_rate: number | null; avg_size: number };
    by_grade: { grade: number; classes: number; students: number; capacity: number; avg: number | null; att_rate: number | null; gioi: number; kha: number; tb: number; yeu: number }[];
    top: ClassRow[]; bottom: ClassRow[]; alerts: Alert[]; watch: { id: number; code: string; name: string; class_name: string; class_id: number; avg: number | null; absent: number }[]; history: Hist[]; sizes: { id: number; name: string; grade: number; n: number; capacity: number }[];
};
export type Stu = { id: number; code: string; name: string; gender: string; birth_date: string | null; status: string; avg: number | null; absent: number; att_total: number; att_rate: number | null; hl: string | null; officer: string | null; group_no: number | null };
export type Group = { id: number; number: number; name: string; color: string; leader_student_id: number | null; members: number[] };
export type SubjRow = { id: number; subject_id: number; subject: string; color: string | null; periods: number; teacher_id: number | null; teacher: string | null; slots: number };
export type Note = { id: number; student_id: number | null; student_name: string | null; kind: string; title: string; content: string | null; pinned: boolean; created_by: string | null; created_at: string | null };
export type Detail = {
    class: ClassRow; info: { motto: string | null; shift: string; track: string | null; class_phone: string | null; class_email: string | null; group_url: string | null; description: string | null } | null;
    teacher: { id: number; code: string; name: string; gender: string; phone: string | null; email: string | null; position: string | null; degree: string | null } | null;
    students: Stu[]; officers: { role: string; student_id: number; name: string }[]; groups: Group[]; subjects: SubjRow[]; notes: Note[]; history: Hist[];
    conduct: { tot: number; kha: number; tb: number; yeu: number }; att_trend: { d: string; absent: number; total: number }[]; editable: boolean;
};
export type TRow = { id: number; code: string; name: string; phone: string | null; email: string | null; position: string | null; degree: string | null; class_id: number | null; class_name: string | null; grade: number | null; n: number | null; teach_classes: number; main_subject: string | null };
export type Page<T> = { data: T[]; meta: { total: number; page: number; per: number; pages: number } };

/* ---------------- hằng số & định dạng ---------------- */
export const HL: Record<string, { t: string; c: string }> = { gioi: { t: 'Giỏi', c: 'ok' }, kha: { t: 'Khá', c: 'info' }, tb: { t: 'Trung bình', c: 'warn' }, yeu: { t: 'Yếu', c: 'bad' } };
export const FLAG: Record<string, { t: string; c: string }> = { no_teacher: { t: 'Chưa có GVCN', c: 'bad' }, empty: { t: 'Lớp trống', c: 'warn' }, over: { t: 'Vượt sĩ số', c: 'bad' }, under: { t: 'Thiếu sĩ số', c: 'warn' },
    low_avg: { t: 'ĐTB thấp', c: 'warn' }, low_att: { t: 'Chuyên cần thấp', c: 'warn' }, no_officers: { t: 'Chưa có BCS', c: 'info' }, no_groups: { t: 'Chưa chia tổ', c: 'info' } };
export const KIND_L: Record<string, { t: string; c: string; i: string }> = { create: { t: 'Tạo lớp', c: 'ok', i: 'plus' }, update: { t: 'Sửa lớp', c: 'info', i: 'edit' }, delete: { t: 'Xóa lớp', c: 'bad', i: 'trash' }, homeroom: { t: 'Chủ nhiệm', c: 'info', i: 'user' },
    transfer: { t: 'Chuyển lớp', c: 'warn', i: 'swap' }, officers: { t: 'Ban cán sự', c: 'info', i: 'star' }, groups: { t: 'Chia tổ', c: 'info', i: 'users' }, subjects: { t: 'Môn – GV', c: 'info', i: 'book' }, note: { t: 'Ghi chú', c: 'mute', i: 'file' } };
export const NOTE_C: Record<string, string> = { general: 'mute', praise: 'ok', warning: 'warn', meeting: 'info', parent: 'info' };

export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString('vi-VN');
export const f1 = (n: number | null | undefined, d = 2) => (n === null || n === undefined ? '—' : n.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const fmtD = (s: string | null | undefined) => { if (!s) return '—'; const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s); return isNaN(+d) ? '—' : d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }); };
export const fmtDT = (s: string | null | undefined) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? '—' : d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); };
export const ago = (s: string | null | undefined) => { if (!s) return ''; const m = Math.floor((Date.now() - +new Date(s)) / 60000); if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`; const h = Math.floor(m / 60); if (h < 24) return `${h} giờ trước`; const d = Math.floor(h / 24); return d < 30 ? `${d} ngày trước` : fmtD(s); };
export const pct = (a: number, b: number) => (b > 0 ? Math.round(Math.min(1, a / b) * 100) : 0);
export const lastName = (n: string) => n.trim().split(/\s+/).slice(-1)[0] || n;
export const initials = (n: string) => lastName(n).charAt(0).toUpperCase();
export const avgTone = (a: number | null) => (a === null ? 'mute' : a >= 8 ? 'ok' : a >= 6.5 ? 'info' : a >= 5 ? 'warn' : 'bad');
export function downloadCsv(name: string, head: string[], rows: (string | number | null)[][]) {
    const esc = (v: string | number | null) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------------- hook tải dữ liệu ---------------- */
export function useLoad<T>(fn: () => Promise<T>, deps: React.DependencyList) {
    const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(true);
    const seq = useRef(0); const fnRef = useRef(fn); fnRef.current = fn;
    const run = useCallback(async (silent = false) => {
        const my = ++seq.current; if (!silent) setBusy(true);
        try { const d = await fnRef.current(); if (my === seq.current) { setData(d); setErr(null); } } catch (e: any) { if (my === seq.current) setErr(e?.message || 'Có lỗi xảy ra'); } finally { if (my === seq.current) setBusy(false); }
    }, []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { void run(); }, deps);
    return { data, err, busy, reload: run, setData };
}
export function useDebounced<T>(v: T, ms = 350): T { const [d, setD] = useState(v); useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; }

/* ---------------- ngữ cảnh ---------------- */
export type ClCtx = { meta: Meta; toast: (m: string, kind?: 'ok' | 'err') => void; openClass: (id: number, tab?: string) => void; openForm: (editId?: number | null) => void; openMove: (ids?: number[], from?: number | null) => void;
    go: (tab: string, extra?: Record<string, string>) => void; tick: number; bump: () => void; yearId: number; editable: boolean };
export const ClContext = createContext<ClCtx | null>(null);
export const useCl = () => { const c = useContext(ClContext); if (!c) throw new Error('ClContext'); return c; };

/* ---------------- biểu tượng ---------------- */
const P: Record<string, React.ReactNode> = {
    home: <><path d="M3 11 12 3l9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>, swap: <><path d="M7 4 3 8l4 4M3 8h14" /><path d="M17 20l4-4-4-4M21 16H7" /></>, pin: <><path d="M12 17v5" /><path d="M8 3h8l-1 6 3 4H6l3-4z" /></>,
    filter: <path d="M3 5h18l-7 8v6l-4 2v-8z" />, grid: <><rect x="3" y="3" width="7" height="7" rx="1.500" /><rect x="14" y="3" width="7" height="7" rx="1.500" /><rect x="3" y="14" width="7" height="7" rx="1.500" /><rect x="14" y="14" width="7" height="7" rx="1.500" /></>,
    trophy: <><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3" /></>, phone: <path d="M22 17v3a2 2 0 0 1-2.200 2A19 19 0 0 1 3 5.200 2 2 0 0 1 5 3h3l2 5-2.500 1.500a14 14 0 0 0 6 6L15 13l5 2z" />,
    mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7.500 8 6 8-6" /></>, link: <><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" /><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" /></>, target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
    inbox: <><path d="M3 13l3-8h12l3 8" /><path d="M3 13v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6h-5a4 4 0 0 1-8 0H3z" /></>, send: <><path d="M21 3 10 14" /><path d="M21 3l-7 18-4-7-7-4 18-7z" /></>,
    file: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 13h8M8 17h5" /></>, clip: <path d="m21 11-8.500 8.500a5 5 0 0 1-7-7L14 4a3.500 3.500 0 0 1 5 5l-8.500 8.500a2 2 0 0 1-3-3L15 7" />,
    stamp: <><path d="M5 21h14M7 17h10l-1-5a4 4 0 1 0-8 0z" /><path d="M12 8V5" /></>, users: <><circle cx="9" cy="8" r="3.500" /><path d="M2.500 20c.5-3.500 3-5.500 6.500-5.500s6 2 6.500 5.500" /><path d="M16 4.500a3.500 3.500 0 0 1 0 7M18 15c2 .7 3.200 2.300 3.500 5" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.7-4 3.700-6 8-6s7.300 2 8 6" /></>, check: <><circle cx="12" cy="12" r="9" /><path d="m8 12.500 2.700 2.700L16 9.500" /></>, clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    warn: <><path d="M12 3 2 21h20L12 3z" /><path d="M12 10v5M12 18h.01" /></>, bell: <><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7.500 2 7.500H4S6 15 6 9z" /><path d="M10 20a2 2 0 0 0 4 0" /></>, plus: <path d="M12 5v14M5 12h14" />,
    x: <path d="m6 6 12 12M18 6 6 18" />, search: <><circle cx="11" cy="11" r="7" /><path d="m21 21-4.300-4.300" /></>, refresh: <><path d="M20 11a8 8 0 0 0-14.500-4M4 5v4h4" /><path d="M4 13a8 8 0 0 0 14.500 4M20 19v-4h-4" /></>,
    csv: <><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6M8 14h8M8 17.500h5" /></>, cal: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></>,
    arrow: <path d="M5 12h14m-6-6 6 6-6 6" />, trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>, star: <path d="m12 3 2.800 5.700 6.200.9-4.500 4.400 1.100 6.200L12 17.200 6.400 20.200l1.100-6.200L3 9.600l6.200-.9z" />,
    edit: <><path d="M4 20h4L19 9a2.800 2.800 0 0 0-4-4L4 16z" /><path d="m14 6 4 4" /></>, chart: <><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 5-6" /></>, list: <><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="4" cy="6" r="1" /><circle cx="4" cy="12" r="1" /><circle cx="4" cy="18" r="1" /></>,
    gear: <><circle cx="12" cy="12" r="3" /><path d="M19 12a7 7 0 0 0-.1-1.200l2-1.500-2-3.400-2.300 1a7 7 0 0 0-2-1.200L14 3h-4l-.6 2.700a7 7 0 0 0-2 1.200l-2.300-1-2 3.400 2 1.500A7 7 0 0 0 5 12c0 .4 0 .8.1 1.200l-2 1.500 2 3.400 2.300-1a7 7 0 0 0 2 1.200L10 21h4l.6-2.700a7 7 0 0 0 2-1.200l2.300 1 2-3.400-2-1.500c.1-.4.100-.8.100-1.200z" /></>,
    book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path d="M4 19V5M9 7h6" /></>, down: <path d="m6 9 6 6 6-6" />, up: <path d="m6 15 6-6 6 6" />, lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
    undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>, reply: <><path d="M10 9V5l-7 7 7 7v-4c5 0 8 1.500 10 5-1-6-4-10-10-11z" /></>, tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.500" cy="8.500" r="1.200" /></>, download: <><path d="M12 3v12m-5-5 5 5 5-5M5 21h14" /></>,
};
export function Ico({ n, s = 18 }: { n: string; s?: number }) {
    return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n] ?? P.file}</svg>;
}

/* ---------------- thành phần giao diện ---------------- */
export function Card({ title, icon, right, children, className = '', pad = true }: { title?: React.ReactNode; icon?: string; right?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
    return (
        <section className={`cl-card ${className}`}>
            {(title || right) && <header className="cl-card-h"><h3>{icon && <span className="cl-h-ic"><Ico n={icon} s={15} /></span>}{title}</h3>{right && <div className="cl-card-r">{right}</div>}</header>}
            <div className={pad ? 'cl-card-b' : ''}>{children}</div>
        </section>
    );
}
export function Pill({ c = 'mute', children }: { c?: string; children: React.ReactNode }) { return <span className={`cl-pill ${c}`}>{children}</span>; }
export function Btn({ children, onClick, kind = 'ghost', icon, disabled, title, href, type = 'button' }: { children?: React.ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'soft' | 'ok' | 'gold'; icon?: string; disabled?: boolean; title?: string; href?: string; type?: 'button' | 'submit' }) {
    const inner = <>{icon && <Ico n={icon} s={15} />}{children}</>;
    if (href) return <a className={`cl-btn ${kind}`} href={href} title={title}>{inner}</a>;
    return <button type={type} className={`cl-btn ${kind}`} onClick={onClick} disabled={disabled} title={title}>{inner}</button>;
}
export function Empty({ icon = 'file', title, hint, action }: { icon?: string; title: string; hint?: string; action?: React.ReactNode }) { return <div className="cl-empty"><span><Ico n={icon} s={26} /></span><b>{title}</b>{hint && <p>{hint}</p>}{action}</div>; }
export function Loading({ rows = 3 }: { rows?: number }) { return <div className="cl-loading">{Array.from({ length: rows }).map((_, i) => <i key={i} style={{ width: `${95 - i * 12}%` }} />)}</div>; }
export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) { return <div className="cl-error"><Ico n="warn" /><div><b>Không tải được dữ liệu</b><p>{msg}</p></div>{retry && <Btn onClick={retry} icon="refresh">Thử lại</Btn>}</div>; }
export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; t: string; n?: number }[] }) {
    return <div className="cl-seg" role="tablist">{options.map((o) => <button type="button" key={o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.t}{o.n !== undefined && <em>{o.n}</em>}</button>)}</div>;
}
export function Drawer({ open, onClose, title, sub, children, foot, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
    useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
    if (!open) return null;
    return (
        <div className="cl-dr-wrap" role="dialog" aria-modal="true">
            <div className="cl-dr-back" onClick={onClose} />
            <aside className={`cl-dr ${wide ? 'wide' : ''}`}>
                <header><div><h2>{title}</h2>{sub && <div className="sub">{sub}</div>}</div><button type="button" className="cl-x" onClick={onClose} aria-label="Đóng"><Ico n="x" /></button></header>
                <div className="cl-dr-b">{children}</div>
                {foot && <footer className="cl-dr-f">{foot}</footer>}
            </aside>
        </div>
    );
}
export function Modal({ open, onClose, title, children, foot, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
    useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
    if (!open) return null;
    return <div className="cl-md-wrap" role="dialog" aria-modal="true"><div className="cl-dr-back" onClick={onClose} /><div className={`cl-md ${wide ? 'wide' : ''}`}><header><h3>{title}</h3><button type="button" className="cl-x" onClick={onClose} aria-label="Đóng"><Ico n="x" /></button></header><div className="cl-md-b">{children}</div>{foot && <footer>{foot}</footer>}</div></div>;
}
export function Field({ label, hint, error, children, req, span }: { label: string; hint?: string; error?: string; children: React.ReactNode; req?: boolean; span?: number }) {
    return <label className={`cl-field ${error ? 'err' : ''}`} style={span ? { gridColumn: `span ${span}` } : undefined}><span>{label}{req && <i> *</i>}</span>{children}{hint && !error && <small>{hint}</small>}{error && <small className="e">{error}</small>}</label>;
}
export function Meter({ value, tone }: { value: number; tone?: string }) {
    const t = tone || (value >= 85 ? 'ok' : value >= 60 ? 'info' : value >= 35 ? 'warn' : 'bad');
    return <span className="cl-meter"><i className={t} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} /></span>;
}
export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) {
    return <div className="cl-pager"><span>{num(total)} bản ghi</span><div><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Trước</button><b>Trang {page}/{pages}</b><button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau ›</button></div></div>;
}
export function Kpi({ label, value, sub, icon, tone, onClick }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: string; tone: string; onClick?: () => void }) {
    const body = <><div className="top"><small>{label}</small><span className="ic"><Ico n={icon} s={17} /></span></div><b>{value}</b><div className="sub">{sub}</div></>;
    return onClick ? <button type="button" className={`cl-kpi ${tone}`} onClick={onClick}>{body}</button> : <div className={`cl-kpi ${tone}`}>{body}</div>;
}
export function useToast() {
    const [t, setT] = useState<{ m: string; kind: 'ok' | 'err'; k: number } | null>(null);
    const toast = useCallback((m: string, kind: 'ok' | 'err' = 'ok') => { const k = Date.now(); setT({ m, kind, k }); setTimeout(() => setT((x) => (x && x.k === k ? null : x)), 4200); }, []);
    const node = t ? <div className={`cl-toast ${t.kind}`} role="status"><Ico n={t.kind === 'ok' ? 'check' : 'warn'} />{t.m}</div> : null;
    return { toast, node };
}

/* ---------------- biểu đồ SVG ---------------- */
export function Ring({ value, size = 128, stroke = 13, label, sub }: { value: number; size?: number; stroke?: number; label?: string; sub?: string }) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
    return (
        <div className="cl-ring" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <defs><linearGradient id="dcg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1e88d9" /><stop offset="1" stopColor="#0ea5a4" /></linearGradient></defs>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e1edf8" strokeWidth={stroke} />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#dcg)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            </svg>
            <div><b>{label ?? `${v}%`}</b>{sub && <small>{sub}</small>}</div>
        </div>
    );
}
export function Legend({ items }: { items: { c: string; t: string; v?: React.ReactNode }[] }) {
    return <ul className="cl-legend">{items.map((i) => <li key={i.t}><i style={{ background: i.c }} />{i.t}{i.v !== undefined && <b>{i.v}</b>}</li>)}</ul>;
}
export function StackBar({ parts }: { parts: { v: number; c: string; t: string }[] }) {
    const sum = parts.reduce((a, b) => a + b.v, 0) || 1;
    return <div className="cl-stack" role="img" aria-label={parts.map((p) => `${p.t}: ${p.v}`).join(', ')}>{parts.map((p) => p.v > 0 && <i key={p.t} title={`${p.t}: ${p.v}`} style={{ width: `${(p.v / sum) * 100}%`, background: p.c }} />)}</div>;
}
export function BarsIO({ data, h = 230, la = 'Đến', lb = 'Đi' }: { data: { m: string; a: number; b: number }[]; h?: number; la?: string; lb?: string }) {
    const [hi, setHi] = useState<number | null>(null);
    const W = 640, padL = 34, padB = 26, padT = 12; const mx = Math.max(4, ...data.flatMap((d) => [d.a, d.b])) * 1.15; const bw = (W - padL) / data.length; const y = (v: number) => padT + (h - padT - padB) * (1 - v / mx);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * mx));
    return (
        <div className="cl-chart">
            <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label="Biểu đồ số văn bản theo tháng">
                <defs><linearGradient id="dcb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b94e6" /><stop offset="1" stopColor="#0b5fa8" /></linearGradient><linearGradient id="dcb2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbbf24" /><stop offset="1" stopColor="#ea580c" /></linearGradient></defs>
                {ticks.map((t, i) => <g key={i}><line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="#e3edf7" /><text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#6b84a0">{t}</text></g>)}
                {data.map((d, i) => { const x = padL + i * bw; const w = Math.min(15, bw * 0.3); return (
                    <g key={d.m} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}>
                        <rect x={x} y={padT} width={bw} height={h - padT - padB} fill={hi === i ? '#eaf3fc' : 'transparent'} rx="6" />
                        <rect x={x + bw / 2 - w - 1} y={y(d.a)} width={w} height={Math.max(0, h - padB - y(d.a))} rx="3.500" fill="url(#dcb)" />
                        <rect x={x + bw / 2 + 1} y={y(d.b)} width={w} height={Math.max(0, h - padB - y(d.b))} rx="3.500" fill="url(#dcb2)" />
                        <text x={x + bw / 2} y={h - 8} textAnchor="middle" fontSize="10.500" fill="#46607c" fontWeight={hi === i ? 700 : 500}>{d.m}</text>
                    </g>); })}
            </svg>
            {hi !== null && <div className="cl-tip"><b>Tháng {data[hi].m.slice(5)}/{data[hi].m.slice(0, 4)}</b><span><i style={{ background: '#1e88d9' }} />{la}: {data[hi].a}</span><span><i style={{ background: '#f59e0b' }} />{lb}: {data[hi].b}</span></div>}
        </div>
    );
}
export function HBars({ rows }: { rows: { t: string; v: number; c?: string; sub?: string; onClick?: () => void }[] }) {
    const mx = Math.max(1, ...rows.map((r) => r.v));
    return <ul className="cl-hbars">{rows.map((r) => <li key={r.t} className={r.onClick ? 'clk' : ''} onClick={r.onClick}><div><span>{r.t}</span><b>{num(r.v)}{r.sub && <em> · {r.sub}</em>}</b></div><span className="trk"><i style={{ width: `${Math.max(2, (r.v / mx) * 100)}%`, background: r.c || 'linear-gradient(90deg,#1e88d9,#0ea5a4)' }} /></span></li>)}</ul>;
}
export function Donut({ parts, size = 150, center }: { parts: { t: string; v: number; c: string }[]; size?: number; center?: string }) {
    const sum = parts.reduce((a, b) => a + b.v, 0); const r = size / 2 - 14; const C = 2 * Math.PI * r; let off = 0;
    return (
        <div className="cl-donut">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8f1fa" strokeWidth="20" />
                {sum > 0 && parts.map((p) => { const len = (p.v / sum) * C; const el = <circle key={p.t} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.c} strokeWidth="20" strokeDasharray={`${Math.max(0, len - 1.500)} ${C}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} />; off += len; return el; })}
                <text x="50%" y="48%" textAnchor="middle" fontSize="19" fontWeight="800" fill="#0b2a4a">{sum}</text><text x="50%" y="62%" textAnchor="middle" fontSize="10" fill="#6b84a0">{center || 'văn bản'}</text>
            </svg>
            <Legend items={parts.map((p) => ({ c: p.c, t: p.t, v: p.v }))} />
        </div>
    );
}
export const isMale = (g: string | null | undefined) => ['m', 'male', 'nam', '1'].includes(String(g ?? '').trim().toLowerCase());