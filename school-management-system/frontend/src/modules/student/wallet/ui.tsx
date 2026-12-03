'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import s from './wallet.module.css';

// ------------------------------------------------------------------ Icon
const PATHS: Record<string, string> = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    book: 'M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2V5zM4 19a2 2 0 012-2h13',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    clock: 'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14M15 5v14',
    wallet: 'M3 7a2 2 0 012-2h13v4M3 7v10a2 2 0 002 2h15v-4M3 7h15a2 2 0 012 2v2h-4a2 2 0 100 4h4',
    bell: 'M6 9a6 6 0 1112 0c0 5 2 6 2 6H4s2-1 2-6zM10 19a2 2 0 004 0',
    chat: 'M4 5h16v11H9l-5 4V5z',
    clipboard: 'M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4',
    user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
    alert: 'M12 4l9 16H3L12 4zM12 10v4M12 17v.5',
    success: 'M20 6L9 17l-5-5',
    info: 'M12 11v6M12 7.5v.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    x: 'M6 6l12 12M18 6L6 18',
    plus: 'M12 5v14M5 12h14',
    send: 'M21 3L3 11l7 3 3 7 8-18z',
    refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
    expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    shrink: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
    chevL: 'M15 6l-6 6 6 6',
    chevR: 'M9 6l6 6-6 6',
    trophy: 'M8 4h8v6a4 4 0 01-8 0V4zM8 6H4v2a3 3 0 003 3M16 6h4v2a3 3 0 01-3 3M12 14v4M8 21h8',
    heart: 'M12 20s-7-4.5-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.5-7 10-7 10z',
    phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z',
    printer: 'M7 8V3h10v5M6 17H4v-7h16v7h-2M7 14h10v7H7z',
    trend: 'M3 17l6-6 4 4 8-9M15 6h6v6',
    target: 'M12 12m-9 0a9 9 0 1018 0 9 9 0 10-18 0M12 12m-5 0a5 5 0 1010 0 5 5 0 10-10 0M12 12m-1 0a1 1 0 102 0 1 1 0 10-2 0',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
    unlock: 'M6 11h12v9H6zM8 11V8a4 4 0 017.5-2',
    download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
    search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4',
    users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2 20a7 7 0 0114 0M17 5a3.5 3.5 0 010 6.5M19 14a6 6 0 013 5.5',
    history: 'M3 12a9 9 0 109-9 9 9 0 00-7 3.5M3 4v4h4M12 8v5l3 2',
    flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
    up: 'M12 19V5M5 12l7-7 7 7',
    repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3',
    stop: 'M12 3a9 9 0 100 18 9 9 0 000-18zM5.6 5.6l12.8 12.8',
    card: 'M3 6h18v12H3zM3 10h18M7 15h4',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6',
    shield: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3zM9 12l2 2 4-4',
    copy: 'M9 9h11v11H9zM5 15V5h10',
    school: 'M3 10l9-6 9 6-9 6-9-6zM6 12v5c0 1.5 3 3 6 3s6-1.5 6-3v-5',
};

export function Ico({ name, size = 18 }: { name: string; size?: number }) {
    return (
        <svg className={s.ico} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={PATHS[name] ?? PATHS.info} />
        </svg>
    );
}

// ------------------------------------------------------------ Toast + confirm
interface ToastItem { id: number; tone: 'success' | 'error' | 'info'; title: string; text?: string }
interface Fb {
    success: (t: string, x?: string) => void; error: (t: string, x?: string) => void; info: (t: string, x?: string) => void;
    confirm: (o: { title: string; message?: string; confirmLabel?: string; danger?: boolean }) => Promise<boolean>;
}
const Ctx = createContext<Fb | null>(null);
export const useFb = () => { const c = useContext(Ctx); if (!c) throw new Error('FbProvider missing'); return c; };

