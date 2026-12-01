'use client';
import { actionLabel, catOf, fmtDT, fmtMoney, MARK, SEV } from './constants';
import type { Ev, Severity } from './types';
import { Badge, Icon } from './ui';

export const SevDot = ({ s }: { s: Severity }) => <span className={`au-sevdot ${s}`} title={SEV[s]?.label} />;
export const SevBadge = ({ s }: { s: Severity }) => <Badge tone={SEV[s]?.tone ?? 'mute'}>{SEV[s]?.label ?? s}</Badge>;
export const CatBadge = ({ c }: { c: string }) => {
    const x = catOf(c);
    return <span className="au-cat" style={{ background: x.bg, color: x.color }}>{x.label}</span>;
};
export const MarkBadge = ({ s }: { s?: 'reviewed' | 'flagged' | null }) =>
    s ? <span className={`au-mark ${s}`}><Icon n={s === 'flagged' ? 'flag' : 'check'} className="" />{MARK[s].label}</span> : null;

/** Một dòng hoạt động dạng danh sách gọn (dùng ở tổng quan, rủi ro, ngữ cảnh). */
export function EventLine({ e, onOpen }: { e: Ev; onOpen: (uid: string) => void }) {
    return (
        <div className="au-item click" onClick={() => onOpen(e.uid)}>
            <SevDot s={e.severity} />
            <div className="grow">
                <span style={{ fontWeight: 600 }}>{actionLabel(e.action)}</span> <MarkBadge s={e.mark_status} />
                <small style={{ display: 'block' }}>{e.summary}</small>
                <small>{e.actor_name} · {fmtDT(e.occurred_at)}</small>
            </div>
            {e.amount != null && <span className="au-money">{fmtMoney(e.amount)}</span>}
        </div>
    );
}