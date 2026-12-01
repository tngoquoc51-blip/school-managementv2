'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

/* ---------- Biểu tượng (SVG nội tuyến, không cần thư viện) ---------- */
const P: Record<string, string> = {
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
    clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 6v6l4 2',
    key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3',
    lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4',
    unlock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.5-2',
    save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8',
    undo: 'M3 7v6h6M3 13a9 9 0 1 0 3-7.7L3 8',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
    check: 'M20 6L9 17l-5-5', x: 'M18 6L6 18M6 6l12 12',
    alert: 'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 16v-4M12 8h.01',
    book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM4 19.5V22h16',
    star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3L5.8 21l1.2-6.8-5-4.9 6.9-1z',
    home: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10',
    history: 'M3 3v5h5M3.05 13A9 9 0 1 0 6 5.3L3 8M12 7v5l4 2',
    send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
    chart: 'M18 20V10M12 20V4M6 20v-6',
    chevron: 'M9 18l6-6-6-6', refresh: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
    filter: 'M22 3H2l8 9.5V19l4 2v-8.5z',
};
export type IcName = keyof typeof P;
export function Ic({ n, s = 18, w = 2 }: { n: IcName; s?: number; w?: number }) {
    return (
        <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={P[n]} />
        </svg>
    );
}

/* ---------- Tiện ích ---------- */
export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export const fmt1 = (v: number | null | undefined) => (v === null || v === undefined ? '–' : (Math.round(v * 10) / 10).toFixed(1));
export const fmt2 = (v: number | null | undefined) => (v === null || v === undefined ? '–' : (Math.round(v * 100) / 100).toFixed(2));
export function bandOf(v: number | null | undefined): 'excellent' | 'good' | 'average' | 'weak' | 'poor' | 'none' {
    if (v === null || v === undefined) return 'none';
    return v >= 8 ? 'excellent' : v >= 6.5 ? 'good' : v >= 5 ? 'average' : v >= 3.5 ? 'weak' : 'poor';
}
export const BAND_LABEL: Record<string, string> = { excellent: 'Giỏi', good: 'Khá', average: 'Trung bình', weak: 'Yếu', poor: 'Kém', none: '–' };
export const BAND_COLOR: Record<string, string> = { excellent: '#0e9f6e', good: '#1769e0', average: '#e59a0b', weak: '#f06a1a', poor: '#e0394a' };
export function dt(s: string | null | undefined) {
    if (!s) return '–';
    const d = new Date(s.replace(' ', 'T'));
    return isNaN(+d) ? s : d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function ago(s: string | null | undefined) {
    if (!s) return 'chưa có';
    const m = Math.round((Date.now() - +new Date(s.replace(' ', 'T'))) / 60000);
    if (isNaN(m)) return s;
    if (m < 1) return 'vừa xong'; if (m < 60) return `${m} phút trước`;
    if (m < 1440) return `${Math.round(m / 60)} giờ trước`; return `${Math.round(m / 1440)} ngày trước`;
}
export function downloadCsv(name: string, rows: (string | number | null)[][]) {
    const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const blob = new Blob(['\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- Thông báo (toast) ---------- */
type T = { id: number; kind: 'ok' | 'err' | 'warn' | 'info'; title: string; text?: string };
const ToastCtx = createContext<(kind: T['kind'], title: string, text?: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
    const [list, setList] = useState<T[]>([]);
    const seq = useRef(0);
    const push = useCallback((kind: T['kind'], title: string, text?: string) => {
        const id = ++seq.current;
        setList((l) => [...l.slice(-3), { id, kind, title, text }]);
        setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), kind === 'err' ? 7000 : 4200);
    }, []);
    return (
        <ToastCtx.Provider value={push}>
            {children}
            <div className="gr-toasts" role="status" aria-live="polite">
                {list.map((t) => (
                    <div key={t.id} className={cx('gr-toast', t.kind)}>
                        <Ic n={t.kind === 'ok' ? 'check' : t.kind === 'info' ? 'info' : 'alert'} />
                        <div><b>{t.title}</b>{t.text}</div>
                    </div>
                ))}
            </div>
        </ToastCtx.Provider>
    );
}

/* ---------- Hộp thoại / ngăn kéo ---------- */
export function Modal({ title, icon, onClose, children, footer }: { title: string; icon?: IcName; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
    useEffect(() => {
        const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
    }, [onClose]);
    return (
        <div className="gr-ov center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="gr-modal" role="dialog" aria-modal="true" aria-label={title}>
                <div className="gr-modal-h">{icon && <Ic n={icon} />}{title}<button className="gr-x" onClick={onClose} aria-label="Đóng"><Ic n="x" s={16} /></button></div>
                <div className="gr-modal-b">{children}</div>
                {footer && <div className="gr-modal-f">{footer}</div>}
            </div>
        </div>
    );
}
export function Drawer({ onClose, header, children }: { onClose: () => void; header: ReactNode; children: ReactNode }) {
    useEffect(() => {
        const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
    }, [onClose]);
    return (
        <div className="gr-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <aside className="gr-drawer" role="dialog" aria-modal="true">
                <div className="gr-drawer-h">{header}<button className="gr-x" onClick={onClose} aria-label="Đóng"><Ic n="x" s={16} /></button></div>
                <div className="gr-drawer-b">{children}</div>
            </aside>
        </div>
    );
}

export function Skeleton({ h = 120, n = 1 }: { h?: number; n?: number }) {
    return <>{Array.from({ length: n }).map((_, i) => <div key={i} className="gr-sk" style={{ height: h }} />)}</>;
}
export function Empty({ icon = 'book', title, text, action }: { icon?: IcName; title: string; text?: string; action?: ReactNode }) {
    return <div className="gr-empty"><div className="ic"><Ic n={icon} s={28} /></div><b style={{ color: 'var(--ink)', fontSize: 15 }}>{title}</b>{text && <span style={{ maxWidth: 420 }}>{text}</span>}{action}</div>;
}
export function Ring({ percent, size = 92, color = '#1769e0' }: { percent: number; size?: number; color?: string }) {
    const r = size / 2 - 8, c = 2 * Math.PI * r;
    return (
        <div className="gr-ring" style={{ width: size, height: size }}>
            <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e3ecf6" strokeWidth={9} />
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={9} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(percent, 100) / 100)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
            </svg>
            <b>{percent}%</b>
        </div>
    );
}
export function Dist({ dist, total }: { dist: Record<string, number>; total: number }) {
    const order = ['excellent', 'good', 'average', 'weak', 'poor'];
    return (
        <div className="gr-dist" title="Phân bố học lực">
            {order.map((k) => dist[k] ? <i key={k} style={{ width: `${(dist[k] / Math.max(total, 1)) * 100}%`, background: BAND_COLOR[k] }} title={`${BAND_LABEL[k]}: ${dist[k]}`} /> : null)}
        </div>
    );
}