export function FbProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const [dlg, setDlg] = useState<{ o: { title: string; message?: string; confirmLabel?: string; danger?: boolean }; res: (v: boolean) => void } | null>(null);
    const seq = useRef(0);
    const push = useCallback((tone: ToastItem['tone'], title: string, text?: string) => {
        const id = ++seq.current;
        setToasts((t) => [...t, { id, tone, title, text }]);
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 6500 : 3800);
    }, []);
    const fb: Fb = {
        success: (t, x) => push('success', t, x), error: (t, x) => push('error', t, x), info: (t, x) => push('info', t, x),
        confirm: (o) => new Promise((res) => setDlg({ o, res })),
    };
    const close = (v: boolean) => { dlg?.res(v); setDlg(null); };
    return (
        <Ctx.Provider value={fb}>
            {children}
            <div className={s.toasts} aria-live="polite">
                {toasts.map((t) => (
                    <div key={t.id} className={`${s.toast} ${s['toast_' + t.tone]}`}>
                        <Ico name={t.tone === 'success' ? 'success' : t.tone === 'error' ? 'alert' : 'info'} size={20} />
                        <div><b>{t.title}</b>{t.text && <small>{t.text}</small>}</div>
                    </div>
                ))}
            </div>
            {dlg && (
                <Modal title={dlg.o.title} onClose={() => close(false)} small>
                    {dlg.o.message && <p className={s.muted} style={{ marginTop: 0 }}>{dlg.o.message}</p>}
                    <div className={s.actions}>
                        <button className={s.btnGhost} onClick={() => close(false)}>Quay lại</button>
                        <button className={dlg.o.danger ? s.btnDanger : s.btnPrimary} onClick={() => close(true)}>{dlg.o.confirmLabel ?? 'Đồng ý'}</button>
                    </div>
                </Modal>
            )}
        </Ctx.Provider>
    );
}

// ------------------------------------------------------------------ Modal
export function Modal({ title, children, onClose, small }: { title: string; children: ReactNode; onClose: () => void; small?: boolean }) {
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', k);
        return () => document.removeEventListener('keydown', k);
    }, [onClose]);
    return (
        <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className={`${s.modal} ${small ? s.modalSm : ''}`} role="dialog" aria-modal="true" aria-label={title}>
                <header><h3>{title}</h3><button className={s.iconBtn} onClick={onClose} aria-label="Đóng"><Ico name="x" /></button></header>
                <div className={s.modalBody}>{children}</div>
            </div>
        </div>
    );
}

// ------------------------------------------------------------- Small bits
export function Card({ title, icon, right, children, className }: { title?: string; icon?: string; right?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`${s.card} ${className ?? ''}`}>
            {title && <header className={s.cardHead}><h3>{icon && <Ico name={icon} size={20} />}{title}</h3>{right}</header>}
            {children}
        </section>
    );
}
export const Empty = ({ text, icon = 'info' }: { text: string; icon?: string }) => <div className={s.empty}><Ico name={icon} size={30} /><p>{text}</p></div>;
export const Skeleton = ({ rows = 4 }: { rows?: number }) => <div className={s.skel}>{Array.from({ length: rows }).map((_, i) => <i key={i} style={{ width: `${95 - ((i * 13) % 40)}%` }} />)}</div>;
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
    return <div className={s.errorBox}><Ico name="alert" size={26} /><p>{message}</p>{onRetry && <button className={s.btnPrimary} onClick={onRetry}>Thử lại</button>}</div>;
}
export const Pill = ({ tone, children }: { tone: 'good' | 'ok' | 'warn' | 'bad' | 'info' | 'mute' | 'violet'; children: ReactNode }) => <span className={`${s.pill} ${s['pill_' + tone]}`}>{children}</span>;

export const levelTone = (l: string): 'good' | 'ok' | 'warn' | 'bad' | 'mute' => (l === 'good' || l === 'ok' || l === 'warn' || l === 'bad' ? l : 'mute');
export const classTone = (c: string | null | undefined): 'good' | 'ok' | 'warn' | 'bad' | 'mute' =>
    c === 'Tốt' ? 'good' : c === 'Khá' ? 'ok' : c === 'Đạt' ? 'warn' : c === 'Chưa đạt' ? 'bad' : 'mute';
