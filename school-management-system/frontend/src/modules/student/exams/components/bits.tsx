'use client';

import s from '../hs.module.css';
import { Chip } from '../ui';
import { KIND_LABEL, STATUS_LABEL, STATUS_TONE } from '../format';
import type { ItemStatus, PeriodKind } from '../types';

export function StatusChip({ status }: { status: ItemStatus }) {
    return <Chip tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Chip>;
}
export function KindTag({ kind }: { kind: PeriodKind }) {
    return <span className={`${s.kindTag} ${s['k_' + kind]}`}>{KIND_LABEL[kind]}</span>;
}
/** Vòng tròn phần trăm. */
export function Ring({ pct, size = 84, label }: { pct: number; size?: number; label?: string }) {
    const r = (size - 12) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, pct));
    return (
        <div className={s.ring} style={{ width: size, height: size }} role="img" aria-label={`${label || 'Tiến độ'} ${v}%`}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={size / 2} cy={size / 2} r={r} className={s.ringBg} />
                <circle cx={size / 2} cy={size / 2} r={r} className={s.ringFg} strokeDasharray={`${(c * v) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
            </svg>
            <b>{v}%</b>
        </div>
    );
}
export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
    return (
        <button type="button" className={`${s.toggle} ${on ? s.toggleOn : ''}`} role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}>
            <i /><span>{label}</span>
        </button>
    );
}