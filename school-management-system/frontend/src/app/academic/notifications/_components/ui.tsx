'use client';

import { ReactNode, useEffect } from 'react';
import { initials } from '../_lib/format';
import type { State } from '../_lib/types';

const PATHS: Record<string, string> = {
    plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', alert: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5v5.5M12 16.5v.01',
    info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 7.5v.01', cal: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    users: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
    student: 'M22 10L12 5 2 10l10 5 10-5zM6 12v5c3 2 9 2 12 0v-5', book: 'M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5zM4 19.5V21h16',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z', trash: 'M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M6 6l1 14a1 1 0 001 1h8a1 1 0 001-1l1-14',
    bell: 'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0', chevL: 'M15 18l-6-6 6-6', chevR: 'M9 18l6-6-6-6', chevD: 'M6 9l6 6 6-6',
    printer: 'M6 9V3h12v6M6 18H4a1 1 0 01-1-1v-6a2 2 0 012-2h16a2 2 0 012 2v6a1 1 0 01-1 1h-2M6 14h12v7H6z',
    search: 'M21 21l-4.3-4.3M11 18a7 7 0 100-14 7 7 0 000 14z', filter: 'M3 5h18l-7 8v6l-4 2v-8z', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', exit: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
    link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1', send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
    chart: 'M3 3v18h18M7 15l4-4 3 3 5-6', refresh: 'M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5', target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8z',
    sparkle: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z', note: 'M4 4h16v12l-4 4H4zM16 20v-4h4M8 9h8M8 13h5', download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
    wallet: 'M3 7a2 2 0 012-2h13v4M3 7v11a2 2 0 002 2h15V9H5a2 2 0 01-2-2zM16 14.5h.01', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    flag: 'M5 21V4M5 4h11l-2 4 2 4H5', trendUp: 'M3 17l6-6 4 4 8-8M15 7h6v6', trendDown: 'M3 7l6 6 4-4 8 8M15 17h6v-6', layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', pin: 'M12 17v5M9 3h6l-1 7 3 3H7l3-3z', user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z', save: 'M5 3h11l4 4v13a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1zM8 3v5h7V3M8 21v-7h8v7',
    file: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6', external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5',
    briefcase: 'M3 8h18v12H3zM8 8V5a1 1 0 011-1h6a1 1 0 011 1v3M3 13h18', percent: 'M19 5L5 19M7 9a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z',
};

export const Icon = ({ n, s = 18 }: { n: string; s?: number }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={PATHS[n] || PATHS.info} />
    </svg>
);

export const Badge = ({ tone = 'sky', children, dot }: { tone?: string; children: ReactNode; dot?: boolean }) => (
    <span className={`an-badge ${tone}`}>{dot && <i className="an-dot" />}{children}</span>
);

export const Avatar = ({ name, size = 32 }: { name: string; size?: number }) => {
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
    return <span className="an-av" style={{ width: size, height: size, fontSize: size * 0.4, background: `linear-gradient(135deg,hsl(${h} 70% 52%),hsl(${(h + 40) % 360} 70% 42%))` }}>{initials(name)}</span>;
};

export const Empty = ({ icon = 'chart', title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) => (
    <div className="an-empty"><span><Icon n={icon} s={30} /></span><b>{title}</b>{text && <p>{text}</p>}{action}</div>
);

export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
    <div className="an-errbox">
        <span><Icon n="alert" s={26} /></span>
        <div><b>Không tải được dữ liệu</b><p>{message}</p></div>
        {onRetry && <button className="an-btn sm" onClick={onRetry}><Icon n="refresh" s={15} />Thử lại</button>}
    </div>
);

export const Skeleton = ({ rows = 3, h = 90 }: { rows?: number; h?: number }) => (
    <div className="an-skel-grid">{Array.from({ length: rows }).map((_, i) => <div key={i} className="an-skel" style={{ height: h }} />)}</div>
);

export const Card = ({ title, sub, icon, actions, children, className = '', flush }: {
    title?: ReactNode; sub?: ReactNode; icon?: string; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean;
}) => (
    <section className={`an-card ${className}`}>
        {(title || actions) && (
            <header className="an-card-h">
                <div>{title && <h3>{icon && <span className="an-card-ic"><Icon n={icon} s={16} /></span>}{title}</h3>}{sub && <p>{sub}</p>}</div>
                {actions && <div className="an-card-act">{actions}</div>}
            </header>
        )}
        <div className={flush ? 'an-card-b flush' : 'an-card-b'}>{children}</div>
    </section>
);

export const Stat = ({ label, value, sub, tone = 'sky', icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; icon?: string }) => (
    <div className={`an-stat ${tone}`}>
        {icon && <span className="an-stat-ic"><Icon n={icon} s={20} /></span>}
        <div><small>{label}</small><b>{value}</b>{sub && <em>{sub}</em>}</div>
    </div>
);

export const Seg = <T extends string | number>({ value, onChange, options, small }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[]; small?: boolean }) => (
    <div className={`an-seg ${small ? 'sm' : ''}`} role="tablist">
        {options.map((o) => <button key={String(o.v)} role="tab" aria-selected={o.v === value} className={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)}>{o.label}</button>)}
    </div>
);

export const Progress = ({ value, tone = 'sky', label }: { value: number | null; tone?: string; label?: string }) => (
    <div className="an-prog" title={label}><i className={tone} style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }} /></div>
);

export const StateBadge = ({ state, children }: { state: State; children: ReactNode }) => <Badge tone={state === 'ok' ? 'ok' : state === 'warn' ? 'warn' : state === 'bad' ? 'bad' : 'mute'} dot>{children}</Badge>;

/** Ngăn kéo bên phải (đóng bằng Esc hoặc bấm nền mờ). */
export function Drawer({ open, onClose, children, wide = false, z = 70 }: { open: boolean; onClose: () => void; children: ReactNode; wide?: boolean; z?: number }) {
    useEffect(() => {
        if (!open) return;
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [open, onClose]);
    if (!open) return null;
    return (
        <div className="an-veil" style={{ zIndex: z }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <aside className={`an-drawer ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">{children}</aside>
        </div>
    );
}