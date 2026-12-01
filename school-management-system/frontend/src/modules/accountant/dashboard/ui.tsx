'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import s from './acc.module.css';
import { errorMessage } from './api';
import { pct, short } from './format';
import type { Tone } from './types';

/* ------------------------------------------------------------ dữ liệu bất đồng bộ */
export function useAsync<T>() {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const seq = useRef(0);
    const run = useCallback(async (fn: () => Promise<T>) => {
        const my = ++seq.current;
        setLoading(true); setError('');
        try { const r = await fn(); if (my === seq.current) setData(r); return r; }
        catch (e) { if (my === seq.current) setError(errorMessage(e)); return null; }
        finally { if (my === seq.current) setLoading(false); }
    }, []);
    return { data, error, loading, run, setData };
}

/* ------------------------------------------------------------ thông báo nổi */
type ToastKind = 'ok' | 'err' | 'info';
const ToastCtx = createContext<(k: ToastKind, m: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
    const [list, setList] = useState<{ id: number; k: ToastKind; m: string }[]>([]);
    const push = useCallback((k: ToastKind, m: string) => {
        const id = Date.now() + Math.random();
        setList((l) => [...l.slice(-3), { id, k, m }]);
        setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), k === 'err' ? 6500 : 3800);
    }, []);
    return (
        <ToastCtx.Provider value={push}>
            {children}
            <div className={s.toasts} aria-live="polite">
                {list.map((t) => <div key={t.id} className={`${s.toast} ${s['toast_' + t.k]}`}><Icon name={t.k === 'err' ? 'alert' : t.k === 'ok' ? 'check' : 'info'} size={16} />{t.m}</div>)}
            </div>
        </ToastCtx.Provider>
    );
}

/* ------------------------------------------------------------ biểu tượng */
const PATHS: Record<string, string> = {
    dash: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10', coin: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9 10c0-1.5 6-1.5 6 0M9 14c0 1.5 6 1.5 6 0M12 6v12', alert: 'M12 3l10 18H2L12 3zM12 10v5M12 18v.01',
    check: 'M5 13l4 4L19 7', clock: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2', chat: 'M4 5h16v11H9l-5 4V5z', calendar: 'M4 6h16v14H4V6zM4 10h16M8 3v4M16 3v4',
    lock: 'M6 11h12v9H6v-9zM8 11V8a4 4 0 118 0v3', info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7.5v.01', users: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.5 3-6 6-6s6 2.5 6 6M16 6a3 3 0 010 6M18 20c0-2-1-3.5-2.5-4.5',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6', book: 'M5 4h12a2 2 0 012 2v14H7a2 2 0 01-2-2V4zM9 8h6', gift: 'M4 10h16v10H4V10zM3 7h18v3H3V7zM12 7v13M12 7c-2-4-6-3-4 0M12 7c2-4 6-3 4 0',
    chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-8', cog: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1-1-3-2 .5-1.5-1.5L17 5l-3-1-1 2h-2L10 4 7 5l.5 2L6 8.5 4 8l-1 3 2 1v1l-2 1 1 3 2-.5 1.5 1.5L7 19l3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1v-1z',
    plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', download: 'M12 4v11M7 11l5 5 5-5M5 20h14', print: 'M7 8V3h10v5M7 17H4v-7h16v7h-3M7 14h10v7H7v-7z',
    refresh: 'M4 12a8 8 0 0113-6l3 3M20 4v5h-5M20 12a8 8 0 01-13 6l-3-3M4 20v-5h5', bell: 'M6 16V11a6 6 0 1112 0v5l2 2H4l2-2zM10 21h4', arrow: 'M5 12h14M13 6l6 6-6 6', back: 'M19 12H5M11 6l-6 6 6 6',
    wallet: 'M3 7h16a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM3 7l2-3h12M17 13.5v.01', trend: 'M3 17l6-6 4 4 8-9M15 6h6v6', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z',
    trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', edit: 'M4 20h4L19 9l-4-4L4 16v4z', sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5', moon: 'M20 14A8 8 0 1110 4a7 7 0 0010 10z',
    send: 'M4 12l16-8-6 16-3-7-7-1z', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
};
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
    return <svg className={s.ico} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name] || PATHS.info} /></svg>;
}

