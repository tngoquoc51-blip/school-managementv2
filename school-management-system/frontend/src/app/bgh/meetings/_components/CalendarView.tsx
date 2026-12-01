'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Meeting, Options } from '../_lib/types';
import { addDays, hm, lanes, monthGrid, P, same, sod, startOfWeek, tc, WD, ymd } from '../_lib/util';
import { Icon } from './ui';

const H0 = 7, H1 = 21, HH = 54;   // lịch tuần: 7h → 21h, mỗi giờ 54px

interface Props { mode: 'month' | 'week'; cursor: Date; rows: Meeting[]; opts: Options | null; loading: boolean; onOpen: (id: number) => void; onCreate: (d: Date, hour?: number) => void; onDay: (d: Date) => void }

const Chip = ({ m, onOpen, opts }: { m: Meeting; onOpen: (id: number) => void; opts: Options | null }) => (
    <button className={`mt-chip st-${m.status}`} style={{ ['--c' as string]: tc(m.type) }} onClick={(e) => { e.stopPropagation(); onOpen(m.id); }} title={`${m.title} · ${opts?.types[m.type] ?? ''}`}>
        <b>{hm(m.starts_at)}</b><span>{m.title}</span>
    </button>
);

export default function CalendarView({ mode, cursor, rows, opts, loading, onOpen, onCreate, onDay }: Props) {
    const today = new Date();
    const byDay = useMemo(() => {
        const mp: Record<string, Meeting[]> = {};
        rows.forEach((m) => { (mp[ymd(P(m.starts_at))] ??= []).push(m); });
        Object.values(mp).forEach((l) => l.sort((a, b) => +P(a.starts_at) - +P(b.starts_at)));
        return mp;
    }, [rows]);

    const [now, setNow] = useState(new Date());
    useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);

    if (mode === 'month') {
        const cells = monthGrid(cursor);
        return (
            <div className={`mt-card mt-cal${loading ? ' busy' : ''}`}>
                <div className="mt-cal-head">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => <span key={d}>{d}</span>)}</div>
                <div className="mt-cal-grid">
                    {cells.map((d) => {
                        const list = byDay[ymd(d)] ?? [];
                        const out = d.getMonth() !== cursor.getMonth();
                        return (
                            <div key={ymd(d)} className={`mt-cell${out ? ' out' : ''}${same(d, today) ? ' today' : ''}`} onClick={() => onCreate(d)}>
                                <div className="mt-cell-top">
                                    <button className="mt-dn" onClick={(e) => { e.stopPropagation(); onDay(d); }} title="Xem tuần này">{d.getDate()}</button>
                                    {list.length > 0 && <small>{list.length} họp</small>}
                                    <button className="mt-cell-add" aria-label="Thêm cuộc họp" onClick={(e) => { e.stopPropagation(); onCreate(d); }}><Icon n="plus" s={13} /></button>
                                </div>
                                <div className="mt-cell-list">
                                    {list.slice(0, 3).map((m) => <Chip key={m.id} m={m} onOpen={onOpen} opts={opts} />)}
                                    {list.length > 3 && <button className="mt-more" onClick={(e) => { e.stopPropagation(); onDay(d); }}>+{list.length - 3} cuộc họp nữa</button>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    const start = startOfWeek(cursor);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const nowTop = ((now.getHours() + now.getMinutes() / 60) - H0) * HH;
    return (
        <div className={`mt-card mt-week${loading ? ' busy' : ''}`}>
            <div className="mt-wk-head">
                <span />
                {days.map((d) => (
                    <button key={ymd(d)} className={same(d, today) ? 'today' : ''} onClick={() => onCreate(d)} title="Tạo cuộc họp ngày này">
                        <small>{WD[d.getDay()]}</small><b>{d.getDate()}</b>
                    </button>
                ))}
            </div>
            <div className="mt-wk-body">
                <div className="mt-wk-hours">{Array.from({ length: H1 - H0 }, (_, i) => <span key={i} style={{ height: HH }}>{`${String(H0 + i).padStart(2, '0')}:00`}</span>)}</div>
                {days.map((d) => {
                    const list = (byDay[ymd(d)] ?? []).filter((m) => m.status !== 'cancelled');
                    return (
                        <div key={ymd(d)} className={`mt-wk-col${same(d, today) ? ' today' : ''}`} style={{ height: (H1 - H0) * HH }}>
                            {Array.from({ length: H1 - H0 }, (_, i) => <i key={i} style={{ top: i * HH, height: HH }} onClick={() => onCreate(d, H0 + i)} />)}
                            {same(d, today) && nowTop > 0 && nowTop < (H1 - H0) * HH && <em className="mt-now" style={{ top: nowTop }} />}
                            {lanes(list).map(({ item: m, lane, of }) => {
                                const s = P(m.starts_at), e = P(m.ends_at);
                                const top = Math.max(0, (s.getHours() + s.getMinutes() / 60 - H0) * HH);
                                const h = Math.max(26, ((+e - +s) / 3600000) * HH - 2);
                                return (
                                    <button key={m.id} className={`mt-ev st-${m.status}`} style={{ top, height: h, left: `calc(${(lane / of) * 100}% + 2px)`, width: `calc(${100 / of}% - 4px)`, ['--c' as string]: tc(m.type) }} onClick={() => onOpen(m.id)}>
                                        <b>{hm(s)} – {hm(e)}</b><span>{m.title}</span>{h > 62 && <small>{m.room_name || m.location || ''}</small>}
                                    </button>
                                );
                            })}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}