export const conductTone = (c: string | null | undefined) => (c === 'Tốt' ? 'good' : c === 'Khá' ? 'ok' : c === 'Đạt' ? 'warn' : c ? 'bad' : 'mute') as 'good' | 'ok' | 'warn' | 'bad' | 'mute';

// ------------------------------------------------------------------ Charts
export function Ring({ value, size = 92, color = '#0ea5e9', label, sub }: { value: number | null; size?: number; color?: string; label?: string; sub?: string }) {
    const r = (size - 14) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value ?? 0));
    return (
        <div className={s.ring} style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e3eef7" strokeWidth="10" />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            </svg>
            <div><b>{label ?? (value == null ? '—' : `${Math.round(v)}%`)}</b>{sub && <small>{sub}</small>}</div>
        </div>
    );
}

export function TrendChart({ points, height = 190 }: { points: { label: string; value: number }[]; height?: number }) {
    if (points.length === 0) return <Empty text="Chưa có dữ liệu điểm." icon="trend" />;
    const W = 560, H = height, pl = 34, pr = 14, pt = 14, pb = 34;
    const x = (i: number) => (points.length === 1 ? W / 2 : pl + (i * (W - pl - pr)) / (points.length - 1));
    const y = (v: number) => pt + ((10 - v) * (H - pt - pb)) / 10;
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
    const area = `${path} L${x(points.length - 1)},${H - pb} L${x(0)},${H - pb} Z`;
    return (
        <svg viewBox={`0 0 ${W} ${H}`} className={s.chart} role="img" aria-label="Xu hướng điểm trung bình">
            <defs><linearGradient id="wlTrend" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0ea5e9" stopOpacity=".35" /><stop offset="1" stopColor="#0ea5e9" stopOpacity="0" /></linearGradient></defs>
            {[0, 2.5, 5, 7.5, 10].map((g) => (<g key={g}><line x1={pl} x2={W - pr} y1={y(g)} y2={y(g)} stroke="#e3eef7" /><text x={pl - 6} y={y(g) + 4} textAnchor="end" fontSize="11" fill="#6b8399">{g}</text></g>))}
            <path d={area} fill="url(#wlTrend)" />
            <path d={path} fill="none" stroke="#0284c7" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
            {points.map((p, i) => (
                <g key={i}><circle cx={x(i)} cy={y(p.value)} r="5.5" fill="#fff" stroke="#0284c7" strokeWidth="3" />
                    <text x={x(i)} y={y(p.value) - 11} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0b2540">{p.value.toFixed(2).replace('.', ',')}</text>
                    <text x={x(i)} y={H - 10} textAnchor="middle" fontSize="10.5" fill="#6b8399">{p.label}</text></g>
            ))}
        </svg>
    );
}

/** Thanh so sánh điểm của em với trung bình lớp. */
export function CompareBar({ name, mine, avg, tone }: { name: string; mine: number | null; avg: number | null; tone: string }) {
    const col = tone === 'good' ? '#059669' : tone === 'ok' ? '#0ea5e9' : tone === 'warn' ? '#f59e0b' : tone === 'bad' ? '#e11d48' : '#94a3b8';
    return (
        <div className={s.cmp}>
            <span className={s.cmpName}>{name}</span>
            <div className={s.cmpTrack}>
                <i style={{ width: `${((mine ?? 0) / 10) * 100}%`, background: col }} />
                {avg != null && <em style={{ left: `${(avg / 10) * 100}%` }} title={`Trung bình lớp ${avg}`} />}
            </div>
            <b style={{ color: col }}>{mine == null ? '—' : mine.toFixed(1).replace('.', ',')}</b>
        </div>
    );
}