'use client';

import React, { useEffect } from 'react';
import { LEVEL_COLOR, CONDUCT_COLOR } from '../_lib/api';

export function Card({ title, sub, actions, children, className = '', flush = false }: { title?: React.ReactNode; sub?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; flush?: boolean }) {
    return (
        <section className={`dx-card ${className}`}>
            {(title || actions) && <header className="dx-card-h"><div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>{actions && <div className="dx-card-a">{actions}</div>}</header>}
            <div className={flush ? 'dx-card-b flush' : 'dx-card-b'}>{children}</div>
        </section>
    );
}

export function Pill({ tone = 'gray', children, title }: { tone?: 'ok' | 'warn' | 'bad' | 'info' | 'gray' | 'violet'; children: React.ReactNode; title?: string }) {
    return <span className={`dx-pill ${tone}`} title={title}>{children}</span>;
}

export function LevelPill({ v, conduct }: { v?: string | null; conduct?: boolean }) {
    if (!v) return <span className="dx-muted">—</span>;
    const col = (conduct ? CONDUCT_COLOR : LEVEL_COLOR)[v] || '#64748b';
    return <span className="dx-lv" style={{ ['--c' as any]: col }}>{v}</span>;
}

export function Skeleton({ h = 16, w = '100%', r = 8 }: { h?: number; w?: number | string; r?: number }) {
    return <span className="dx-skel" style={{ height: h, width: w, borderRadius: r }} />;
}

export function PageSkeleton({ rows = 3 }: { rows?: number }) {
    return (
        <div className="dx-loading" aria-busy="true">
            <div className="dx-kpis">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="dx-kpi"><Skeleton h={12} w="60%" /><Skeleton h={30} w="80%" /><Skeleton h={10} w="50%" /></div>)}</div>
            {Array.from({ length: rows }).map((_, i) => <div key={i} className="dx-card"><div className="dx-card-b"><Skeleton h={14} w="30%" /><div style={{ height: 12 }} /><Skeleton h={120} r={12} /></div></div>)}
        </div>
    );
}

export function ErrorBox({ msg, retry }: { msg: string; retry?: () => void }) {
    return (
        <div className="dx-error" role="alert">
            <b>Không tải được dữ liệu</b><p>{msg}</p>
            {retry && <button className="dx-btn" onClick={retry}>Thử lại</button>}
        </div>
    );
}

export function Empty({ children }: { children: React.ReactNode }) { return <div className="dx-empty">{children}</div>; }

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
    if (pages <= 1) return <div className="dx-pager"><span>{total.toLocaleString('vi-VN')} kết quả</span></div>;
    return (
        <div className="dx-pager">
            <span>{total.toLocaleString('vi-VN')} kết quả · Trang {page}/{pages}</span>
            <div><button className="dx-btn ghost" disabled={page <= 1} onClick={() => onPage(1)}>«</button>
                <button className="dx-btn ghost" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹</button>
                <button className="dx-btn ghost" disabled={page >= pages} onClick={() => onPage(page + 1)}>›</button>
                <button className="dx-btn ghost" disabled={page >= pages} onClick={() => onPage(pages)}>»</button></div>
        </div>
    );
}

export function Drawer({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
    useEffect(() => {
        if (!open) return;
        const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
    }, [open, onClose]);
    if (!open) return null;
    return (
        <div className="dx-drawer-root" role="dialog" aria-modal="true">
            <div className="dx-scrim" onClick={onClose} />
            <aside className={`dx-drawer ${wide ? 'wide' : ''}`}>
                <header><h2>{title}</h2><button className="dx-x" onClick={onClose} aria-label="Đóng">×</button></header>
                <div className="dx-drawer-b">{children}</div>
            </aside>
        </div>
    );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string; badge?: number }[] }) {
    return (
        <div className="dx-tabs" role="tablist">
            {items.map((i) => <button key={i.id} role="tab" aria-selected={value === i.id} className={value === i.id ? 'on' : ''} onClick={() => onChange(i.id)}>{i.label}{i.badge ? <em>{i.badge}</em> : null}</button>)}
        </div>
    );
}

export function Head({ title, desc, right, back }: { title: string; desc?: string; right?: React.ReactNode; back?: { href: string; label: string } }) {
    return (
        <div className="dx-head">
            <div>{back && <a className="dx-back" href={back.href}>← {back.label}</a>}<h1>{title}</h1>{desc && <p>{desc}</p>}</div>
            {right && <div className="dx-head-r">{right}</div>}
        </div>
    );
}

export function Kpi({ label, value, unit, note, tone, spark }: { label: string; value: React.ReactNode; unit?: string; note?: React.ReactNode; tone?: 'ok' | 'warn' | 'bad'; spark?: React.ReactNode }) {
    return (
        <div className={`dx-kpi ${tone || ''}`}>
            <span className="l">{label}</span>
            <span className="v">{value}{unit && <small>{unit}</small>}</span>
            <span className="n">{note}</span>
            {spark && <span className="s">{spark}</span>}
        </div>
    );
}

export function Initials({ name }: { name: string }) {
    const p = (name || '?').trim().split(/\s+/); const t = (p[p.length - 1]?.[0] || '?') + (p.length > 1 ? '' : '');
    return <span className="dx-av">{t.toUpperCase()}</span>;
}