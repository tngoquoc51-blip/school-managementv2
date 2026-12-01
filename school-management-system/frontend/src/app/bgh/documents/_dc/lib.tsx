'use client';
// Thư viện dùng chung của module Công văn (/bgh/documents): gọi API, kiểu dữ liệu, định dạng, biểu tượng, thành phần giao diện, biểu đồ.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getToken } from '../../../teacher/attendance/_ta';

/* ---------------- API: /api/gv/dc/... ---------------- */
const ROOT = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '').replace(/\/v1$/, '');
export class DcError extends Error { status: number; constructor(m: string, s = 0) { super(m); this.status = s; } }
const msgFor = (s: number, j: any) => j?.message || (s === 404 ? 'Chưa có API Công văn – chạy `php artisan route:clear` rồi khởi động lại backend.' : s === 401 ? 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.' : s === 403 ? 'Tài khoản này không có quyền dùng chức năng Công văn.' : s === 429 ? 'Bạn thao tác quá nhanh, hãy đợi vài giây rồi thử lại.' : 'Có lỗi xảy ra, vui lòng thử lại.');
const hdr = (json = true): Record<string, string> => ({ Accept: 'application/json', Authorization: `Bearer ${getToken()}`, ...(json ? { 'Content-Type': 'application/json' } : {}) });
export async function dc<T = any>(path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
    let res: Response;
    try { res = await fetch(`${ROOT}/gv/dc/${path}`, { method: o.method || 'GET', headers: hdr(), body: o.body !== undefined ? JSON.stringify(o.body) : undefined }); }
    catch { throw new DcError('Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.', 0); }
    let j: any = null; try { j = await res.json(); } catch { /* không phải JSON */ }
    if (!res.ok) throw new DcError(msgFor(res.status, j), res.status);
    return (j ?? {}) as T;
}
export async function dcUpload(id: number, file: File): Promise<void> {
    const fd = new FormData(); fd.append('file', file); let res: Response;
    try { res = await fetch(`${ROOT}/gv/dc/${id}/files`, { method: 'POST', headers: hdr(false), body: fd }); } catch { throw new DcError('Không kết nối được máy chủ.', 0); }
    if (!res.ok) { let j: any = null; try { j = await res.json(); } catch { /* */ } throw new DcError(msgFor(res.status, j), res.status); }
}
export async function dcDownload(fid: number, name: string): Promise<void> {
    const res = await fetch(`${ROOT}/gv/dc/files/${fid}`, { headers: hdr(false) });
    if (!res.ok) { let j: any = null; try { j = await res.json(); } catch { /* */ } throw new DcError(msgFor(res.status, j), res.status); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
export const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
    const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== 0 && v !== false) p.set(k, String(v)); });
    const s = p.toString(); return s ? `?${s}` : '';
};

