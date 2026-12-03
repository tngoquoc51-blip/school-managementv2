// Đặt tại: frontend/src/modules/student/subjects/ui.tsx
'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';

export type ToastMsg = { id: number; type: 'ok' | 'err' | 'info'; text: string };

export function useToasts() {
    const [items, setItems] = useState<ToastMsg[]>([]);
    const push = useCallback((type: ToastMsg['type'], text: string) => setItems((t) => [...t, { id: Date.now() + Math.random(), type, text }]), []);
    const close = useCallback((id: number) => setItems((t) => t.filter((x) => x.id !== id)), []);
    return { items, push, close };
}

function ToastItem({ t, onClose }: { t: ToastMsg; onClose: (id: number) => void }) {
    useEffect(() => { const h = setTimeout(() => onClose(t.id), 4500); return () => clearTimeout(h); }, [t.id, onClose]);
    return <div className={`sb-toast ${t.type}`} onClick={() => onClose(t.id)}><b>{t.type === 'ok' ? '✓' : t.type === 'err' ? '!' : 'i'}</b><span>{t.text}</span></div>;
}
export function Toasts({ items, onClose }: { items: ToastMsg[]; onClose: (id: number) => void }) {
    return <div className="sb-toasts" aria-live="polite">{items.map((t) => <ToastItem key={t.id} t={t} onClose={onClose} />)}</div>;
}

export const Skeleton = ({ rows = 4 }: { rows?: number }) => <div className="sb-skel" aria-busy="true">{Array.from({ length: rows }).map((_, i) => <div key={i} />)}</div>;

export function Card({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`sb-card ${className}`}>
            {(title || right) && <header><h3>{title}</h3><div>{right}</div></header>}
            {children}
        </section>
    );
}

export function Modal({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
    return (
        <div className="sb-modal-bg" onMouseDown={onClose}>
            <div className="sb-modal" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
                <h3>{title}</h3>{children}{foot && <footer>{foot}</footer>}
            </div>
        </div>
    );
}

/** Biểu đồ đường: điểm của bạn so với trung bình lớp qua các học kỳ. */
export function LineChart({ labels, series, height = 270 }: { labels: string[]; series: { name: string; color: string; values: (number | null)[]; dashed?: boolean }[]; height?: number }) {
    const W = 760, P = { l: 40, r: 22, t: 22, b: 36 };
    if (!labels.length) return <div className="sb-empty">Chưa có dữ liệu</div>;
    const step = labels.length > 1 ? (W - P.l - P.r) / (labels.length - 1) : 0;
    const x = (i: number) => P.l + (labels.length > 1 ? i * step : (W - P.l - P.r) / 2);
    const y = (v: number) => P.t + (height - P.t - P.b) * (1 - v / 10);
    return (
        <svg viewBox={`0 0 ${W} ${height}`} className="sb-svg" role="img" aria-label="Biểu đồ điểm qua các học kỳ">
            {[0, 2.5, 5, 6.5, 8, 10].map((g) => <g key={g}><line x1={P.l} x2={W - P.r} y1={y(g)} y2={y(g)} className="sb-grid-l" /><text x={P.l - 8} y={y(g) + 4} textAnchor="end" className="sb-ax">{g}</text></g>)}
            {labels.map((l, i) => <text key={l + i} x={x(i)} y={height - 12} textAnchor="middle" className="sb-ax">{l}</text>)}
            {series.map((s) => {
                const pts = s.values.map((v, i) => (v === null ? null : [x(i), y(v), v] as const));
                const path = pts.filter(Boolean).map((p, i) => `${i ? 'L' : 'M'}${p![0]},${p![1]}`).join(' ');
                return (
                    <g key={s.name}>
                        {path && <path d={path} fill="none" stroke={s.color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.dashed ? '7 6' : undefined} />}
                        {pts.map((p, i) => p && <g key={i}><circle cx={p[0]} cy={p[1]} r={5.5} fill="#fff" stroke={s.color} strokeWidth={3} /><title>{s.name}: {p[2]}</title>
                            {!s.dashed && <text x={p[0]} y={p[1] - 12} textAnchor="middle" className="sb-lbl">{p[2].toFixed(1)}</text>}</g>)}
                    </g>
                );
            })}
        </svg>
    );
}

/** Vòng tròn điểm trung bình */
export function Ring({ value, size = 96, color = '#fff', track = 'rgba(255,255,255,.25)' }: { value: number | null; size?: number; color?: string; track?: string }) {
    const r = size / 2 - 8, c = 2 * Math.PI * r, v = value === null ? 0 : Math.max(0, Math.min(10, value)) / 10;
    return (
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Điểm trung bình ${value ?? 'chưa có'}`}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={9} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={9} strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            <text x="50%" y="53%" textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.3} fontWeight={800} fill={color}>{value === null ? '—' : value.toFixed(1)}</text>
        </svg>
    );
}