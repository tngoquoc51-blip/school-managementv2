'use client';

import { ReactNode, useEffect } from 'react';
import { initials } from '../_lib/util';

const PATHS: Record<string, string> = {
    plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', alert: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7.5v5.5M12 16.5v.01',
    info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 7.5v.01', cal: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    pin: 'M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z', users: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M22 21v-2a4 4 0 00-3-3.9M16 3.1a4 4 0 010 7.8',
    video: 'M3 6h11a2 2 0 012 2v8a2 2 0 01-2 2H3zM16 10l5-3v10l-5-3z', edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z', trash: 'M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M6 6l1 14a1 1 0 001 1h8a1 1 0 001-1l1-14',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1', bell: 'M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0', play: 'M6 4l14 8-14 8z', stop: 'M6 6h12v12H6z',
    pause: 'M7 4h4v16H7zM13 4h4v16h-4z', undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', chevL: 'M15 18l-6-6 6-6', chevR: 'M9 18l6-6-6-6', printer: 'M6 9V3h12v6M6 18H4a1 1 0 01-1-1v-6a2 2 0 012-2h14a2 2 0 012 2v6a1 1 0 01-1 1h-2M7 14h10v7H7z',
    task: 'M9 11l3 3L22 4M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11', doc: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6M9 13h6M9 17h6',
    door: 'M18 20V6a2 2 0 00-2-2H8a2 2 0 00-2 2v14M2 20h20M14 12v.01', repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3',
    search: 'M21 21l-4.3-4.3M11 18a7 7 0 100-14 7 7 0 000 14z', filter: 'M3 5h18l-7 8v6l-4 2v-8z', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', exit: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
    link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1', bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
    phone: 'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L8.1 9.9a16 16 0 006 6l1.3-1.2a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z',
    mail: 'M4 4h16a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V6a2 2 0 012-2zM22 6l-10 7L2 6',
    id: 'M3 5h18a1 1 0 011 1v12a1 1 0 01-1 1H3a1 1 0 01-1-1V6a1 1 0 011-1zM8 12a2 2 0 100-4 2 2 0 000 4zM5 16c.5-1.7 1.8-2.5 3-2.5s2.5.8 3 2.5M14 9h5M14 13h5',
    briefcase: 'M3 7h18a1 1 0 011 1v11a1 1 0 01-1 1H3a1 1 0 01-1-1V8a1 1 0 011-1zM8 7V5a1 1 0 011-1h6a1 1 0 011 1v2M2 13h20',
    award: 'M12 15a6 6 0 100-12 6 6 0 000 12zM8.2 13.9L7 22l5-3 5 3-1.2-8.1',
    download: 'M12 3v12M7 11l5 5 5-5M4 21h16', building: 'M4 21V4a1 1 0 011-1h9a1 1 0 011 1v17M15 9h4a1 1 0 011 1v11M2 21h20M8 7h3M8 11h3M8 15h3',
    userplus: 'M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 11a4 4 0 100-8 4 4 0 000 8M19 8v6M16 11h6', user: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', book: 'M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5zM4 19.5V21h16', scale: 'M12 3v18M5 21h14M5 7h14M5 7l-3 8a4 4 0 006 0zM19 7l-3 8a4 4 0 006 0z',
    star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z', grid2: 'M3 3h18v18H3zM3 9h18M9 21V9', logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
    flag: 'M4 22V4M4 4h13l-2 4 2 4H4', cake: 'M4 21h16v-8H4zM4 17c2 1.5 4 1.5 6 0s4-1.5 6 0 2.5 1 4 0M12 13V9M12 7a1 1 0 100-2 1 1 0 000 2z',
    sitemap: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
    chart: 'M3 3v18h18M7 15l4-4 3 3 5-6', history: 'M3 12a9 9 0 109-9 9.7 9.7 0 00-6.7 2.8L3 8M3 3v5h5M12 7v5l3 2', refresh: 'M21 12a9 9 0 11-3-6.7L21 8M21 3v5h-5',
    target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8z', sparkle: 'M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z', note: 'M4 4h16v12l-4 4H4zM16 20v-4h4M8 9h8M8 13h5',
};

export const Icon = ({ n, s = 18 }: { n: string; s?: number }) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={PATHS[n] || PATHS.info} />
    </svg>
);

export const Badge = ({ tone = 'sky', children, dot }: { tone?: string; children: ReactNode; dot?: boolean }) => (
    <span className={`hr-badge ${tone}`}>{dot && <i className="hr-dot" />}{children}</span>
);

export const Avatar = ({ name, size = 30 }: { name: string; size?: number }) => {
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
    return <span className="hr-av" style={{ width: size, height: size, fontSize: size * 0.4, background: `linear-gradient(135deg,hsl(${h} 70% 52%),hsl(${(h + 40) % 360} 70% 42%))` }}>{initials(name)}</span>;
};

export const Empty = ({ icon = 'cal', title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) => (
    <div className="hr-empty"><span><Icon n={icon} s={30} /></span><b>{title}</b>{text && <p>{text}</p>}{action}</div>
);

export const Skel = ({ rows = 4, h = 64 }: { rows?: number; h?: number }) => (
    <div className="hr-skel">{Array.from({ length: rows }, (_, i) => <i key={i} style={{ height: h, animationDelay: `${i * 0.08}s` }} />)}</div>
);

export function Modal({ title, sub, onClose, children, wide, foot }: { title: string; sub?: string; onClose: () => void; children: ReactNode; wide?: boolean; foot?: ReactNode }) {
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [onClose]);
    return (
        <div className="hr-veil" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className={`hr-modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
                <header><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button className="hr-x" onClick={onClose} aria-label="Đóng"><Icon n="x" /></button></header>
                <div className="hr-modal-b">{children}</div>
                {foot && <footer>{foot}</footer>}
            </div>
        </div>
    );
}