/* ---------------- kiểu dữ liệu ---------------- */
export type Cat = { id: number; code: string; name: string; symbol: string; color: string; is_active: boolean };
export type Agency = { id: number; code: string; name: string; short_name: string | null; kind: string; address: string | null; phone: string | null; email: string | null; is_active: boolean };
export type Tpl = { id: number; code: string; name: string; direction: string; category_code: string | null; title_tpl: string; body_tpl: string | null; is_active: boolean };
export type Meta = {
    dirs: Record<string, string>; status: Record<string, string>; categories: Cat[]; agencies: Agency[]; teachers: { id: number; code: string; name: string; position: string }[]; departments: { id: number; code: string; name: string }[];
    homeroom: { class_id: number; class: string; teacher_id: number; teacher: string }[]; years: number[]; year: number; settings: Record<string, string>; templates: Tpl[];
    me: { name: string; role: string; title: string; can_sign: boolean; teacher_id: number }; today: string;
};
export type Doc = {
    id: number; direction: 'in' | 'out' | 'internal'; year: number; number: number | null; symbol: string | null; category_id: number | null; cat_name: string | null; cat_color: string | null; title: string; agency_id: number | null; agency_name: string | null;
    doc_date: string; received_date: string | null; issued_date: string | null; deadline: string | null; urgency: 'normal' | 'urgent' | 'flash'; security: 'normal' | 'confidential'; status: string; status_label: string;
    drafter_name: string | null; signer_name: string | null; signer_title: string | null; dept_name: string | null; need_reply: boolean; starred: boolean; tags: string | null; overdue: boolean; days_left: number | null;
    n_as: number; n_as_done: number; n_rc: number; n_rc_read: number; n_rc_ack: number; n_files: number; created_at: string | null; updated_at: string | null;
    as_id?: number; as_status?: string; as_role?: string; as_due?: string | null; as_instruction?: string | null;
};
export type DocFull = Doc & { content: string | null; dept_id: number | null; reply_to_id: number | null; pages: number | null; note: string | null; audience: { all?: boolean; homeroom?: boolean; teachers?: number[] } | null; completed_at: string | null; issued_at: string | null; created_by: string | null; book: string | null };
export type Assign = { id: number; kind: string; teacher_id: number | null; dept_id: number | null; name: string; role: 'main' | 'support' | 'info'; instruction: string | null; due_date: string | null; status: string; result_note: string | null; assigned_by: string | null; assigned_at: string | null; accepted_at: string | null; done_at: string | null; late: boolean };
export type Recip = { id: number; teacher_id: number; name: string; code: string; label: string; delivered_at: string | null; read_at: string | null; ack_at: string | null; ack_by: string | null };
export type DocFile = { id: number; name: string; size: number; mime: string | null; uploaded_by: string | null; uploaded_at: string | null };
export type Ev = { id: number; action: string; from: string | null; to: string | null; actor: string | null; note: string | null; at: string | null };
export type Detail = { doc: DocFull; assignments: Assign[]; recipients: Recip[]; files: DocFile[]; events: Ev[]; related: { id: number; direction: string; symbol: string | null; title: string; status: string; status_label: string }[] };
export type Page<T> = { data: T[]; meta: { total: number; page: number; per: number; pages: number } };
export type Alert = { key: string; level: 'danger' | 'warn' | 'info'; title: string; text: string; tab: string; filter: Record<string, string> };
export type Overview = {
    year: number; today: string; kpi: Record<string, number>; series: { m: string; in: number; out: number }[]; categories: { name: string; color: string; n: number }[]; agencies: { name: string; n: number }[];
    overdue: Doc[]; approve: Doc[]; unassigned: Doc[]; recent: Doc[]; workload: { teacher_id: number; name: string; open: number; done: number }[];
    reads: { id: number; symbol: string | null; title: string; n: number; read: number; ack: number; issued_at: string | null }[]; mine: { assignments: number; approve: number }; alerts: Alert[];
};

/* ---------------- hằng số & định dạng ---------------- */
export const URG: Record<string, { t: string; c: string }> = { normal: { t: 'Thường', c: 'mute' }, urgent: { t: 'Khẩn', c: 'warn' }, flash: { t: 'Hỏa tốc', c: 'bad' } };
export const STAT_C: Record<string, string> = { draft: 'mute', pending: 'warn', approved: 'info', rejected: 'bad', issued: 'ok', recalled: 'bad', received: 'info', assigned: 'info', processing: 'warn', done: 'ok', archived: 'mute', cancelled: 'mute' };
export const ROLE_L: Record<string, string> = { main: 'Xử lý chính', support: 'Phối hợp', info: 'Để biết' };
export const AS_L: Record<string, { t: string; c: string }> = { pending: { t: 'Chờ nhận', c: 'warn' }, accepted: { t: 'Đang xử lý', c: 'info' }, done: { t: 'Hoàn thành', c: 'ok' }, returned: { t: 'Trả lại', c: 'bad' } };
export const EV_L: Record<string, string> = { create: 'Tạo / vào sổ', edit: 'Chỉnh sửa', submit: 'Trình ký', approve: 'Ký duyệt', reject: 'Trả lại', reopen: 'Mở lại', issue: 'Phát hành', recall: 'Thu hồi', cancel: 'Hủy', archive: 'Lưu trữ', complete: 'Hoàn thành',
    assign: 'Phân công', unassign: 'Gỡ phân công', as_accept: 'Tiếp nhận xử lý', as_done: 'Hoàn thành xử lý', as_return: 'Trả lại', as_reopen: 'Mở lại phân công', auto_done: 'Tự hoàn thành', distribute: 'Gửi người nhận', audience: 'Đổi đối tượng nhận', ack: 'Xác nhận đã nhận', remind: 'Nhắc nhở', file: 'Tệp đính kèm' };
