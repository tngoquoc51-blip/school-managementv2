'use client';

import { useMemo, useState } from 'react';
import { Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { addDays, dgApi, diffDays, fmtD, PageProps, STATE_COLOR, useData } from './api';

const N = 42;
const DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export default function Calendar({ meta, tick, openDetail, openForm }: PageProps) {
    const [start, setStart] = useState(addDays(meta.today, -7));
    const end = addDays(start, N - 1);
    const { data: d, loading, err } = useData(() => dgApi.calendar({ from: start, to: end }), [start, tick]);
    const days = useMemo(() => Array.from({ length: N }, (_, i) => { const s = addDays(start, i); const w = new Date(s + 'T00:00:00').getDay(); return { s, w, day: s.slice(8, 10), mo: s.slice(5, 7) }; }), [start]);
    const todayIdx = diffDays(start, meta.today);

    // nhóm theo người ủy quyền; mỗi nhóm chia làn để các thanh chồng nhau không đè lên nhau
    const lanes = useMemo(() => {
        const items: any[] = d?.items || []; const by = new Map<number, any[]>();
        items.forEach((x) => { if (!by.has(x.delegator_id)) by.set(x.delegator_id, []); by.get(x.delegator_id)!.push(x); });
        return Array.from(by.entries()).map(([id, list]) => {
            const rows: any[][] = [];
            list.sort((a, b) => a.from_date.localeCompare(b.from_date)).forEach((x) => {
                let r = rows.find((row) => row[row.length - 1].to_date < x.from_date);
                if (!r) { r = []; rows.push(r); } r.push(x);
            });
            return { id, name: list[0].delegator_name, role: list[0].delegator_role, rows };
        });
    }, [d]);

    const overlaps = useMemo(() => lanes.filter((l) => l.rows.length > 1).length, [lanes]);

    return (
        <Card icon="calendar" title="Lịch ủy quyền" desc={`${fmtD(start)} – ${fmtD(end)} · bấm vào thanh để xem chi tiết`} flush
              actions={<><Btn className="sm" onClick={() => setStart(addDays(start, -14))}>‹ 2 tuần</Btn><Btn className="sm" onClick={() => setStart(addDays(meta.today, -7))}>Hôm nay</Btn><Btn className="sm" onClick={() => setStart(addDays(start, 14))}>2 tuần ›</Btn></>}>
            {err ? <div className="st-alert bad" style={{ margin: 14 }}><Icon name="alert" /> {err}</div> : loading && !d ? <div style={{ padding: 14 }}><Skeleton rows={2} /></div> : lanes.length === 0 ? (
                <div className="dg-empty-cta"><Icon name="calendar" size={36} /><div>Không có ủy quyền nào trong khoảng thời gian này.</div>{meta.me.can_create && <Btn kind="pri" icon="plus" onClick={() => openForm({})}>Tạo ủy quyền</Btn>}</div>
            ) : (
                <div className="dg-cal">
                    <div className="dg-cal-grid" style={{ ['--n' as any]: N }}>
                        <div className="dg-cal-name" style={{ minHeight: 48, fontSize: 12, color: 'var(--st-muted)', fontWeight: 700 }}>NGƯỜI ỦY QUYỀN</div>
                        <div className="dg-cal-head">{days.map((x) => <span key={x.s} className={`${x.w === 0 || x.w === 6 ? 'we' : ''} ${x.s === meta.today ? 'td' : ''}`}><b>{x.day}</b>{DOW[x.w]}{x.day === '01' || x.s === start ? <><br />Th{x.mo}</> : null}</span>)}</div>
                        {lanes.map((l) => (
                            <div key={l.id} style={{ display: 'contents' }}>
                                <div className="dg-cal-name" style={{ minHeight: 54 * l.rows.length }}><div><b style={{ fontSize: 13.5 }}>{l.name}</b><div className="dg-note">{l.rows.length > 1 ? `${l.rows.length} ủy quyền chồng thời gian` : '1 ủy quyền'}</div></div></div>
                                <div className="dg-cal-lane" style={{ ['--n' as any]: N, minHeight: 54 * l.rows.length, alignContent: 'center', gridTemplateRows: `repeat(${l.rows.length}, 54px)` }}>
                                    {l.rows.map((row: any[], ri: number) => row.map((x: any) => {
                                        const s = Math.max(0, diffDays(start, x.from_date)); const e = Math.min(N - 1, diffDays(start, x.to_date));
                                        return <button key={x.id} className="dg-gbar" style={{ gridColumn: `${s + 1} / ${e + 2}`, gridRow: ri + 1, background: STATE_COLOR[x.state] }} onClick={() => openDetail(x.id)}
                                                       title={`${x.delegator_name} → ${x.delegate_name}\n${fmtD(x.from_date)} – ${fmtD(x.to_date)}`}>→ {x.delegate_name}</button>;
                                    }))}
                                    {todayIdx >= 0 && todayIdx < N && <span className="dg-today" style={{ left: `calc(${(todayIdx + 0.5) / N * 100}% - 1px)` }} />}
                                </div>
                            </div>))}
                    </div>
                    <div className="dg-legend"><span><i style={{ background: STATE_COLOR.active }} />Đang hiệu lực</span><span><i style={{ background: STATE_COLOR.scheduled }} />Sắp hiệu lực</span><span><i style={{ background: '#e11d48' }} />Hôm nay</span>{overlaps > 0 && <span style={{ color: 'var(--st-warn)', fontWeight: 700 }}>⚠ {overlaps} người có ủy quyền chồng thời gian</span>}</div>
                </div>)}
        </Card>
    );
}