'use client';

import { ReactNode, useEffect, useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Icon } from '../../logs/components/Icons';

const EXTRA: Record<string, ReactNode> = {
    plus: <path d="M12 5v14M5 12h14" />,
    edit: <path d="M4 20h4l10.5-10.5a2.1 2.1 0 00-3-3L5 17v3zM13.5 7.5l3 3" />,
    trophy: <><path d="M8 4h8v5a4 4 0 01-8 0V4z" /><path d="M8 6H5a3 3 0 003.5 4M16 6h3a3 3 0 01-3.5 4M12 13v4M8.5 20h7M10 17h4" /></>,
    print: <><path d="M7 9V3h10v6" /><path d="M7 18H4v-7h16v7h-3" /><path d="M7 14h10v7H7z" /></>,
    play: <path d="M7 4.5l12 7.5-12 7.5v-15z" />,
    flag: <path d="M5 21V4M5 4h11l-2 4 2 4H5" />,
    sync: <path d="M4 12a8 8 0 0113.7-5.6M20 4v4h-4M20 12a8 8 0 01-13.7 5.6M4 20v-4h4" />,
    up: <path d="M6 15l6-6 6 6" />,
};
export function Ic({ name, size = 18 }: { name: string; size?: number }) {
    if (EXTRA[name]) {
        return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{EXTRA[name]}</svg>;
    }
    return <Icon name={name} size={size} />;
}

export const Tone = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`${c.tag} ${c['c_' + tone]}`}>{children}</span>;

export const Avatar = ({ name, big }: { name: string; big?: boolean }) => <div className={big ? c.avatarLg : c.avatarSm}>{name.slice(0, 4)}</div>;

export const RankNo = ({ n }: { n: number }) => <div className={`${c.rankNo} ${n <= 3 ? c['r' + n] : ''}`}>{n}</div>;

export const PtsChip = ({ v, text }: { v: number; text: string }) => <span className={`${c.ptsChip} ${c[v > 0 ? 'c_ok' : v < 0 ? 'c_crit' : 'c_muted']}`}>{text}</span>;

export function Meter({ value, max = 100 }: { value: number; max?: number }) {
    return <div className={c.meter}><i style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></div>;
}

export function Dialog({ title, width = 620, onClose, children, footer, busy }: { title: string; width?: number; onClose: () => void; children: ReactNode; footer?: ReactNode; busy?: boolean }) {
    useEffect(() => {
        const h = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !busy) onClose(); };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    }, [onClose, busy]);
    return (
        <>
            <div className={s.overlay} onClick={() => !busy && onClose()} style={{ zIndex: 70 }} />
            <div className={c.dlg} style={{ ['--w' as any]: width + 'px' }} role="dialog" aria-modal="true" aria-label={title}>
                <div className={c.dlgHead}><h3>{title}</h3><button className={s.iconBtn} onClick={onClose} aria-label="Đóng"><Icon name="x" /></button></div>
                <div className={c.dlgBody}>{children}</div>
                {footer && <div className={c.dlgFoot}>{footer}</div>}
            </div>
        </>
    );
}

export function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: ReactNode }) {
    return (
        <div>
            <label className={`${c.lbl} ${required ? c.req : ''}`}>{label}</label>
            {children}
            {hint && <div className={c.hint}>{hint}</div>}
        </div>
    );
}

export function StatTabs({ items, value, onChange }: { items: [string, string, number | undefined][]; value: string; onChange: (v: string) => void }) {
    return (
        <div className={c.statTabs}>
            {items.map(([k, l, n]) => <button key={k} className={`${c.statTab} ${value === k ? c.on : ''}`} onClick={() => onChange(k)}>{l}<b>{n ?? 0}</b></button>)}
        </div>
    );
}

export function useDebounced<T>(v: T, ms = 350) {
    const [d, setD] = useState(v);
    useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
    return d;
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
    return <div className={s.search}><Icon name="search" size={16} /><input className={s.field} value={value} onChange={(x) => onChange(x.target.value)} placeholder={placeholder} /></div>;
}

export function errText(e: unknown): string {
    const x = e as { response?: { data?: { message?: string } }; message?: string };
    return x?.response?.data?.message || (x?.message === 'Network Error' ? 'Không kết nối được máy chủ API.' : x?.message) || 'Có lỗi xảy ra';
}