'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Status, STATUS_LABEL } from '../_lib/types';

/* ---------- biểu tượng ---------- */
const P: Record<string, string> = {
    plus: 'M12 5v14M5 12h14', search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3', filter: 'M3 5h18l-7 8v6l-4 2v-8z',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
    trash: 'M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M6 6l1 14a1 1 0 001 1h8a1 1 0 001-1l1-14', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z', check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
    clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', calendar: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
    book: 'M12 7v14M3 4h5a4 4 0 014 4 4 4 0 014-4h5v14h-6a3 3 0 00-3 3 3 3 0 00-3-3H3z', file: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6',
    link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1', upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
    download: 'M12 3v12M7 10l5 5 5-5M5 21h14', print: 'M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2M6 14h12v8H6z',
    history: 'M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.8L3 8M3 3v5h5M12 7v5l3 2', comment: 'M21 15a4 4 0 01-4 4H7l-4 3V7a4 4 0 014-4h10a4 4 0 014 4z',
    share: 'M18 8a3 3 0 100-6 3 3 0 000 6zM6 15a3 3 0 100-6 3 3 0 000 6zM18 22a3 3 0 100-6 3 3 0 000 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4', users: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
    school: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M12 10h.01', template: 'M3 3h18v6H3zM3 13h8v8H3zM15 13h6v8h-6z', chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
    alert: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5v5.5M12 16.5v.01', info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 7.5v.01',
    undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', chevR: 'M9 6l6 6-6 6', chevL: 'M15 6l-6 6 6 6', chevD: 'M6 9l6 6 6-6', chevU: 'M6 15l6-6 6 6',
    eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', layers: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
    target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01', save: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
    refresh: 'M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5', inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13l3.5 7v6a2 2 0 01-2 2H4a2 2 0 01-2-2v-6z',
    bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', home: 'M3 11l9-8 9 8M5 10v10h14V10', arrowU: 'M12 19V5M6 11l6-6 6 6', arrowD: 'M12 5v14M6 13l6 6 6-6',
    spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z',
    tag: 'M20 12l-8 8-9-9V3h8zM7.5 7.5h.01', more: 'M5 12h.01M12 12h.01M19 12h.01', shield: 'M12 3l7 3v6c0 4.4-3 8-7 9-4-1-7-4.6-7-9V6l7-3zM9 12l2 2 4-4',
    globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18', flag: 'M4 22V4M4 4h12l-2 4 2 4H4',
};
export type IconName = keyof typeof P;
export function Icon({ n, s = 18, fill = false }: { n: IconName; s?: number; fill?: boolean }) {
    return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={n === 'more' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={P[n]} />
        </svg>
    );
}

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

/* ---------- định dạng ---------- */
export const fmtDate = (d?: string | null) => {
    if (!d) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : d;
};
export const fmtDateTime = (d?: string | null) => {
    if (!d) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(d);
    return m ? `${m[4]}:${m[5]} ${m[3]}/${m[2]}/${m[1]}` : d;
};
export function ago(d?: string | null): string {
    if (!d) return '';
    const t = new Date(d.replace(' ', 'T')).getTime();
    if (Number.isNaN(t)) return fmtDate(d);
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 45) return 'vừa xong';
    if (s < 3600) return `${Math.round(s / 60)} phút trước`;
    if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
    if (s < 86400 * 7) return `${Math.round(s / 86400)} ngày trước`;
    return fmtDate(d);
}
export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const sizeText = (kb: number) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);

export function useDebounced<T>(v: T, ms = 350): T {
    const [x, setX] = useState(v);
    useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t); }, [v, ms]);
    return x;
}

/* ---------- thành phần nhỏ ---------- */
export function StatusBadge({ s, label }: { s: Status; label?: string }) {
    return <span className={`gn-badge st-${s}`}><i />{label ?? STATUS_LABEL[s]}</span>;
}

