'use client';

import type { ReactNode } from 'react';
import type { LevelKey } from '@/modules/homeroom/progress/types';
import { LV, f1, scTone } from '@/modules/homeroom/progress/util';

export function Kpi({ label, value, note, onClick, accent, tone }: { label: string; value: ReactNode; note?: ReactNode; onClick?: () => void; accent?: boolean; tone?: string }) {
    const Tag: any = onClick ? 'button' : 'div';
    return (
        <Tag className={`kpi${onClick ? ' click' : ''}${accent ? ' accent' : ''}`} onClick={onClick}>
            <div className="lbl">{label}</div>
            <div className="val" style={tone === 'bad' ? { color: 'var(--bad)' } : tone === 'good' ? { color: 'var(--good)' } : undefined}>{value}</div>
            {note !== undefined && <div className="sub">{note}</div>}
        </Tag>
    );
}

export function LevelChip({ level }: { level: LevelKey | null | undefined }) {
    if (!level) return <span className="pt-lv mut">Chưa có</span>;
    return <span className={`pt-lv ${LV[level].tone}`}>{LV[level].l}</span>;
}

export function Score({ v, d = 1 }: { v: number | null | undefined; d?: number }) {
    if (v === null || v === undefined) return <span className="muted">—</span>;
    return <span className={`pt-sc ${scTone(v)}`}>{f1(v, d)}</span>;
}

export function Bar({ pct, tone = '' }: { pct: number | null | undefined; tone?: string }) {
    return <div className={`ll-bar ${tone}`} style={{ minWidth: 80 }}><i style={{ width: `${Math.max(0, Math.min(100, pct ?? 0))}%` }} /></div>;
}