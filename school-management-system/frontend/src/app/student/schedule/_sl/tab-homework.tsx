'use client';
// Tab "Bài tập": bài tập về nhà theo ngày, tích đã làm, lọc theo môn / trạng thái.
import React, { useEffect, useMemo, useState } from 'react';
import { Card, Empty, ErrorBox, HwRow, Loading, Meter, Pill, Seg, longDate, sl, useLoad, useSl } from './lib';
import { HwItem } from './parts';

export function TabHomework() {
    const { tick, openSlot } = useSl(); const [days, setDays] = useState(14); const [st, setSt] = useState<'open' | 'done' | 'all'>('open'); const [sub, setSub] = useState('');
    const L = useLoad<{ data: HwRow[]; open: number }>(() => sl(`homework?days=${days}`), [days, tick]); const [rows, setRows] = useState<HwRow[]>([]); useEffect(() => { if (L.data) setRows(L.data.data); }, [L.data]);
    const subjects = useMemo(() => Array.from(new Set(rows.map((r) => r.subject))).sort((a, b) => a.localeCompare(b, 'vi')), [rows]);
    if (L.err && !L.data) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!L.data) return <Loading rows={5} />;
    const done = rows.filter((r) => r.done).length; const pct = rows.length ? Math.round((100 * done) / rows.length) : 0;
    const list = rows.filter((r) => (st === 'all' || (st === 'done' ? r.done : !r.done)) && (!sub || r.subject === sub));
    const groups = list.reduce<Record<string, HwRow[]>>((a, r) => { (a[r.date] = a[r.date] || []).push(r); return a; }, {});
    return (
        <div className="sl-stack-y">
            <Card>
                <div className="sl-hwtop"><div><b>{done}/{rows.length} bài tập đã hoàn thành</b><small>Trong {days} ngày gần nhất</small><Meter value={pct} tone={pct >= 80 ? 'ok' : 'info'} /></div>
                    <div className="sl-filters"><Seg value={st} onChange={setSt} options={[{ v: 'open', t: 'Chưa làm', n: rows.length - done }, { v: 'done', t: 'Đã làm', n: done }, { v: 'all', t: 'Tất cả' }]} />
                        <select value={sub} onChange={(e) => setSub(e.target.value)} aria-label="Môn"><option value="">Mọi môn</option>{subjects.map((s) => <option key={s} value={s}>{s}</option>)}</select>
                        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Khoảng thời gian"><option value={7}>7 ngày</option><option value={14}>14 ngày</option><option value={30}>30 ngày</option></select></div></div>
            </Card>
            {list.length === 0 ? <Card><Empty icon="check" title={st === 'open' ? 'Bạn đã làm xong mọi bài tập' : 'Không có bài tập phù hợp'} hint="Bài tập do giáo viên ghi trong sổ đầu bài sẽ hiện ở đây." /></Card>
                : Object.keys(groups).sort().reverse().map((d) => (
                    <Card key={d} title={longDate(d)} icon="cal" pad={false} right={<Pill c="mute">{groups[d].length} bài</Pill>}>
                        <div className="sl-hwlist">{groups[d].map((h) => <HwItem key={h.id} h={h} onOpen={() => openSlot({ date: h.date, period: h.period })} onToggled={(id, dn) => setRows((x) => x.map((y) => (y.id === id ? { ...y, done: dn } : y)))} />)}</div>
                    </Card>))}
        </div>
    );
}