export function Ring({ value, size = 56, stroke = 6, label = true }: { value: number; size?: number; stroke?: number; label?: boolean }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const v = Math.max(0, Math.min(100, value));
    const tone = v >= 80 ? 'good' : v >= 60 ? 'mid' : 'low';
    return (
        <span className={`gn-ring ${tone}`} style={{ width: size, height: size }} title={`Hoàn thiện ${v}%`}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={size / 2} cy={size / 2} r={r} className="trk" strokeWidth={stroke} fill="none" />
                <circle cx={size / 2} cy={size / 2} r={r} className="bar" strokeWidth={stroke} fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            </svg>
            {label && <b>{v}</b>}
        </span>
    );
}

export function Empty({ icon = 'inbox', title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
    return (
        <div className="gn-empty">
            <span className="gn-empty-ic"><Icon n={icon} s={26} /></span>
            <h4>{title}</h4>
            {text && <p>{text}</p>}
            {action}
        </div>
    );
}

export function Skeleton({ rows = 3, h = 74 }: { rows?: number; h?: number }) {
    return <div className="gn-skels">{Array.from({ length: rows }).map((_, i) => <div key={i} className="gn-skel" style={{ height: h }} />)}</div>;
}

export function Spinner({ s = 16 }: { s?: number }) { return <span className="gn-spin" style={{ width: s, height: s }} aria-label="Đang tải" />; }

export function Btn({ children, kind = 'ghost', size, busy, icon, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'danger' | 'soft' | 'dark'; size?: 'sm' | 'lg'; busy?: boolean; icon?: IconName }) {
    return (
        <button {...rest} disabled={rest.disabled || busy} className={cx('gn-btn', kind, size, rest.className)}>
            {busy ? <Spinner s={15} /> : icon ? <Icon n={icon} s={size === 'sm' ? 15 : 17} /> : null}
            {children}
        </button>
    );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: string; icon?: IconName }[] }) {
    return (
        <div className="gn-seg" role="tablist">
            {options.map((o) => (
                <button key={o.v} role="tab" aria-selected={value === o.v} className={cx(value === o.v && 'on')} onClick={() => onChange(o.v)} type="button">
                    {o.icon && <Icon n={o.icon} s={15} />}{o.label}
                </button>
            ))}
        </div>
    );
}

/* ---------- lớp phủ (render ra <body> để không bị layout cha che) ---------- */
export function Portal({ children }: { children: ReactNode }) {
    const [ok, setOk] = useState(false);
    useEffect(() => setOk(true), []);
    if (!ok) return null;
    return createPortal(<div className="gn gn-portal">{children}</div>, document.body);
}

function useEsc(onClose: () => void) {
    const ref = useRef(onClose);
    ref.current = onClose;
    useEffect(() => {
        const h = (e: KeyboardEvent) => { if (e.key === 'Escape') ref.current(); };
        document.addEventListener('keydown', h);
        return () => document.removeEventListener('keydown', h);
    }, []);
}

export function Modal({ title, sub, onClose, children, foot, wide }: { title: string; sub?: string; onClose: () => void; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
    useEsc(onClose);
    return (
        <Portal>
            <div className="gn-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
                <div className={cx('gn-modal', wide && 'wide')} role="dialog" aria-modal="true" aria-label={title}>
                    <header>
                        <div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>
                        <button className="gn-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button>
                    </header>
                    <div className="gn-modal-body">{children}</div>
                    {foot && <footer>{foot}</footer>}
                </div>
            </div>
        </Portal>
    );
}

export function Drawer({ title, sub, onClose, children, foot, actions }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode; foot?: ReactNode; actions?: ReactNode }) {
    useEsc(onClose);
    return (
        <Portal>
            <div className="gn-overlay side" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
                <aside className="gn-drawer" role="dialog" aria-modal="true" aria-label={title}>
                    <header>
                        <div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>
                        <div className="gn-drawer-act">{actions}<button className="gn-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button></div>
                    </header>
                    <div className="gn-drawer-body">{children}</div>
                    {foot && <footer>{foot}</footer>}
                </aside>
            </div>
        </Portal>
    );
}

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
    return (
        <label className={cx('gn-field', wide && 'wide')}>
            <span>{label}</span>
            {children}
            {hint && <em>{hint}</em>}
        </label>
    );
}

/** Màu nhận diện môn học ổn định theo tên (tên màu trong DB như "indigo" không phải mã hex). */
export const subjHue = (name: string) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };