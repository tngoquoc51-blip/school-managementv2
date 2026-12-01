// Đặt tại: frontend/src/modules/accountant/reports/ui.tsx
'use client';
import { ReactNode, useEffect } from 'react';

export type ToastMsg = { id: number; type: 'ok' | 'err' | 'info'; text: string };

export function Toasts({ items, onClose }: { items: ToastMsg[]; onClose: (id: number) => void }) {
    return (
        <div className="rp-toasts" aria-live="polite">
            {items.map((t) => <ToastItem key={t.id} t={t} onClose={onClose} />)}
        </div>
    );
}
function ToastItem({ t, onClose }: { t: ToastMsg; onClose: (id: number) => void }) {
    useEffect(() => { const h = setTimeout(() => onClose(t.id), 4200); return () => clearTimeout(h); }, [t.id, onClose]);
    return <div className={`rp-toast ${t.type}`} onClick={() => onClose(t.id)}><b>{t.type === 'ok' ? '✓' : t.type === 'err' ? '!' : 'i'}</b><span>{t.text}</span></div>;
}

export function Kpi({ label, value, sub, tone = 'sky', icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; icon?: string }) {
    return (
        <div className={`rp-kpi ${tone}`}>
            <div className="rp-kpi-ico">{icon}</div>
            <div><div className="rp-kpi-lbl">{label}</div><div className="rp-kpi-val">{value}</div>{sub && <div className="rp-kpi-sub">{sub}</div>}</div>
        </div>
    );
}

export function Progress({ value, tone }: { value: number; tone?: string }) {
    const v = Math.max(0, Math.min(100, value));
    const t = tone ?? (v >= 80 ? 'ok' : v >= 50 ? 'warn' : 'bad');
    return <div className="rp-prog"><div className={`rp-prog-in ${t}`} style={{ width: v + '%' }} /><span>{v.toFixed(1).replace(/\.0$/, '')}%</span></div>;
}

export const Badge = ({ c, children }: { c: string; children: ReactNode }) => <span className={`rp-badge ${c}`}>{children}</span>;

export function Card({ title, right, children, className = '' }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={`rp-card ${className}`}>
            {(title || right) && <header className="rp-card-h"><h3>{title}</h3><div>{right}</div></header>}
            {children}
        </section>
    );
}

export function Pager({ page, total, per, onPage }: { page: number; total: number; per: number; onPage: (p: number) => void }) {
    const pages = Math.max(Math.ceil(total / per), 1);
    return (
        <div className="rp-pager">
            <span>{total ? `${(page - 1) * per + 1}–${Math.min(page * per, total)} / ${total}` : '0 kết quả'}</span>
            <div>
                <button className="rp-btn sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Trước</button>
                <b>{page}/{pages}</b>
                <button className="rp-btn sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau ›</button>
            </div>
        </div>
    );
}

export function Modal({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
    return (
        <div className="rp-overlay" onMouseDown={onClose}>
            <div className="rp-modal" onMouseDown={(e) => e.stopPropagation()}>
                <header><h3>{title}</h3><button className="rp-x" onClick={onClose} aria-label="Đóng">×</button></header>
                <div className="rp-modal-b">{children}</div>
                {foot && <footer>{foot}</footer>}
            </div>
        </div>
    );
}

export const Skeleton = ({ rows = 4 }: { rows?: number }) => <div className="rp-skel">{Array.from({ length: rows }).map((_, i) => <div key={i} />)}</div>;