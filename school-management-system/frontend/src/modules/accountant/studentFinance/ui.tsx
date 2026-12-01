'use client';
// Đặt tại: frontend/src/modules/accountant/studentFinance/ui.tsx
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ACCOUNTANT_NAV, InvoiceState } from './types';

const PAGE_ICON: [string, string][] = [
    ['/accountant/students/reminders', '🔔'], ['/accountant/students/payments', '💳'], ['/accountant/students', '🎓'], ['/accountant/invoices', '🧾'],
];

/** Đầu trang dạng hero: biểu tượng + tiêu đề + menu nhỏ các trang của module (sidebar vẫn là menu chính). */
export function TopBar({ title, sub, back }: { title: string; sub?: string; back?: { href: string; label: string } }) {
    const path = usePathname();
    const active = [...ACCOUNTANT_NAV]
        .filter((n) => path === n.href || path.startsWith(n.href + '/'))
        .sort((a, b) => b.href.length - a.href.length)[0]?.href;
    const icon = PAGE_ICON.find(([p]) => path === p || path.startsWith(p + '/'))?.[1] ?? '🧾';
    return (
        <div className="sf-head">
            <div className="sf-head-l">
                {back && <Link href={back.href} className="sf-back" title={back.label}>←</Link>}
                <div className="sf-head-ic">{icon}</div>
                <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
            </div>
            <nav className="sf-seg">
                {ACCOUNTANT_NAV.map((n) => <Link key={n.href} href={n.href} className={n.href === active ? 'on' : ''}>{n.label}</Link>)}
            </nav>
        </div>
    );
}

/** Trang in: tách khỏi khung cổng Kế toán (menu, thanh trên) cả trên màn hình lẫn khi in. */
export function PrintPortal({ children }: { children: ReactNode }) {
    const [el, setEl] = useState<HTMLElement | null>(null);
    useEffect(() => {
        const d = document.createElement('div');
        d.id = 'pr-portal';
        document.body.appendChild(d);
        setEl(d);
        return () => { document.body.removeChild(d); };
    }, []);
    return el ? createPortal(children, el) : null;
}

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
    useEffect(() => {
        const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    }, [onClose]);
    return (
        <div className="sf-ov" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
            <div className="sf-modal" role="dialog" aria-modal="true">
                <header><h3>{title}</h3><button onClick={onClose} aria-label="Đóng">×</button></header>
                <div className="bd">{children}</div>
                {footer && <footer>{footer}</footer>}
            </div>
        </div>
    );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
    <div className="sf-f"><label>{label}</label>{children}</div>
);

export const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();

export const Avatar = ({ name, lg }: { name: string; lg?: boolean }) => <div className={`sf-av${lg ? ' lg' : ''}`}>{initials(name)}</div>;

export const Badge = ({ kind, children }: { kind: 'ok' | 'warn' | 'bad' | 'info' | 'mut'; children: ReactNode }) => (
    <span className={`sf-badge ${kind}`}>{children}</span>
);

export const INVOICE_STATE: Record<InvoiceState, { kind: 'ok' | 'warn' | 'bad' | 'info' | 'mut'; label: string }> = {
    paid: { kind: 'ok', label: 'Đã thanh toán' }, partial: { kind: 'info', label: 'Thanh toán một phần' },
    unpaid: { kind: 'warn', label: 'Chưa thanh toán' }, overdue: { kind: 'bad', label: 'Quá hạn' }, cancelled: { kind: 'mut', label: 'Đã hủy' },
};

export function Progress({ paid, billed }: { paid: number; billed: number }) {
    const pct = billed > 0 ? Math.min(100, Math.round((paid / billed) * 100)) : 0;
    return <div title={`${pct}%`} className={`sf-prog ${pct >= 100 ? 'ok' : pct < 40 ? 'bad' : ''}`}><i style={{ width: pct + '%' }} /></div>;
}