'use client';

import type { ReactNode } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { Badge } from '@/modules/admin/categories/components/ui';
import s from '../cashbook.module.css';
import { vnd } from '../format';
import type { Account, Direction, VoucherStatus } from '../types';
import CIcon from './CIcon';

export const ACCOUNT_ICON: Record<string, string> = { cash: 'cash', bank: 'bank', ewallet: 'wallet2' };
export const STATUS_TONE: Record<VoucherStatus, 'neutral' | 'warning' | 'success' | 'danger'> = { draft: 'neutral', pending: 'warning', approved: 'success', rejected: 'danger', void: 'neutral' };
export const STATUS_LABEL: Record<VoucherStatus, string> = { draft: 'Bản nháp', pending: 'Chờ duyệt', approved: 'Đã ghi sổ', rejected: 'Từ chối', void: 'Đã hủy' };

export function Money({ v, dir, plus }: { v: number; dir?: 'in' | 'out' | 'neutral'; plus?: boolean }) {
    const cls = dir === 'in' ? s.in : dir === 'out' ? s.out : s.neutral;
    const sign = plus ? (dir === 'in' ? '+' : dir === 'out' ? '−' : '') : '';
    return <span className={`${s.money} ${cls}`}>{sign}{vnd(v)}</span>;
}

export function DirPill({ d }: { d: Direction | 'in' | 'out' }) {
    if (d === 'in') return <span className={`${s.pill} ${s.pillIn}`}><CIcon name="arrowIn" size={14} /> Thu</span>;
    if (d === 'out') return <span className={`${s.pill} ${s.pillOut}`}><CIcon name="arrowOut" size={14} /> Chi</span>;
    return <span className={`${s.pill} ${s.pillTr}`}><CIcon name="swap" size={14} /> Chuyển quỹ</span>;
}

export function StatusBadge({ st }: { st: VoucherStatus }) {
    return <Badge tone={STATUS_TONE[st]} dot>{STATUS_LABEL[st]}</Badge>;
}

export function Card({ title, icon, right, children }: { title: string; icon?: string; right?: ReactNode; children: ReactNode }) {
    return <section className={s.card}><h3>{icon && <CIcon name={icon} />}{title}{right && <em>{right}</em>}</h3>{children}</section>;
}

export function AccountSelect({ accounts, value, onChange, all, exclude, id }: { accounts: Account[]; value: number | ''; onChange: (v: number | '') => void; all?: string; exclude?: number; id?: string }) {
    return (
        <select id={id} className={c.select} value={value} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')}>
            {all !== undefined && <option value="">{all}</option>}
            {accounts.filter((a) => a.is_active && a.id !== exclude).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
    );
}

export function RateBar({ value, color = '#0b6aa2' }: { value: number; color?: string }) {
    return <div className={s.rate}><i style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} /></div>;
}

export function FlowChart({ data }: { data: { date: string; in: number; out: number }[] }) {
    const max = Math.max(1, ...data.flatMap((d) => [d.in, d.out]));
    return (
        <>
            <div className={s.flow} role="img" aria-label="Thu chi 30 ngày">
                {data.map((d, i) => (
                    <div key={d.date} className={s.flowCol} title={`${d.date.split('-').reverse().slice(0, 2).join('/')}: thu ${vnd(d.in)} · chi ${vnd(d.out)}`}>
                        <div className={s.flowBars}>
                            <i className={s.flowIn} style={{ height: `${Math.max(d.in ? 4 : 1, (d.in / max) * 100)}%`, opacity: d.in ? 1 : 0.25 }} />
                            <i className={s.flowOut} style={{ height: `${Math.max(d.out ? 4 : 1, (d.out / max) * 100)}%`, opacity: d.out ? 1 : 0.25 }} />
                        </div>
                        <span>{i % 5 === 0 || i === data.length - 1 ? d.date.slice(8) : ''}</span>
                    </div>
                ))}
            </div>
            <div className={s.flowLegend}><span><i style={{ background: '#059669' }} />Thu</span><span><i style={{ background: '#dc2626' }} />Chi</span></div>
        </>
    );
}