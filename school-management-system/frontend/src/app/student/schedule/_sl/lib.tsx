'use client';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

/* ---------------- API: /api/student/sl/... ---------------- */
const ROOT = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '').replace(/\/v1$/, '');
export class SlError extends Error { status: number; constructor(m: string, s = 0) { super(m); this.status = s; } }
function getToken(): string {
    if (typeof window === 'undefined') return '';
    for (const k of ['student_token', 'token', 'st_token', 'access_token', 'auth_token']) { try { const v = localStorage.getItem(k) || sessionStorage.getItem(k); if (v) return v; } catch { /* ignore */ } }
    return '';
}
const msgFor = (s: number, j: any) => j?.message || (s === 404 ? 'Chưa có API Lịch học – kiểm tra dòng require trong api.php rồi chạy `php artisan optimize:clear`.' : s === 401 ? 'Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.' : s === 403 ? 'Bạn không có quyền thực hiện thao tác này.' : s === 422 ? 'Dữ liệu chưa hợp lệ.' : s >= 500 ? 'Máy chủ gặp lỗi, vui lòng thử lại sau.' : 'Có lỗi xảy ra.');
export async function sl<T = any>(path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
    let res: Response;
    try { res = await fetch(`${ROOT}/student/sl/${path}`, { method: o.method || 'GET', headers: { Accept: 'application/json', Authorization: `Bearer ${getToken()}`, ...(o.body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: o.body !== undefined ? JSON.stringify(o.body) : undefined, cache: 'no-store' }); }
    catch { throw new SlError('Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.', 0); }
    let j: any = null; try { j = await res.json(); } catch { /* không phải JSON */ }
    if (!res.ok) { const first = j?.errors ? (Object.values(j.errors)[0] as string[])[0] : null; throw new SlError(first || msgFor(res.status, j), res.status); }
    return (j ?? {}) as T;
}
export const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
    const p = new URLSearchParams(); Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '' && v !== false) p.set(k, String(v)); });
    const s = p.toString(); return s ? `?${s}` : '';
};

/* ---------------- kiểu dữ liệu ---------------- */
export type Lesson = { id: number; no: number | null; title: string | null; homework: string | null; hw_done: boolean; status: string | null };
export type Slot = { date: string; weekday: number; period: number; start: string; end: string; state: 'done' | 'now' | 'upcoming'; class_subject_id: number; subject_id: number; subject: string; subject_code: string; color: string;
    teacher_id: number | null; teacher: string | null; room: string | null; lesson: Lesson | null; att: { status: string; note: string | null } | null; leave: string | null; notes: number };
export type Exam = { id: number; date: string; start: string; minutes: number; format: string | null; period: string; code: string; subject: string | null; color: string; days_left: number };
export type Alert = { key: string; level: 'danger' | 'warn' | 'info' | 'ok'; title: string; text: string; tab: string };
export type Prefs = { default_view: string; show_sat: boolean; compact: boolean; show_room: boolean; show_teacher: boolean; remind_min: number };
export type Meta = { student: { id: number; code: string; name: string; gender: string }; class: { id: number; name: string; grade: number; room: string | null; homeroom: string | null; homeroom_phone: string | null; homeroom_email: string | null } | null;
    year: { id: number; label: string; start: string | null; end: string | null }; periods: { no: number; start: string; end: string }[]; subjects: { id: number; class_subject_id: number; name: string; code: string; color: string }[]; prefs: Prefs; today: string; now: string };
