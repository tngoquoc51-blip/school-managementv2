'use client';
import { useEffect, type ReactNode } from 'react';

export const fmtDate = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '');
export const fmtTime = (s?: string | null) => (s ? s.slice(11, 16) : '');
export const dow = (iso: string) => ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(iso + 'T00:00:00').getDay()];

export function Skeleton({ h = 90 }: { h?: number }) { return <div className="td-skel" style={{ height: h }} />; }

export function Card({ title, sub, action, children, className = '' }: { title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`td-card ${className}`}>
            <header className="td-card-h">
                <div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>
                {action}
            </header>
            {children}
        </section>
    );
}

export function Empty({ text }: { text: string }) { return <div className="td-empty">{text}</div>; }

export function Ring({ value, size = 54, color = 'var(--td-sky)' }: { value: number | null; size?: number; color?: string }) {
    const v = Math.max(0, Math.min(100, value ?? 0)), r = (size - 8) / 2, c = 2 * Math.PI * r;
    return (
        <svg width={size} height={size} className="td-ring" role="img" aria-label={value == null ? 'Chưa có dữ liệu' : `${v}%`}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--td-line)" strokeWidth="6" />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={`${(v / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="td-ring-t">{value == null ? '–' : Math.round(v) + '%'}</text>
        </svg>
    );
}

export function Progress({ value, color }: { value: number | null; color?: string }) {
    return <div className="td-prog"><i style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%`, background: color }} /></div>;
}

export function Toasts({ items, onClose }: { items: { id: number; type: 'ok' | 'err'; text: string }[]; onClose: (id: number) => void }) {
    useEffect(() => {
        const t = items.map((i) => setTimeout(() => onClose(i.id), 3800));
        return () => t.forEach(clearTimeout);
    }, [items, onClose]);
    return (
        <div className="td-toasts" aria-live="polite">
            {items.map((i) => <div key={i.id} className={`td-toast ${i.type}`} onClick={() => onClose(i.id)}>{i.text}</div>)}
        </div>
    );
}