/* ------------------------------------------------------------ khối giao diện cơ bản */
export function Card({ title, sub, right, children, flush, className }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; flush?: boolean; className?: string }) {
    return (
        <section className={`${s.card} ${className || ''}`}>
            {(title || right) && <header className={s.cardHead}><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>{right && <div className={s.cardRight}>{right}</div>}</header>}
            <div className={flush ? s.cardFlush : s.cardBody}>{children}</div>
        </section>
    );
}
export function Skeleton({ h = 120 }: { h?: number }) { return <div className={s.skeleton} style={{ height: h }} aria-busy="true" />; }
export function Empty({ icon = 'info', title, hint }: { icon?: string; title: string; hint?: string }) {
    return <div className={s.empty}><Icon name={icon} size={28} /><b>{title}</b>{hint && <span>{hint}</span>}</div>;
}
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
    return <div className={s.errorBox} role="alert"><Icon name="alert" size={20} /><div><b>Không tải được dữ liệu</b><span>{message}</span></div>{onRetry && <button className={s.btn} onClick={onRetry}>Thử lại</button>}</div>;
}
export function Chip({ tone = 'mute', children }: { tone?: Tone; children: ReactNode }) { return <span className={`${s.chip} ${s['t_' + tone]}`}>{children}</span>; }
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return <label className={s.field}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
export function Bar({ value, tone = 'info', target }: { value: number; tone?: Tone; target?: number }) {
    const v = Math.max(0, Math.min(100, value));
    return <div className={s.bar} role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}><i className={s['b_' + tone]} style={{ width: v + '%' }} />{target !== undefined && <u style={{ left: Math.min(100, target) + '%' }} title={`Mục tiêu ${target}%`} />}</div>;
}
export function Pager({ page, per, total, onPage }: { page: number; per: number; total: number; onPage: (p: number) => void }) {
    const pages = Math.max(1, Math.ceil(total / per));
    if (total <= per) return <div className={s.pager}><span>{total} bản ghi</span></div>;
    return (
        <div className={s.pager}>
            <span>{(page - 1) * per + 1}–{Math.min(total, page * per)} / {total}</span>
            <button className={s.btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Trước</button>
            <b>{page}/{pages}</b>
            <button className={s.btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau ›</button>
        </div>
    );
}
export function Stat({ icon, tone, label, value, sub, onClick }: { icon: string; tone: Tone; label: string; value: ReactNode; sub?: ReactNode; onClick?: () => void }) {
    const body = (<><span className={`${s.statIcon} ${s['t_' + tone]}`}><Icon name={icon} size={20} /></span><div><em>{label}</em><b>{value}</b>{sub && <small>{sub}</small>}</div></>);
    return onClick ? <button className={`${s.stat} ${s.statBtn}`} onClick={onClick}>{body}</button> : <div className={s.stat}>{body}</div>;
}

/* ------------------------------------------------------------ hộp thoại + ngăn kéo */
function useEsc(onClose: () => void) {
    useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
}
export function Modal({ title, sub, onClose, children, foot, wide }: { title: string; sub?: string; onClose: () => void; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
    useEsc(onClose);
    return (
        <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className={`${s.modal} ${wide ? s.modalWide : ''}`} role="dialog" aria-modal="true" aria-label={title}>
                <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button className={s.iconBtn} onClick={onClose} aria-label="Đóng"><Icon name="x" /></button></header>
                <div className={s.modalBody}>{children}</div>
                {foot && <footer>{foot}</footer>}
            </div>
        </div>
    );
}
export function Drawer({ title, sub, onClose, children, actions }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
    useEsc(onClose);
    return (
        <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <aside className={s.drawer} role="dialog" aria-modal="true" aria-label={title}>
                <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><div className={s.cardRight}>{actions}<button className={s.iconBtn} onClick={onClose} aria-label="Đóng"><Icon name="x" /></button></div></header>
                <div className={s.drawerBody}>{children}</div>
            </aside>
        </div>
    );
}

/** Hộp thoại xác nhận có nhập lý do (từ chối / hủy phiếu…). */
export function ReasonDialog({ title, sub, label, cta, danger, onClose, onSubmit }: { title: string; sub?: string; label: string; cta: string; danger?: boolean; onClose: () => void; onSubmit: (reason: string) => Promise<void> }) {
    const [v, setV] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => {
        if (v.trim().length < 5) { setErr('Hãy nhập ít nhất 5 ký tự'); return; }
        setBusy(true); setErr('');
        try { await onSubmit(v.trim()); } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    return (
        <Modal title={title} sub={sub} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${danger ? s.danger : s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang xử lý…' : cta}</button></>}>
            <Field label={label}><textarea className={s.input} rows={3} value={v} onChange={(e) => setV(e.target.value)} autoFocus maxLength={250} /></Field>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}

/* ------------------------------------------------------------ biểu đồ SVG */
export function TrendChart({ data, target }: { data: { label: string; collected: number; issued: number }[]; target?: number }) {
    const W = 640, H = 230, L = 58, B = 28, T = 14, R = 10;
    const max = Math.max(1, ...data.map((d) => Math.max(d.collected, d.issued)));
    const step = (W - L - R) / data.length, bw = Math.min(26, step * 0.5);
    const y = (v: number) => T + (H - T - B) * (1 - v / max);
    const ticks = [0, 0.25, 0.5, 0.75, 1];
    const line = data.map((d, i) => `${i ? 'L' : 'M'}${L + step * i + step / 2},${y(d.issued)}`).join(' ');
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className={s.chart} role="img" aria-label="Biểu đồ thu theo tháng">
            {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(max * t)} y2={y(max * t)} className={s.grid} /><text x={L - 6} y={y(max * t) + 4} textAnchor="end" className={s.axis}>{short(max * t)}</text></g>)}
            {data.map((d, i) => (
                <g key={d.label + i}>
                    <rect x={L + step * i + (step - bw) / 2} y={y(d.collected)} width={bw} height={Math.max(0, H - B - y(d.collected))} rx={4} className={s.barFill}><title>{`${d.label}: thu ${short(d.collected)}đ`}</title></rect>
                    <text x={L + step * i + step / 2} y={H - 9} textAnchor="middle" className={s.axis}>{d.label}</text>
                </g>
            ))}
            <path d={line} className={s.lineFill} />
            {data.map((d, i) => d.issued > 0 && <circle key={i} cx={L + step * i + step / 2} cy={y(d.issued)} r={3.5} className={s.dot}><title>{`${d.label}: phát hành ${short(d.issued)}đ`}</title></circle>)}
            {target !== undefined && null}
        </svg>
    );
}

export function Donut({ rows, center, sub }: { rows: { label: string; value: number }[]; center: string; sub: string }) {
    const tot = rows.reduce((a, r) => a + r.value, 0) || 1; const R = 54, C = 2 * Math.PI * R; let off = 0;
    return (
        <div className={s.donutWrap}>
            <svg viewBox="0 0 140 140" className={s.donut} role="img" aria-label="Cơ cấu">
                <circle cx="70" cy="70" r={R} className={s.donutBg} />
                {rows.map((r, i) => { const len = (r.value / tot) * C; const el = <circle key={r.label} cx="70" cy="70" r={R} className={s['seg' + (i % 5)]} strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 70 70)"><title>{`${r.label}: ${pct((r.value / tot) * 100)}`}</title></circle>; off += len; return el; })}
                <text x="70" y="68" textAnchor="middle" className={s.donutNum}>{center}</text><text x="70" y="84" textAnchor="middle" className={s.donutSub}>{sub}</text>
            </svg>
            <ul className={s.legend}>{rows.map((r, i) => <li key={r.label}><i className={s['dot' + (i % 5)]} />{r.label}<b>{pct((r.value / tot) * 100)}</b></li>)}</ul>
        </div>
    );
}