export type NoteRow = { id: number; title: string; content: string | null; note_date: string | null; period: number | null; class_subject_id: number | null; color: string; pinned: number; remind_at: string | null; done: number; subject?: string | null };
export type HwRow = { id: number; date: string; period: number; subject: string; teacher: string | null; title: string | null; homework: string; done: boolean; done_at: string | null };
export type LeaveRow = { id: number; type: string; from: string; to: string; reason: string; status: string; note: string | null; created_at: string | null };
export type ReportRow = { id: number; weekday: number | null; wd: string | null; period: number | null; kind: string; content: string; status: string; reply: string | null; created_at: string; updated_at: string };
export type Today = { date: string; now: string; timeline: Slot[]; current: Slot | null; next: Slot | null; countdown: { kind: 'end' | 'start'; sec: number } | null;
    stats: { periods_week: number; periods_done: number; periods_today: number; absent: number; late: number }; exams: Exam[]; homework: HwRow[]; notes: NoteRow[]; alerts: Alert[]; week: { from: string; to: string; slots: Slot[] } };
export type Week = { from: string; to: string; days: { date: string; weekday: number; label: string; is_today: boolean }[]; slots: Slot[]; exams: Exam[]; max_period: number; has_sun: boolean };
export type Month = { ym: string; from: string; to: string; days: { date: string; lessons: number; absent: number; late: number; leave: number; notes: number; exam: number }[]; total_lessons: number };
export type Detail = { slot: Slot; log: { id: number; no: number | null; title: string | null; content: string | null; equipment: string | null; homework: string | null; rating: string | null; remark: string | null; status: string | null } | null;
    recent: { id: number; date: string; period: number; no: number | null; title: string | null; homework: string | null }[]; next_date: string | null; notes: NoteRow[]; class_size: number; class_name: string;
    teacher: { id: number; full_name: string; phone: string | null; email: string | null; degree: string | null } | null };
export type Mate = { stt: number; id: number; code: string; name: string; gender: string; birth_date: string | null; role: string | null; group_no: number | null; is_me: boolean };
export type SubjectRow = { id: number; subject_id: number; name: string; code: string; color: string; teacher: string | null; phone: string | null; email: string | null; slots: number; avg: number | null; att_rate: number | null; att_n: number;
    next: { date: string; period: number } | null; last: { date: string; title: string | null; homework: string | null } | null; days: number[] };
export type Att = { from: string; to: string; total: number; counts: Record<string, number>; rate: number | null; absent_days: number; by_subject: { subject: string; color: string; n: number; ok: number; absent: number }[];
    by_weekday: { weekday: number; label: string; n: number; absent: number }[]; recent_absent: { date: string; period: number; status: string; subject: string | null; note: string | null }[]; leaves: LeaveRow[] };

