'use client';

import { useMemo } from 'react';
import type { ListMeta, Meeting, Options } from '../_lib/types';
import { countdown, dayLabel, durText, hm, mins, P, PRIO_TONE, sod, STATUS_TONE, tc, where, ymd } from '../_lib/util';
import { Badge, Empty, Icon, Skel } from './ui';

interface Props { rows: Meeting[]; meta: ListMeta | null; opts: Options | null; loading: boolean; page: number; onPage: (p: number) => void; onOpen: (id: number) => void; onCreate: () => void }

export function MeetingRow({ m, opts, onOpen }: { m: Meeting; opts: Options | null; onOpen: (id: number) => void }) {
    const cd = countdown(m);
    const s = P(m.starts_at);
    return (
        <button className={`mt-row st-${m.status}`} style={{ ['--c' as string]: tc(m.type) }} onClick={() => onOpen(m.id)}>
            <div className="mt-row-time"><b>{hm(s)}</b><small>{durText(mins(m.starts_at, m.ends_at))}</small></div>
            <div className="mt-row-main">
                <div className="mt-row-title">
                    <span>{m.title}</span>
                    {(m.priority === 'high' || m.priority === 'urgent') && <Badge tone={PRIO_TONE[m.priority]}>{opts?.priorities[m.priority]}</Badge>}
                    {m.recurrence !== 'none' && <span className="mt-ico" title="Lịch lặp"><Icon n="repeat" s={14} /></span>}
                </div>
                <div className="mt-row-meta">
                    <span><i className="mt-tdot" />{opts?.types[m.type] ?? m.type}</span>
                    <span><Icon n={m.mode === 'online' ? 'video' : 'pin'} s={13} />{where(m)}</span>
                    <span><Icon n="users" s={13} />{m.attendee_count} người{m.accepted_count > 0 && ` · ${m.accepted_count} xác nhận`}</span>
                    {m.action_open > 0 && <span className="warn"><Icon n="task" s={13} />{m.action_open} việc chưa xong</span>}
                    {m.status === 'completed' && !m.has_minutes && <span className="warn"><Icon n="doc" s={13} />Chưa có biên bản</span>}
                </div>
            </div>
            <div className="mt-row-side"><Badge tone={STATUS_TONE[m.status]} dot={m.status === 'ongoing'}>{opts?.statuses[m.status] ?? m.status}</Badge>{m.status === 'scheduled' && <small className={`tone-${cd.tone}`}>{cd.text}</small>}</div>
        </button>
    );
}

export default function ListView({ rows, meta, opts, loading, page, onPage, onOpen, onCreate }: Props) {
    const groups = useMemo(() => {
        const g: { key: string; date: Date; items: Meeting[] }[] = [];
        rows.forEach((m) => {
            const d = sod(P(m.starts_at)); const k = ymd(d);
            const last = g[g.length - 1];
            if (last && last.key === k) last.items.push(m); else g.push({ key: k, date: d, items: [m] });
        });
        return g;
    }, [rows]);

    if (loading && !rows.length) return <Skel rows={5} />;
    if (!rows.length) return <div className="mt-card"><Empty title="Chưa có cuộc họp nào" text="Không có cuộc họp khớp với bộ lọc hiện tại." action={<button className="mt-btn" onClick={onCreate}><Icon n="plus" s={16} />Tạo cuộc họp</button>} /></div>;
    return (
        <div className={`mt-list${loading ? ' busy' : ''}`}>
            {groups.map((g) => (
                <section key={g.key} className="mt-card mt-group">
                    <h4>{dayLabel(g.date)}<small>{g.items.length} cuộc họp</small></h4>
                    {g.items.map((m) => <MeetingRow key={m.id} m={m} opts={opts} onOpen={onOpen} />)}
                </section>
            ))}
            {meta && meta.last_page > 1 && (
                <div className="mt-pager">
                    <button className="mt-btn ghost sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><Icon n="chevL" s={15} />Trước</button>
                    <span>Trang {meta.current_page} / {meta.last_page} · {meta.total} cuộc họp</span>
                    <button className="mt-btn ghost sm" disabled={page >= meta.last_page} onClick={() => onPage(page + 1)}>Sau<Icon n="chevR" s={15} /></button>
                </div>
            )}
        </div>
    );
}