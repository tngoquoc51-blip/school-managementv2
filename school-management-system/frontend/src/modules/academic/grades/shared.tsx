'use client';

import { ReactNode, useEffect } from 'react';
import { Badge, Icon } from '../../admin/settings/ui';
import { LEVEL_KIND, sc, scoreCls } from './api';

export function Avatar({ name, size = 34 }: { name: string; size?: number }) {
    const parts = (name || '?').trim().split(/\s+/);
    const t = (parts[parts.length - 1]?.[0] || '?').toUpperCase();
    const hue = Array.from(name || '?').reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
    return <span className="gc-av" style={{ width: size, height: size, fontSize: size * 0.4, background: `linear-gradient(135deg,hsl(${hue} 65% 46%),hsl(${(hue + 40) % 360} 65% 36%))` }}>{t}</span>;
}

export function Person({ name, sub, onClick }: { name: string; sub?: string; onClick?: () => void }) {
    return <span className="gc-person" onClick={onClick} style={onClick ? { cursor: 'pointer' } : undefined}><Avatar name={name} /><span><b>{name}</b>{sub && <small>{sub}</small>}</span></span>;
}

export function LevelBadge({ level }: { level?: string | null }) {
    if (!level) return <span className="gc-pend">Chưa đủ điểm</span>;
    return <Badge kind={LEVEL_KIND[level] || ''}>{level}</Badge>;
}

export function Score({ v, assess }: { v?: number | null; assess?: string | null }) {
    if (assess) return <span className={`gc-sc pass ${assess === 'Đạt' ? 'good' : 'bad'}`}>{assess}</span>;
    if (v == null) return <span className="gc-sc nil">–</span>;
    return <span className={`gc-sc ${scoreCls(v)}`}>{sc(v)}</span>;
}

export function Dialog({ title, sub, onClose, children, footer, wide }: { title: string; sub?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
    useEffect(() => {
        const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', h);
        const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
        return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev; };
    }, [onClose]);
    return (
        <div className="gc-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className={`gc-dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
                <header><div className="grow"><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button className="st-btn ghost sm" onClick={onClose} aria-label="Đóng"><Icon name="x" /></button></header>
                <div className="body">{children}</div>
                {footer && <footer>{footer}</footer>}
            </div>
        </div>
    );
}

export function Stat({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; icon: string }) {
    return (
        <div className={`gc-stat ${tone || ''}`}>
            <span className="ic"><Icon name={icon} size={20} /></span>
            <div><small>{label}</small><b>{value}</b>{sub && <em>{sub}</em>}</div>
        </div>
    );
}

export function Pct({ v, warn = 60 }: { v: number; warn?: number }) {
    const tone = v >= 100 ? 'ok' : v >= warn ? 'mid' : 'low';
    return <span className={`gc-pct ${tone}`}><i style={{ width: `${Math.min(100, v)}%` }} /><b>{v}%</b></span>;
}