/* ---------------- hằng số & ngày giờ ---------------- */
export const WD_LABEL: Record<number, string> = { 2: 'Thứ 2', 3: 'Thứ 3', 4: 'Thứ 4', 5: 'Thứ 5', 6: 'Thứ 6', 7: 'Thứ 7', 8: 'Chủ nhật' };
export const WD_SHORT: Record<number, string> = { 2: 'T2', 3: 'T3', 4: 'T4', 5: 'T5', 6: 'T6', 7: 'T7', 8: 'CN' };
export const ATT: Record<string, { t: string; c: string }> = { present: { t: 'Có mặt', c: 'ok' }, late: { t: 'Đi muộn', c: 'warn' }, excused: { t: 'Vắng có phép', c: 'info' }, unexcused: { t: 'Vắng không phép', c: 'bad' } };
export const LEAVE_T: Record<string, string> = { sick: 'Ốm', family: 'Việc gia đình', other: 'Lý do khác' };
export const LEAVE_S: Record<string, { t: string; c: string }> = { pending: { t: 'Chờ duyệt', c: 'warn' }, approved: { t: 'Đã duyệt', c: 'ok' }, rejected: { t: 'Từ chối', c: 'bad' }, cancelled: { t: 'Đã hủy', c: 'mute' } };
export const REPORT_K: Record<string, string> = { wrong: 'Sai môn / sai tiết', missing: 'Thiếu tiết học', room: 'Sai phòng học', teacher: 'Sai giáo viên', other: 'Vấn đề khác' };
export const REPORT_S: Record<string, { t: string; c: string }> = { open: { t: 'Đang chờ', c: 'warn' }, done: { t: 'Đã xử lý', c: 'ok' }, rejected: { t: 'Không chấp nhận', c: 'mute' } };
export const NOTE_COLORS: Record<string, string> = { blue: '#1e88d9', teal: '#0ea5a4', green: '#16a34a', orange: '#f59e0b', rose: '#e11d48', violet: '#8b5cf6', slate: '#64748b' };
export const pad2 = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const parseYmd = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
export const addDays = (s: string, n: number) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const mondayOf = (s: string) => { const d = parseYmd(s); const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return ymd(d); };
export const wdOf = (s: string) => { const d = parseYmd(s).getDay(); return d === 0 ? 8 : d + 1; };
export const fmtS = (s: string) => { const d = parseYmd(s); return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`; };
export const longDate = (s: string) => `${WD_LABEL[wdOf(s)]}, ${pad2(parseYmd(s).getDate())}/${pad2(parseYmd(s).getMonth() + 1)}/${parseYmd(s).getFullYear()}`;
export const hhmm = (sec: number) => { const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h > 0 ? `${h}:${pad2(m)}:${pad2(x)}` : `${pad2(m)}:${pad2(x)}`; };
export const humanLeft = (days: number) => (days === 0 ? 'Hôm nay' : days === 1 ? 'Ngày mai' : days < 0 ? `${-days} ngày trước` : `Còn ${days} ngày`);
export const tint = (hex: string, a = 0.12) => { const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
export function useNow(ms = 1000) { const [n, setN] = useState(() => Date.now()); useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n; }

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
export type SlCtx = { meta: Meta; prefs: Prefs; setPrefs: (p: Prefs) => void; toast: (m: string, kind?: 'ok' | 'err') => void; openSlot: (s: { date: string; period: number }) => void; go: (tab: string, extra?: Record<string, string>) => void;
    tick: number; bump: () => void; openLeave: () => void; openNote: (n?: Partial<NoteRow> | null) => void; openReport: (w?: { weekday?: number; period?: number } | null) => void };
export const SlContext = createContext<SlCtx | null>(null);
export const useSl = () => { const c = useContext(SlContext); if (!c) throw new Error('SlContext'); return c; };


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
    flag: <><path d="M5 21V4" /><path d="M5 4h12l-2 4 2 4H5" /></>, undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>, reply: <><path d="M10 9V5l-7 7 7 7v-4c5 0 8 1.500 10 5-1-6-4-10-10-11z" /></>, tag: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.500" cy="8.500" r="1.200" /></>, download: <><path d="M12 3v12m-5-5 5 5 5-5M5 21h14" /></>,
};
export function Ico({ n, s = 18 }: { n: string; s?: number }) {
    return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n] ?? P.file}</svg>;
}

/* ---------------- thành phần giao diện ---------------- */
export function Card({ title, icon, right, children, className = '', pad = true }: { title?: React.ReactNode; icon?: string; right?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
    return (
        <section className={`sl-card ${className}`}>
            {(title || right) && <header className="sl-card-h"><h3>{icon && <span className="sl-h-ic"><Ico n={icon} s={15} /></span>}{title}</h3>{right && <div className="sl-card-r">{right}</div>}</header>}
            <div className={pad ? 'sl-card-b' : ''}>{children}</div>
        </section>
    );
}
export function Pill({ c = 'mute', children }: { c?: string; children: React.ReactNode }) { return <span className={`sl-pill ${c}`}>{children}</span>; }
export function Btn({ children, onClick, kind = 'ghost', icon, disabled, title, href, type = 'button' }: { children?: React.ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'soft' | 'ok' | 'gold'; icon?: string; disabled?: boolean; title?: string; href?: string; type?: 'button' | 'submit' }) {
    const inner = <>{icon && <Ico n={icon} s={15} />}{children}</>;
    if (href) return <a className={`sl-btn ${kind}`} href={href} title={title}>{inner}</a>;
    return <button type={type} className={`sl-btn ${kind}`} onClick={onClick} disabled={disabled} title={title}>{inner}</button>;
}
export function Empty({ icon = 'file', title, hint, action }: { icon?: string; title: string; hint?: string; action?: React.ReactNode }) { return <div className="sl-empty"><span><Ico n={icon} s={26} /></span><b>{title}</b>{hint && <p>{hint}</p>}{action}</div>; }
export function Loading({ rows = 3 }: { rows?: number }) { return <div className="sl-loading">{Array.from({ length: rows }).map((_, i) => <i key={i} style={{ width: `${95 - i * 12}%` }} />)}</div>; }
export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) { return <div className="sl-error"><Ico n="warn" /><div><b>Không tải được dữ liệu</b><p>{msg}</p></div>{retry && <Btn onClick={retry} icon="refresh">Thử lại</Btn>}</div>; }
export function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; t: string; n?: number }[] }) {
    return <div className="sl-seg" role="tablist">{options.map((o) => <button type="button" key={o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.t}{o.n !== undefined && <em>{o.n}</em>}</button>)}</div>;
}
export function Drawer({ open, onClose, title, sub, children, foot, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
    useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
    if (!open) return null;
    return (
        <div className="sl-dr-wrap" role="dialog" aria-modal="true">
            <div className="sl-dr-back" onClick={onClose} />
            <aside className={`sl-dr ${wide ? 'wide' : ''}`}>
                <header><div><h2>{title}</h2>{sub && <div className="sub">{sub}</div>}</div><button type="button" className="sl-x" onClick={onClose} aria-label="Đóng"><Ico n="x" /></button></header>
                <div className="sl-dr-b">{children}</div>
                {foot && <footer className="sl-dr-f">{foot}</footer>}
            </aside>
        </div>
    );
}
export function Modal({ open, onClose, title, children, foot, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
    useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open, onClose]);
    if (!open) return null;
    return <div className="sl-md-wrap" role="dialog" aria-modal="true"><div className="sl-dr-back" onClick={onClose} /><div className={`sl-md ${wide ? 'wide' : ''}`}><header><h3>{title}</h3><button type="button" className="sl-x" onClick={onClose} aria-label="Đóng"><Ico n="x" /></button></header><div className="sl-md-b">{children}</div>{foot && <footer>{foot}</footer>}</div></div>;
}
export function Field({ label, hint, error, children, req, span }: { label: string; hint?: string; error?: string; children: React.ReactNode; req?: boolean; span?: number }) {
    return <label className={`sl-field ${error ? 'err' : ''}`} style={span ? { gridColumn: `span ${span}` } : undefined}><span>{label}{req && <i> *</i>}</span>{children}{hint && !error && <small>{hint}</small>}{error && <small className="e">{error}</small>}</label>;
}
export function Meter({ value, tone }: { value: number; tone?: string }) {
    const t = tone || (value >= 85 ? 'ok' : value >= 60 ? 'info' : value >= 35 ? 'warn' : 'bad');
    return <span className="sl-meter"><i className={t} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} /></span>;
}
export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) {
    return <div className="sl-pager"><span>{num(total)} bản ghi</span><div><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Trước</button><b>Trang {page}/{pages}</b><button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau ›</button></div></div>;
}
export function Kpi({ label, value, sub, icon, tone, onClick }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: string; tone: string; onClick?: () => void }) {
    const body = <><div className="top"><small>{label}</small><span className="ic"><Ico n={icon} s={17} /></span></div><b>{value}</b><div className="sub">{sub}</div></>;
    return onClick ? <button type="button" className={`sl-kpi ${tone}`} onClick={onClick}>{body}</button> : <div className={`sl-kpi ${tone}`}>{body}</div>;
}
export function useToast() {
    const [t, setT] = useState<{ m: string; kind: 'ok' | 'err'; k: number } | null>(null);
    const toast = useCallback((m: string, kind: 'ok' | 'err' = 'ok') => { const k = Date.now(); setT({ m, kind, k }); setTimeout(() => setT((x) => (x && x.k === k ? null : x)), 4200); }, []);
    const node = t ? <div className={`sl-toast ${t.kind}`} role="status"><Ico n={t.kind === 'ok' ? 'check' : 'warn'} />{t.m}</div> : null;
    return { toast, node };
}

/* ---------------- biểu đồ SVG ---------------- */
export function Ring({ value, size = 128, stroke = 13, label, sub }: { value: number; size?: number; stroke?: number; label?: string; sub?: string }) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
    return (
        <div className="sl-ring" style={{ width: size, height: size }}>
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
    return <ul className="sl-legend">{items.map((i) => <li key={i.t}><i style={{ background: i.c }} />{i.t}{i.v !== undefined && <b>{i.v}</b>}</li>)}</ul>;
}
export function StackBar({ parts }: { parts: { v: number; c: string; t: string }[] }) {
    const sum = parts.reduce((a, b) => a + b.v, 0) || 1;
    return <div className="sl-stack" role="img" aria-label={parts.map((p) => `${p.t}: ${p.v}`).join(', ')}>{parts.map((p) => p.v > 0 && <i key={p.t} title={`${p.t}: ${p.v}`} style={{ width: `${(p.v / sum) * 100}%`, background: p.c }} />)}</div>;
}
export function BarsIO({ data, h = 230, la = 'Đến', lb = 'Đi' }: { data: { m: string; a: number; b: number }[]; h?: number; la?: string; lb?: string }) {
    const [hi, setHi] = useState<number | null>(null);
    const W = 640, padL = 34, padB = 26, padT = 12; const mx = Math.max(4, ...data.flatMap((d) => [d.a, d.b])) * 1.15; const bw = (W - padL) / data.length; const y = (v: number) => padT + (h - padT - padB) * (1 - v / mx);
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(t * mx));
    return (
        <div className="sl-chart">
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
            {hi !== null && <div className="sl-tip"><b>Tháng {data[hi].m.slice(5)}/{data[hi].m.slice(0, 4)}</b><span><i style={{ background: '#1e88d9' }} />{la}: {data[hi].a}</span><span><i style={{ background: '#f59e0b' }} />{lb}: {data[hi].b}</span></div>}
        </div>
    );
}
export function HBars({ rows }: { rows: { t: string; v: number; c?: string; sub?: string; onClick?: () => void }[] }) {
    const mx = Math.max(1, ...rows.map((r) => r.v));
    return <ul className="sl-hbars">{rows.map((r) => <li key={r.t} className={r.onClick ? 'clk' : ''} onClick={r.onClick}><div><span>{r.t}</span><b>{num(r.v)}{r.sub && <em> · {r.sub}</em>}</b></div><span className="trk"><i style={{ width: `${Math.max(2, (r.v / mx) * 100)}%`, background: r.c || 'linear-gradient(90deg,#1e88d9,#0ea5a4)' }} /></span></li>)}</ul>;
}
export function Donut({ parts, size = 150, center }: { parts: { t: string; v: number; c: string }[]; size?: number; center?: string }) {
    const sum = parts.reduce((a, b) => a + b.v, 0); const r = size / 2 - 14; const C = 2 * Math.PI * r; let off = 0;
    return (
        <div className="sl-donut">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8f1fa" strokeWidth="20" />
                {sum > 0 && parts.map((p) => { const len = (p.v / sum) * C; const el = <circle key={p.t} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.c} strokeWidth="20" strokeDasharray={`${Math.max(0, len - 1.500)} ${C}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} />; off += len; return el; })}
                <text x="50%" y="48%" textAnchor="middle" fontSize="19" fontWeight="800" fill="#0b2a4a">{sum}</text><text x="50%" y="62%" textAnchor="middle" fontSize="10" fill="#6b84a0">{center || 'văn bản'}</text>
            </svg>
            <Legend items={parts.map((p) => ({ c: p.c, t: p.t, v: p.v }))} />
        </div>
    );
}