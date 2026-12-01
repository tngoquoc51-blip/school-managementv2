'use client';

import { ReactNode, useEffect } from 'react';
import { Badge, Icon } from '../../admin/settings/ui';
import { Kind, ROLE, STATE } from './api';

export function Avatar({ name, role, size = 34 }: { name: string; role?: string; size?: number }) {
    const parts = (name || '?').trim().split(/\s+/);
    const t = (parts[parts.length - 1]?.[0] || '?').toUpperCase();
    const hue = Array.from(name || '?').reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
    return <span className="dg-av" title={role ? ROLE[role] || role : undefined} style={{ width: size, height: size, fontSize: size * 0.4, background: `linear-gradient(135deg,hsl(${hue} 70% 46%),hsl(${(hue + 40) % 360} 70% 38%))` }}>{t}</span>;
}

export function Person({ name, role, sub }: { name: string; role?: string; sub?: string }) {
    return <span className="dg-person"><Avatar name={name} role={role} /><span><b>{name}</b><small>{sub ?? (role ? ROLE[role] || role : '')}</small></span></span>;
}

export function StateBadge({ state }: { state: string }) {
    const [l, k] = STATE[state] || [state, '' as Kind];
    return <Badge kind={k}>{l}</Badge>;
}

export function Flow({ a, b }: { a: any; b: any }) {
    return <span className="dg-flow"><Person name={a.delegator_name} role={a.delegator_role} /><span className="arr"><Icon name="send" size={14} /></span><Person name={b.delegate_name} role={b.delegate_role} /></span>;
}

export function Scope({ d, types }: { d: any; types: any[] }) {
    if (d.scope_mode === 'all') return <span className="dg-chip all">Toàn bộ phê duyệt</span>;
    const nm = (c: string) => types.find((t) => t.code === c)?.name || c;
    const list: string[] = d.scopes || [];
    return <span className="dg-chips">{list.slice(0, 2).map((c) => <span key={c} className="dg-chip">{nm(c)}</span>)}{list.length > 2 && <span className="dg-chip more" title={list.slice(2).map(nm).join(', ')}>+{list.length - 2}</span>}</span>;
}

export function Progress({ d }: { d: any }) {
    if (d.state !== 'active') return null;
    const used = Math.min(100, Math.max(0, Math.round(((d.days_total - d.days_left - 1 + 1) / d.days_total) * 100)));
    return <span className="dg-prog" title={`Còn ${d.days_left} ngày`}><i style={{ width: `${used}%` }} /></span>;
}

export function Dialog({ title, sub, onClose, children, footer, wide }: { title: string; sub?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
    useEffect(() => {
        const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', h);
        const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
        return () => { window.removeEventListener('keydown', h); document.body.style.overflow = prev; };
    }, [onClose]);
    return (
        <div className="dg-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className={`dg-dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
                <header><div className="grow"><h3>{title}</h3>{sub && <p>{sub}</p>}</div><button className="st-btn ghost sm" onClick={onClose} aria-label="Đóng"><Icon name="x" /></button></header>
                <div className="body">{children}</div>
                {footer && <footer>{footer}</footer>}
            </div>
        </div>
    );
}

export function Stat({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; icon: string }) {
    return (
        <div className={`dg-stat ${tone || ''}`}>
            <span className="ic"><Icon name={icon} size={20} /></span>
            <div><small>{label}</small><b>{value}</b>{sub && <em>{sub}</em>}</div>
        </div>
    );
}