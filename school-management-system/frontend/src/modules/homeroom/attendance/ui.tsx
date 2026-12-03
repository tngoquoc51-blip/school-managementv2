'use client';

import type { ReactNode } from 'react';
import { Icon as BaseIcon, type IconName as BaseName } from '../students/ui';
import a from './attendance.module.css';
import type { Tone } from './format';

/* Bổ sung vài icon mà bộ icon chung chưa có */
const X = {
    lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
    unlock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>,
    gear: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
    history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
    folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
} as const;

export type IconName = BaseName | keyof typeof X;

export function Ico({ name, size = 18 }: { name: IconName; size?: number }) {
    if (name in X) {
        return (
            <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {X[name as keyof typeof X]}
            </svg>
        );
    }
    return <BaseIcon name={name as BaseName} size={size} />;
}

export function StatCard({ icon, tone, value, label, onClick, active }: {
    icon: IconName; tone: Tone; value: ReactNode; label: string; onClick?: () => void; active?: boolean;
}) {
    const inner = (
        <>
            <span className={`${a.statIcon} ${a['t_' + tone]}`}><Ico name={icon} size={20} /></span>
            <span className={a.statBody}><b>{value}</b><span>{label}</span></span>
        </>
    );
    return onClick
        ? <button type="button" className={`${a.stat} ${active ? a.statOn : ''}`} onClick={onClick}>{inner}</button>
        : <div className={a.stat}>{inner}</div>;
}

export function Tag({ tone, icon, children }: { tone: Tone; icon?: IconName; children: ReactNode }) {
    return <span className={`${a.tag} ${a['t_' + tone]}`}>{icon && <Ico name={icon} size={11} />}{children}</span>;
}

/** Thanh tỷ lệ chuyên cần */
export function RateBar({ value }: { value: number | null | undefined }) {
    if (value === null || value === undefined) return <span className={a.dim}>—</span>;
    const c = value >= 95 ? 'pg_ok' : value >= 90 ? 'pg_warn' : 'pg_bad';
    return (
        <div className={a.rateBar}>
            <div className={a.progress}><i className={a[c]} style={{ width: `${Math.max(2, value)}%` }} /></div>
            <b>{value}%</b>
        </div>
    );
}