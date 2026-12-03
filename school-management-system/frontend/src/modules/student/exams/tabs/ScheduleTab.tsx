'use client';

import { useEffect, useMemo, useState } from 'react';
import s from '../hs.module.css';
import { useCtx } from '../ctx';
import { buildIcs, daysText, download, fmtDate, fmtShort, KIND_LABEL, MONTHS, STATUS_LABEL, wdShort } from '../format';
import type { FlatItem, ItemStatus } from '../types';
import { Card, Empty, Icon } from '../ui';
import { KindTag, StatusChip } from '../components/bits';
import PrintSchedule from '../components/PrintSchedule';

type View = 'table' | 'day' | 'month';
const dateKey = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export default function ScheduleTab() {
    const { ov, openItem, focusPeriod } = useCtx();
    const [view, setView] = useState<View>('table');
    const [period, setPeriod] = useState<string>('all');
    const [kind, setKind] = useState<string>('all');
    const [status, setStatus] = useState<'all' | ItemStatus | 'open'>(ov.stats.upcoming > 0 ? 'open' : 'all');
    const [q, setQ] = useState('');
    useEffect(() => { if (focusPeriod) setPeriod(String(focusPeriod)); }, [focusPeriod]);

    const list = useMemo(() => {
        const n = q.trim().toLowerCase();
        return ov.items.filter((i) =>
            (period === 'all' || String(i.period_id) === period) && (kind === 'all' || i.kind === kind)
            && (status === 'all' || (status === 'open' ? i.status !== 'done' : i.status === status))
            && (!n || i.subject.toLowerCase().includes(n) || i.period_name.toLowerCase().includes(n)));
    }, [ov.items, period, kind, status, q]);

    const days = useMemo(() => {
        const m = new Map<string, FlatItem[]>();
        list.forEach((i) => { if (!m.has(i.date)) m.set(i.date, []); m.get(i.date)!.push(i); });
        return Array.from(m.entries());
    }, [list]);

    // lịch tháng: mặc định tháng của buổi thi sắp tới (hoặc tháng gần nhất)
    const first = (ov.next || ov.items[0])?.date || ov.today;
    const [cur, setCur] = useState(() => ({ y: Number(first.slice(0, 4)), m: Number(first.slice(5, 7)) - 1 }));
    const byDate = useMemo(() => { const m = new Map<string, FlatItem[]>(); list.forEach((i) => { if (!m.has(i.date)) m.set(i.date, []); m.get(i.date)!.push(i); }); return m; }, [list]);
    const cells = useMemo(() => {
        const lead = (new Date(cur.y, cur.m, 1).getDay() + 6) % 7; // thứ Hai đầu tuần
        const n = new Date(cur.y, cur.m + 1, 0).getDate();
        return [...Array(lead).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)];
    }, [cur]);
    const move = (d: number) => setCur((c) => { const x = new Date(c.y, c.m + d, 1); return { y: x.getFullYear(), m: x.getMonth() }; });

    return (
        <div className={s.stack}>
            <PrintSchedule ov={ov} items={list} />
            <Card>
                <div className={s.filters}>
                    <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm môn thi hoặc kỳ thi…" aria-label="Tìm kiếm" /></div>
                    <select className={s.input} value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Kỳ thi">
                        <option value="all">Tất cả kỳ thi</option>
                        {ov.periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <select className={s.input} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Loại kỳ thi">
                        <option value="all">Mọi loại</option>
                        {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <div className={s.seg} role="group" aria-label="Trạng thái">
                        {([['all', 'Tất cả'], ['open', 'Chưa thi'], ['done', 'Đã thi']] as const).map(([k, l]) => <button key={k} className={status === k ? s.segOn : ''} onClick={() => setStatus(k)}>{l}</button>)}
                    </div>
                </div>
                <div className={s.viewBar}>
                    <div className={s.seg} role="group" aria-label="Kiểu xem">
                        {([['table', 'Bảng', 'list'], ['day', 'Theo ngày', 'calendar'], ['month', 'Lịch tháng', 'grid']] as const).map(([k, l, ic]) => <button key={k} className={view === k ? s.segOn : ''} onClick={() => setView(k)}><Icon name={ic} size={14} />{l}</button>)}
                    </div>
                    <span className={s.muted}>{list.length} buổi thi</span>
                    <span className={s.grow} />
                    <button className={s.btn} disabled={!list.length} onClick={() => download('lich-thi.ics', 'text/calendar', buildIcs(list, 'Lịch thi'))}><Icon name="calendar" size={15} />Xuất lịch (.ics)</button>
                    <button className={s.btn} disabled={!list.length} onClick={() => window.print()}><Icon name="print" size={15} />In</button>
                </div>
            </Card>

            {!list.length ? <Card><Empty icon="calendar" title="Không có buổi thi phù hợp bộ lọc" hint="Thử đổi kỳ thi, loại kỳ thi hoặc trạng thái." /></Card> : null}

            {list.length > 0 && view === 'table' && (
                <Card flush>
                    <div className={s.tableWrap}>
                        <table className={s.table}>
                            <thead><tr><th>STT</th><th>Môn thi</th><th>Ngày thi</th><th>Giờ thi</th><th>Phòng</th><th>Hình thức</th><th>Kỳ thi</th><th>Trạng thái</th></tr></thead>
                            <tbody>
                            {list.map((i, n) => (
                                <tr key={i.id} className={`${s.click} ${i.status === 'today' || i.status === 'ongoing' ? s.rowToday : ''}`} onClick={() => openItem(i)}>
                                    <td>{n + 1}</td>
                                    <td><b>{i.subject}</b>{i.prepared && <span className={s.okDot} title="Đã ôn xong"><Icon name="check" size={12} /></span>}</td>
                                    <td>{wdShort(i.weekday)}, {fmtDate(i.date)}<small className={s.sub}>{i.status === 'done' ? '' : daysText(i.days_left)}</small></td>
                                    <td className={s.mono}>{i.start}–{i.end}</td>
                                    <td>{i.room ? <b>{i.room.code}</b> : <span className={s.muted}>—</span>}</td>
                                    <td>{i.format}<small className={s.sub}>{i.duration} phút</small></td>
                                    <td><KindTag kind={i.kind} /><small className={s.sub}>{i.period_name}</small></td>
                                    <td><StatusChip status={i.status} /></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {list.length > 0 && view === 'day' && (
                <div className={s.dayList}>
                    {days.map(([d, its]) => (
                        <section key={d} className={s.dayBlock}>
                            <header><b>{its[0].weekday}</b><span>{fmtDate(d)}</span>{its.some((x) => x.status === 'today' || x.status === 'ongoing') && <em className={s.todayTag}>Hôm nay</em>}</header>
                            <div className={s.dayItems}>
                                {its.map((i) => (
                                    <button key={i.id} className={`${s.dayCard} ${s['row_' + i.status]}`} onClick={() => openItem(i)}>
                                        <span className={s.dcTime}>{i.start}<small>{i.end}</small></span>
                                        <span className={s.dcBody}><b>{i.subject}</b><small>{i.format} · {i.duration} phút{i.room ? ` · Phòng ${i.room.code}` : ''}{i.sbd ? ` · SBD ${i.sbd}` : ''}</small></span>
                                        <StatusChip status={i.status} />
                                    </button>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}

            {list.length > 0 && view === 'month' && (
                <Card title={`${MONTHS[cur.m]} ${cur.y}`} right={<><button className={s.iconBtn} aria-label="Tháng trước" onClick={() => move(-1)}><Icon name="back" size={16} /></button><button className={s.btn} onClick={() => { const t = new Date(); setCur({ y: t.getFullYear(), m: t.getMonth() }); }}>Hôm nay</button><button className={s.iconBtn} aria-label="Tháng sau" onClick={() => move(1)}><Icon name="arrow" size={16} /></button></>}>
                    <div className={s.calGrid}>
                        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => <div key={w} className={s.calHead}>{w}</div>)}
                        {cells.map((d, n) => {
                            const its = d ? byDate.get(dateKey(cur.y, cur.m, d)) || [] : [];
                            const isToday = d && dateKey(cur.y, cur.m, d) === ov.today;
                            return (
                                <div key={n} className={`${s.calDay} ${!d ? s.calBlank : ''} ${isToday ? s.calToday : ''}`}>
                                    {d ? <em>{d}</em> : null}
                                    {its.slice(0, 3).map((i) => <button key={i.id} className={`${s.calEv} ${s['ev_' + i.status]}`} onClick={() => openItem(i)} title={`${i.subject} ${i.start}–${i.end}`}>{i.start} {i.subject}</button>)}
                                    {its.length > 3 && <small className={s.muted}>+{its.length - 3} buổi nữa</small>}
                                </div>
                            );
                        })}
                    </div>
                    <div className={s.legend}>{(['upcoming', 'today', 'ongoing', 'done'] as ItemStatus[]).map((k) => <span key={k}><i className={s['ev_' + k]} />{STATUS_LABEL[k]}</span>)}<span className={s.muted}>· {list.filter((i) => i.date.slice(0, 7) === dateKey(cur.y, cur.m, 1).slice(0, 7)).length} buổi trong tháng · ngày {fmtShort(ov.today)}</span></div>
                </Card>
            )}
        </div>
    );
}