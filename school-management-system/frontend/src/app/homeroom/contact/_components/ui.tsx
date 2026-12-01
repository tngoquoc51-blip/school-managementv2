'use client';
import React, { useEffect } from 'react';
import { hueOf } from '@/lib/hr-contact';

export function Card({ title, sub, right, children, flush, className = '' }: { title?: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; flush?: boolean; className?: string }) {
    return (
        <section className={`hc-card ${className}`}>
            {(title || right) && <header><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{right && <div className="r">{right}</div>}</header>}
            <div className={flush ? 'b flush' : 'b'}>{children}</div>
        </section>
    );
}
export const Chip = ({ tone = 'gray', children, title }: { tone?: 'ok' | 'warn' | 'bad' | 'info' | 'gray' | 'teal'; children: React.ReactNode; title?: string }) => <span className={`hc-chip ${tone}`} title={title}>{children}</span>;
export const Empty = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => <div className="hc-empty"><p>{children}</p>{action}</div>;
export const Skel = ({ h = 14, w = '100%' }: { h?: number; w?: number | string }) => <span className="hc-skel" style={{ height: h, width: w }} />;
export function PageLoading() { return <div className="hc-loading"><div className="hc-kpis">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="hc-kpi"><Skel h={11} w="55%" /><Skel h={28} w="70%" /><Skel h={10} w="45%" /></div>)}</div><div className="hc-card"><div className="b"><Skel h={160} /></div></div></div>; }
export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) { return <div className="hc-error" role="alert"><b>Không tải được dữ liệu</b><p>{msg}</p>{retry && <button className="hc-btn" onClick={retry}>Thử lại</button>}</div>; }
export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
    const p = name.trim().split(/\s+/); const h = hueOf(name);
    return <span className="hc-av" style={{ width: size, height: size, background: `hsl(${h} 70% 92%)`, color: `hsl(${h} 55% 30%)`, fontSize: size * 0.4 }}>{(p[p.length - 1]?.[0] || '?').toUpperCase()}</span>;
}
export function Kpi({ label, value, note, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: 'ok' | 'warn' | 'bad' }) {
    return <div className={`hc-kpi ${tone || ''}`}><span className="l">{label}</span><span className="v">{value}</span><span className="n">{note}</span></div>;
}
export function Modal({ title, onClose, children, foot, wide }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
    return (
        <div className="hc-modal-root" role="dialog" aria-modal="true" aria-label={title}>
            <div className="hc-scrim" onClick={onClose} />
            <div className={`hc-modal ${wide ? 'wide' : ''}`}><header><h2>{title}</h2><button className="hc-x" onClick={onClose} aria-label="Đóng">×</button></header><div className="mb">{children}</div>{foot && <footer>{foot}</footer>}</div>
        </div>
    );
}
export function Drawer({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
    return <div className="hc-modal-root" role="dialog" aria-modal="true"><div className="hc-scrim" onClick={onClose} /><aside className="hc-drawer"><header><h2>{title}</h2><button className="hc-x" onClick={onClose} aria-label="Đóng">×</button></header><div className="db">{children}</div></aside></div>;
}
export const Field = ({ label, hint, children, full }: { label: string; hint?: string; children: React.ReactNode; full?: boolean }) => <label className={`hc-field ${full ? 'full' : ''}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; badge?: number }[] }) {
    return <div className="hc-tabs" role="tablist">{items.map((i) => <button key={i.id} role="tab" aria-selected={value === i.id} className={value === i.id ? 'on' : ''} onClick={() => onChange(i.id)}>{i.label}{i.badge ? <em>{i.badge}</em> : null}</button>)}</div>;
}
export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
    return <div className="hc-pager"><span>{total} bản ghi{pages > 1 ? ` · Trang ${page}/${pages}` : ''}</span>{pages > 1 && <div><button className="hc-btn ghost sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹</button><button className="hc-btn ghost sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>›</button></div>}</div>;
}
export function Bars({ items, color = 'var(--hc-teal)' }: { items: { label: string; value: number; color?: string }[]; color?: string }) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return <ul className="hc-bars">{items.map((i) => <li key={i.label}><span>{i.label}</span><span className="t"><span style={{ width: `${(i.value / max) * 100}%`, background: i.color || color }} /></span><b>{i.value}</b></li>)}</ul>;
}
export function Columns({ items, height = 110 }: { items: { label: string; value: number }[]; height?: number }) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return <div className="hc-cols" style={{ height }}>{items.map((i, k) => <div key={k} title={`${i.label}: ${i.value}`}><span style={{ height: `${Math.max(i.value ? 6 : 2, (i.value / max) * 100)}%`, opacity: i.value ? 1 : .35 }} /><small>{i.label}</small></div>)}</div>;
}