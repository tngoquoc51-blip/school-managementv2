'use client';

import { useState } from 'react';
import s from '../portal.module.css';
import { api } from '../api';
import { useLoad } from '../hooks';
import { fmtDate, monthLabel, shiftMonth, today } from '../format';
import type { AttStatus, TabKey } from '../types';
import { Card, Empty, ErrorBox, Ico, Pill, Ring, Skeleton } from '../ui';

const COLOR: Record<AttStatus, string> = { present: '#059669', late: '#f59e0b', absent_excused: '#0ea5e9', absent_unexcused: '#e11d48' };
const TONE: Record<AttStatus, 'good' | 'warn' | 'info' | 'bad'> = { present: 'good', late: 'warn', absent_excused: 'info', absent_unexcused: 'bad' };
const DOW = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function AttendanceView({ childId, refreshKey, go }: { childId: number; refreshKey: number; go: (t: TabKey) => void }) {
    const [month, setMonth] = useState(today().slice(0, 7));
    const { data: d, err, reload } = useLoad(() => api.attendance(childId, month), [childId, month, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={8} />;

    const st = d.stats;
    const lead = d.days[0] ? d.days[0].dow - 1 : 0;
    const rateColor = (st.rate ?? 100) >= 95 ? '#059669' : (st.rate ?? 100) >= 85 ? '#f59e0b' : '#e11d48';

    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <div className={s.monthNav}>
                    <button className={s.iconBtn} onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Tháng trước"><Ico name="chevL" /></button>
                    <b>{monthLabel(month)}</b>
                    <button className={s.iconBtn} onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= today().slice(0, 7)} aria-label="Tháng sau"><Ico name="chevR" /></button>
                </div>
                <span className={s.spacer} />
                <button className={s.btnPrimary} onClick={() => go('leaves')}><Ico name="plus" size={16} /> Xin nghỉ phép</button>
            </div>

            <div className={s.kpis}>
                <div className={s.kpi}><small>Tỷ lệ đi học</small><div className={s.kpiRing}><Ring value={st.rate} color={rateColor} /></div></div>
                <div className={`${s.kpi} ${s.kpiGreen}`}><small>Có mặt</small><strong>{st.present}</strong><span className={s.kpiFoot}>buổi trong tháng</span></div>
                <div className={`${s.kpi} ${s.kpiAmber}`}><small>Đi muộn</small><strong>{st.late}</strong><span className={s.kpiFoot}>lần</span></div>
                <div className={`${s.kpi} ${s.kpiSky}`}><small>Nghỉ có phép</small><strong>{st.absent_excused}</strong><span className={s.kpiFoot}>buổi</span></div>
                <div className={`${s.kpi} ${st.absent_unexcused ? s.kpiRose : s.kpiGreen}`}><small>Nghỉ không phép</small><strong>{st.absent_unexcused}</strong><span className={s.kpiFoot}>buổi</span></div>
            </div>

            <div className={s.grid2}>
                <Card title={`Lịch điểm danh ${monthLabel(month)}`} icon="calendar">
                    <div className={s.cal}>
                        {DOW.map((x) => <span key={x} className={s.calHead}>{x}</span>)}
                        {Array.from({ length: lead }).map((_, i) => <span key={'b' + i} />)}
                        {d.days.map((x) => (
                            <span key={x.date} className={`${s.calDay} ${x.is_sunday ? s.calOff : ''} ${x.is_future ? s.calFuture : ''}`} title={x.status ? `${fmtDate(x.date)} · ${d.labels[x.status]}${x.note ? ' · ' + x.note : ''}` : fmtDate(x.date)}
                                  style={x.status ? { background: COLOR[x.status], color: '#fff' } : undefined}>{x.day}</span>
                        ))}
                    </div>
                    <div className={s.legendRow}>
                        {(Object.keys(COLOR) as AttStatus[]).map((k) => <span key={k}><i style={{ background: COLOR[k] }} />{d.labels[k]}</span>)}
                    </div>
                </Card>

                <div className={s.stack}>
                    <Card title="Cần lưu ý gần đây" icon="alert">
                        {d.recent.length === 0 ? <Empty text="Không có buổi nghỉ hoặc đi muộn nào. Con đi học rất đều!" icon="success" /> : (
                            <ul className={s.list}>
                                {d.recent.map((r) => (
                                    <li key={r.date}><span><b>{fmtDate(r.date)}</b><small>{r.note ?? ''}</small></span><Pill tone={TONE[r.status]}>{r.label}</Pill></li>
                                ))}
                            </ul>
                        )}
                    </Card>
                    <Card title="Tổng kết học kỳ này" icon="trend">
                        <div className={s.statRow}>
                            <div><b>{d.streak}</b><small>buổi đi học liên tiếp</small></div>
                            <div><b>{d.overall.present + d.overall.late}</b><small>buổi đã đi học</small></div>
                            <div><b>{d.overall.absent_excused + d.overall.absent_unexcused}</b><small>buổi vắng ({d.overall.absent_unexcused} không phép)</small></div>
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
}