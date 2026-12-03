'use client';

import { useCallback, useEffect, useState } from 'react';
import a from '../attendance.module.css';
import { Badge, Empty, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { addMonths, monthLabel, rateTone } from '../format';
import { Ico, StatCard } from '../ui';
import type { MonthResponse } from '../types';

const HEAD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function MonthTab({ date, today, onPick }: { date: string; today: string; onPick: (d: string) => void }) {
    const n = useNotify();
    const [month, setMonth] = useState(date.slice(0, 7));
    const [data, setData] = useState<MonthResponse | null>(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(async () => {
        setLoading(true);
        try { setData(await attApi.month(month)); } catch (e) { n.error(errText(e)); } finally { setLoading(false); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [month]);
    useEffect(() => { load(); }, [load]);

    if (loading && !data) return <Spinner label="Đang tải lịch tháng…" />;
    if (!data) return <Empty icon="alert" title="Không tải được lịch tháng" action={<button className={a.btnPrimary} onClick={load}>Tải lại</button>} />;

    const school = data.days.filter((d) => d.school && !d.future);
    const withData = school.filter((d) => d.marked > 0);
    const missing = school.filter((d) => d.missing);
    const sum = withData.reduce((s, d) => ({ t: s.t + d.marked, ab: s.ab + d.excused + d.unexcused, late: s.late + d.late, un: s.un + d.unexcused }), { t: 0, ab: 0, late: 0, un: 0 });
    const rate = sum.t ? Math.round(((sum.t - sum.ab) * 1000) / sum.t) / 10 : null;
    const lead = (data.days[0].wd + 6) % 7;      // số ô trống đầu tháng (T2 = 0)
    const cells: (typeof data.days[number] | null)[] = [...Array(lead).fill(null), ...data.days];

    return (
        <>
            <div className={a.stats}>
                <StatCard icon="calendar" tone="info" value={withData.length} label="Ngày đã điểm danh" />
                <StatCard icon="alert" tone={missing.length ? 'warn' : 'ok'} value={missing.length} label="Ngày học chưa điểm danh" />
                <StatCard icon="trend" tone={rateTone(rate)} value={rate === null ? '—' : `${rate}%`} label="Chuyên cần trong tháng" />
                <StatCard icon="xmark" tone="bad" value={sum.un} label="Lượt vắng không phép" />
                <StatCard icon="clock" tone="warn" value={sum.late} label="Lượt đi muộn" />
            </div>

            <section className={a.panel}>
                <div className={a.panelHead}>
                    <h3>{monthLabel(month)}</h3>
                    <div className={a.dateNav}>
                        <button type="button" className={a.iconBtn} onClick={() => setMonth(addMonths(month, -1))} aria-label="Tháng trước"><Ico name="chevL" /></button>
                        <button type="button" className={a.chip} onClick={() => setMonth(today.slice(0, 7))}>Tháng này</button>
                        <button type="button" className={a.iconBtn} onClick={() => setMonth(addMonths(month, 1))} aria-label="Tháng sau"><Ico name="chevR" /></button>
                    </div>
                </div>
                <div className={a.cal}>
                    {HEAD.map((h) => <div key={h} className={a.calHead}>{h}</div>)}
                    {cells.map((d, i) => {
                        if (!d) return <div key={'e' + i} className={`${a.calCell} ${a.calEmpty}`} />;
                        const off = !d.school;
                        const tone = d.rate === null ? '' : d.rate >= 95 ? a.cal_ok : d.rate >= 90 ? a.cal_warn : a.cal_bad;
                        return (
                            <button key={d.date} type="button" disabled={d.future}
                                    className={`${a.calCell} ${off && d.marked === 0 ? a.calOff : ''} ${d.missing ? a.calMissing : ''} ${tone} ${d.date === today ? a.calToday : ''}`}
                                    onClick={() => onPick(d.date)} title={d.missing ? 'Ngày học chưa điểm danh' : undefined}>
                                <span className={a.calDay}>{d.day}{d.locked && <Ico name="lock" size={13} />}</span>
                                {d.marked > 0 ? (
                                    <>
                                        <span className={a.calRate}>{d.rate}%</span>
                                        <span className={a.calMeta}>Vắng {d.excused + d.unexcused} · Muộn {d.late}</span>
                                    </>
                                ) : d.missing ? <span className={a.calMeta} style={{ color: '#b45309', fontWeight: 700 }}>Chưa điểm danh</span> : null}
                            </button>
                        );
                    })}
                </div>
                <div className={a.panelBody} style={{ borderTop: '1px solid var(--line)' }}>
                    <div className={a.legend}>
                        <span><i style={{ background: '#a7f3d0' }} />≥ 95%</span><span><i style={{ background: '#fde68a' }} />90–95%</span>
                        <span><i style={{ background: '#fecaca' }} />&lt; 90%</span><span><i style={{ background: '#fcd34d' }} />Chưa điểm danh</span>
                        <span><Ico name="lock" size={12} /> Đã chốt sổ</span>
                        <span style={{ marginLeft: 'auto' }}>Bấm vào một ngày để mở điểm danh ngày đó</span>
                    </div>
                </div>
            </section>

            {missing.length > 0 && (
                <section className={a.panel}>
                    <div className={a.panelHead}><h3>Ngày học còn thiếu điểm danh</h3><Badge tone="warn">{missing.length}</Badge></div>
                    <div className={a.panelBody} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {missing.map((d) => <button key={d.date} type="button" className={a.chip} onClick={() => onPick(d.date)}>{String(d.day).padStart(2, '0')}/{month.slice(5)}</button>)}
                    </div>
                </section>
            )}
        </>
    );
}