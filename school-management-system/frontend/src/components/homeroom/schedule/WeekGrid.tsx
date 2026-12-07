'use client';

import { useEffect, useState } from 'react';
import type { Cell, Period, WeekData } from './types';
import { colorVars, dm, isoToday } from './util';

type Props = {
    data: WeekData;
    periods: Period[];
    highlightSubject: number | null;
    onOpen: (cell: Cell) => void;
};

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export default function WeekGrid({ data, periods, highlightSubject, onOpen }: Props) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const t = window.setInterval(() => setNow(new Date()), 30000);
        return () => window.clearInterval(t);
    }, []);

    const today = isoToday();
    const nowHM = hm(now);
    const currentPeriod = periods.find((p) => nowHM >= p.start && nowHM <= p.end)?.period ?? null;
    const cellAt = (w: number, p: number) => data.cells.find((c) => c.weekday === w && c.period === p);

    return (
        <div className="hrs-gridwrap">
            <div className="hrs-grid" role="grid" aria-label="Thời khóa biểu tuần">
                <div className="hrs-grid__corner">Tiết</div>
                {data.days.map((d) => (
                    <div key={d.weekday} className={`hrs-grid__day ${d.is_today ? 'is-today' : ''}`} role="columnheader">
                        <strong>{d.label}</strong>
                        <span>{dm(d.date)}</span>
                        {d.exams.length > 0 && (
                            <em className="hrs-chip hrs-chip--rose" title={d.exams.map((e) => `${e.subject} ${e.start}–${e.end}`).join('\n')}>
                                {d.exams.length} bài thi
                            </em>
                        )}
                    </div>
                ))}

                {periods.map((p) => (
                    <div key={p.period} className="hrs-grid__row" role="row">
                        <div className={`hrs-grid__period ${currentPeriod === p.period ? 'is-live' : ''}`}>
                            <strong>{p.period}</strong>
                            <span>{p.start}</span>
                            <span>{p.end}</span>
                        </div>
                        {data.days.map((d) => {
                            const c = cellAt(d.weekday, p.period);
                            if (!c) return <div key={d.weekday} className="hrs-cell hrs-cell--empty" role="gridcell">—</div>;
                            const past = c.date < today;
                            const live = c.date === today && currentPeriod === c.period;
                            const missing = past && !c.att.taken;
                            const absent = c.att.excused + c.att.unexcused;
                            const dim = highlightSubject !== null && highlightSubject !== c.subject.id;
                            return (
                                <button
                                    key={d.weekday}
                                    role="gridcell"
                                    type="button"
                                    style={colorVars(c.subject.color)}
                                    className={`hrs-cell ${live ? 'is-live' : ''} ${dim ? 'is-dim' : ''} ${c.sub ? 'has-sub' : ''}`}
                                    onClick={() => onOpen(c)}
                                    title={`${c.subject.name} — ${c.teacher.name}`}
                                >
                                    {live && <span className="hrs-cell__live">ĐANG HỌC</span>}
                                    <span className="hrs-cell__subject">{c.subject.name}</span>
                                    <span className="hrs-cell__teacher">{c.sub ? `Dạy thay: ${c.sub.name}` : c.teacher.name}</span>
                                    <span className="hrs-cell__tags">
                    {c.room && <i className="hrs-chip hrs-chip--room">⌂ {c.room}</i>}
                                        {c.att.taken && absent === 0 && c.att.late === 0 && <i className="hrs-chip hrs-chip--ok">Đủ</i>}
                                        {c.att.taken && absent > 0 && <i className="hrs-chip hrs-chip--bad">Vắng {absent}</i>}
                                        {c.att.taken && c.att.late > 0 && <i className="hrs-chip hrs-chip--warn">Muộn {c.att.late}</i>}
                                        {missing && <i className="hrs-chip hrs-chip--muted">Chưa điểm danh</i>}
                                        {c.changes.map((ch) => (
                                            <i key={`${ch.id}-${ch.dir}`} className={`hrs-chip ${ch.status === 'pending' ? 'hrs-chip--warn' : 'hrs-chip--info'}`}>
                                                {ch.type === 'room' ? 'Đổi phòng' : ch.type === 'swap' ? (ch.dir === 'out' ? 'Đổi đi' : 'Đổi đến') : ch.dir === 'out' ? 'Dạy bù' : 'Tiết bù'}
                                                {ch.status === 'pending' ? ' (chờ)' : ''}
                                            </i>
                                        ))}
                                        {c.notes > 0 && <i className="hrs-chip hrs-chip--note">✎ {c.notes}</i>}
                  </span>
                                </button>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}