const TZ = 'Asia/Ho_Chi_Minh';
export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString('vi-VN');
export const fmtD = (s: string | null | undefined) => { if (!s) return '—'; const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s); return isNaN(+d) ? '—' : d.toLocaleDateString('vi-VN', s.length <= 10 ? {} : { timeZone: TZ }); };
export const fmtDT = (s: string | null | undefined) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? '—' : d.toLocaleString('vi-VN', { timeZone: TZ, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); };
export const ago = (s: string | null | undefined) => { if (!s) return ''; const m = Math.floor((Date.now() - +new Date(s)) / 60000); if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`; if (m < 1440) return `${Math.floor(m / 60)} giờ trước`; if (m < 43200) return `${Math.floor(m / 1440)} ngày trước`; return fmtD(s); };
export const mLabel = (m: string) => `T${parseInt(m.slice(5), 10)}`;
export const pct = (a: number, b: number) => (b > 0 ? Math.round(Math.min(1, a / b) * 100) : 0);
export const bytes = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
export const todayISO = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const regNo = (d: Doc) => (d.number !== null ? `${d.direction === 'in' ? 'Đến' : 'Đi'} số ${d.number}` : '—');
export function downloadCsv(name: string, head: string[], rows: (string | number | null)[][]) {
    const esc = (v: string | number | null) => { const s = String(v ?? ''); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
export function deadlineText(d: Doc): { t: string; c: string } | null {
    if (!d.deadline) return null; if (d.days_left === null) return { t: fmtD(d.deadline), c: 'mute' };
    if (d.days_left < 0) return { t: `Quá hạn ${-d.days_left} ngày`, c: 'bad' }; if (d.days_left === 0) return { t: 'Hạn hôm nay', c: 'warn' }; if (d.days_left <= 2) return { t: `Còn ${d.days_left} ngày`, c: 'warn' }; return { t: `Còn ${d.days_left} ngày`, c: 'info' };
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
export type DCtx = { meta: Meta; toast: (m: string, kind?: 'ok' | 'err') => void; openDoc: (id: number) => void; openForm: (dir: 'in' | 'out' | 'internal', edit?: number | null, pre?: Partial<FormState>) => void; go: (tab: string, extra?: Record<string, string>) => void; tick: number; bump: () => void; year: number };
export type FormState = { direction: 'in' | 'out' | 'internal'; title: string; symbol: string; category_id: string; agency_id: string; agency_name: string; doc_date: string; received_date: string; deadline: string; urgency: string; security: string; content: string; need_reply: boolean; pages: string; tags: string; note: string; reply_to_id: string; dept_id: string; aud_all: boolean; aud_home: boolean; aud_teachers: number[] };
export const DcContext = createContext<DCtx | null>(null);
export const useDc = () => { const c = useContext(DcContext); if (!c) throw new Error('DcContext'); return c; };

/* ---------------- biểu tượng ---------------- */
const P: Record<string, React.ReactNode> = {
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
        <section className={`dc-card ${className}`}>
            {(title || right) && <header className="dc-card-h"><h3>{icon && <span className="dc-h-ic"><Ico n={icon} s={15} /></span>}{title}</h3>{right && <div className="dc-card-r">{right}</div>}</header>}
            <div className={pad ? 'dc-card-b' : ''}>{children}</div>
        </section>
    );
}
export function Pill({ c = 'mute', children }: { c?: string; children: React.ReactNode }) { return <span className={`dc-pill ${c}`}>{children}</span>; }
export const StatusPill = ({ s, label }: { s: string; label?: string }) => <Pill c={STAT_C[s] || 'mute'}>{label || s}</Pill>;
export const UrgPill = ({ u }: { u: string }) => (u === 'normal' ? null : <Pill c={URG[u].c}>{URG[u].t}</Pill>);
export function Btn({ children, onClick, kind = 'ghost', icon, disabled, title, href, type = 'button' }: { children?: React.ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'soft' | 'ok' | 'gold'; icon?: string; disabled?: boolean; title?: string; href?: string; type?: 'button' | 'submit' }) {
    const inner = <>{icon && <Ico n={icon} s={15} />}{children}</>;
    if (href) return <a className={`dc-btn ${kind}`} href={href} title={title}>{inner}</a>;
    return <button type={type} className={`dc-btn ${kind}`} onClick={onClick} disabled={disabled} title={title}>{inner}</button>;
}
export function Empty({ icon = 'file', title, hint, action }: { icon?: string; title: string; hint?: string; action?: React.ReactNode }) { return <div className="dc-empty"><span><Ico n={icon} s={26} /></span><b>{title}</b>{hint && <p>{hint}</p>}{action}</div>; }
export function Loading({ rows = 3 }: { rows?: number }) { return <div className="dc-loading">{Array.from({ length: rows }).map((_, i) => <i key={i} style={{ width: `${95 - i * 12}%` }} />)}</div>; }
export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) { return <div className="dc-error"><Ico n="warn" /><div><b>Không tải được dữ liệu</b><p>{msg}</p></div>{retry && <Btn onClick={retry} icon="refresh">Thử lại</Btn>}</div>; }
export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; t: string; n?: number }[] }) {
    return <div className="dc-seg" role="tablist">{options.map((o) => <button type="button" key={o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.t}{o.n !== undefined && <em>{o.n}</em>}</button>)}</div>;
}
export function Drawer({ open, onClose, title, sub, children, foot, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
    useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
    if (!open) return null;
    return (
        <div className="dc-dr-wrap" role="dialog" aria-modal="true">
            <div className="dc-dr-back" onClick={onClose} />
            <aside className={`dc-dr ${wide ? 'wide' : ''}`}>
                <header><div><h2>{title}</h2>{sub && <div className="sub">{sub}</div>}</div><button type="button" className="dc-x" onClick={onClose} aria-label="Đóng"><Ico n="x" /></button></header>
                <div className="dc-dr-b">{children}</div>
                {foot && <footer className="dc-dr-f">{foot}</footer>}
            </aside>
        </div>
    );
}
export function Modal({ open, onClose, title, children, foot, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
    useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
    if (!open) return null;
    return <div className="dc-md-wrap" role="dialog" aria-modal="true"><div className="dc-dr-back" onClick={onClose} /><div className={`dc-md ${wide ? 'wide' : ''}`}><header><h3>{title}</h3><button type="button" className="dc-x" onClick={onClose} aria-label="Đóng"><Ico n="x" /></button></header><div className="dc-md-b">{children}</div>{foot && <footer>{foot}</footer>}</div></div>;
}
export function Field({ label, hint, error, children, req, span }: { label: string; hint?: string; error?: string; children: React.ReactNode; req?: boolean; span?: number }) {
    return <label className={`dc-field ${error ? 'err' : ''}`} style={span ? { gridColumn: `span ${span}` } : undefined}><span>{label}{req && <i> *</i>}</span>{children}{hint && !error && <small>{hint}</small>}{error && <small className="e">{error}</small>}</label>;
}
export function Meter({ value, tone }: { value: number; tone?: string }) {
    const t = tone || (value >= 85 ? 'ok' : value >= 60 ? 'info' : value >= 35 ? 'warn' : 'bad');
    return <span className="dc-meter"><i className={t} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} /></span>;
}
export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) {
    return <div className="dc-pager"><span>{num(total)} văn bản</span><div><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Trước</button><b>Trang {page}/{pages}</b><button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau ›</button></div></div>;
}
export function Kpi({ label, value, sub, icon, tone, onClick }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: string; tone: string; onClick?: () => void }) {
    const body = <><div className="top"><small>{label}</small><span className="ic"><Ico n={icon} s={17} /></span></div><b>{value}</b><div className="sub">{sub}</div></>;
    return onClick ? <button type="button" className={`dc-kpi ${tone}`} onClick={onClick}>{body}</button> : <div className={`dc-kpi ${tone}`}>{body}</div>;
}
export function useToast() {
    const [t, setT] = useState<{ m: string; kind: 'ok' | 'err'; k: number } | null>(null);
    const toast = useCallback((m: string, kind: 'ok' | 'err' = 'ok') => { const k = Date.now(); setT({ m, kind, k }); setTimeout(() => setT((x) => (x && x.k === k ? null : x)), 4200); }, []);
    const node = t ? <div className={`dc-toast ${t.kind}`} role="status"><Ico n={t.kind === 'ok' ? 'check' : 'warn'} />{t.m}</div> : null;
    return { toast, node };
}

/* ---------------- biểu đồ SVG ---------------- */
export function Ring({ value, size = 128, stroke = 13, label, sub }: { value: number; size?: number; stroke?: number; label?: string; sub?: string }) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
    return (
        <div className="dc-ring" style={{ width: size, height: size }}>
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
    return <ul className="dc-legend">{items.map((i) => <li key={i.t}><i style={{ background: i.c }} />{i.t}{i.v !== undefined && <b>{i.v}</b>}</li>)}</ul>;
}
export function StackBar({ parts }: { parts: { v: number; c: string; t: string }[] }) {
    const sum = parts.reduce((a, b) => a + b.v, 0) || 1;
    return <div className="dc-stack" role="img" aria-label={parts.map((p) => `${p.t}: ${p.v}`).join(', ')}>{parts.map((p) => p.v > 0 && <i key={p.t} title={`${p.t}: ${p.v}`} style={{ width: `${(p.v / sum) * 100}%`, background: p.c }} />)}</div>;
}
export function BarsIO({ data, h = 230, la = 'Đến', lb = 'Đi' }: { data: { m: string; a: number; b: number }[]; h?: number; la?: string; lb?: string }) {
    const [hi, setHi] = useState<number | null>(null);
    const W = 640, padL = 34, padB = 26, padT = 12; const mx = Math.max(4, ...data.flatMap((d) => [d.a, d.b])) * 1.15; const bw = (W - padL) / data.length; const y = (v: number) => padT + (h - padT - padB) * (1 - v / mx);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * mx));
    return (
        <div className="dc-chart">
            <svg viewBox={`0 0 ${W} ${h}`} role="img" aria-label="Biểu đồ số văn bản theo tháng">
                <defs><linearGradient id="dcb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b94e6" /><stop offset="1" stopColor="#0b5fa8" /></linearGradient><linearGradient id="dcb2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbbf24" /><stop offset="1" stopColor="#ea580c" /></linearGradient></defs>
                {ticks.map((t, i) => <g key={i}><line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="#e3edf7" /><text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#6b84a0">{t}</text></g>)}
                {data.map((d, i) => { const x = padL + i * bw; const w = Math.min(15, bw * 0.3); return (
                    <g key={d.m} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}>
                        <rect x={x} y={padT} width={bw} height={h - padT - padB} fill={hi === i ? '#eaf3fc' : 'transparent'} rx="6" />
                        <rect x={x + bw / 2 - w - 1} y={y(d.a)} width={w} height={Math.max(0, h - padB - y(d.a))} rx="3.500" fill="url(#dcb)" />
                        <rect x={x + bw / 2 + 1} y={y(d.b)} width={w} height={Math.max(0, h - padB - y(d.b))} rx="3.500" fill="url(#dcb2)" />
                        <text x={x + bw / 2} y={h - 8} textAnchor="middle" fontSize="10.500" fill="#46607c" fontWeight={hi === i ? 700 : 500}>{mLabel(d.m)}</text>
                    </g>); })}
            </svg>
            {hi !== null && <div className="dc-tip"><b>Tháng {data[hi].m.slice(5)}/{data[hi].m.slice(0, 4)}</b><span><i style={{ background: '#1e88d9' }} />{la}: {data[hi].a}</span><span><i style={{ background: '#f59e0b' }} />{lb}: {data[hi].b}</span></div>}
        </div>
    );
}
export function HBars({ rows }: { rows: { t: string; v: number; c?: string; sub?: string; onClick?: () => void }[] }) {
    const mx = Math.max(1, ...rows.map((r) => r.v));
    return <ul className="dc-hbars">{rows.map((r) => <li key={r.t} className={r.onClick ? 'clk' : ''} onClick={r.onClick}><div><span>{r.t}</span><b>{num(r.v)}{r.sub && <em> · {r.sub}</em>}</b></div><span className="trk"><i style={{ width: `${Math.max(2, (r.v / mx) * 100)}%`, background: r.c || 'linear-gradient(90deg,#1e88d9,#0ea5a4)' }} /></span></li>)}</ul>;
}
export function Donut({ parts, size = 150, center }: { parts: { t: string; v: number; c: string }[]; size?: number; center?: string }) {
    const sum = parts.reduce((a, b) => a + b.v, 0); const r = size / 2 - 14; const C = 2 * Math.PI * r; let off = 0;
    return (
        <div className="dc-donut">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8f1fa" strokeWidth="20" />
                {sum > 0 && parts.map((p) => { const len = (p.v / sum) * C; const el = <circle key={p.t} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.c} strokeWidth="20" strokeDasharray={`${Math.max(0, len - 1.500)} ${C}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} />; off += len; return el; })}
                <text x="50%" y="48%" textAnchor="middle" fontSize="19" fontWeight="800" fill="#0b2a4a">{sum}</text><text x="50%" y="62%" textAnchor="middle" fontSize="10" fill="#6b84a0">{center || 'văn bản'}</text>
            </svg>
            <Legend items={parts.map((p) => ({ c: p.c, t: p.t, v: p.v }))} />
        </div>
    );
}