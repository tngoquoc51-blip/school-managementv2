'use client';

import s from '../portal.module.css';
import { api } from '../api';
import { useLoad } from '../hooks';
import { weekdayName } from '../format';
import { Card, Empty, ErrorBox, Skeleton } from '../ui';

const COLORS = ['#0ea5e9', '#7c3aed', '#059669', '#f59e0b', '#e11d48', '#0d9488', '#4f46e5', '#d97706', '#db2777', '#0891b2', '#65a30d', '#9333ea', '#ea580c', '#475569'];

export default function TimetableView({ childId, refreshKey }: { childId: number; refreshKey: number }) {
    const { data: d, err, reload } = useLoad(() => api.timetable(childId), [childId, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={7} />;
    if (d.rows.length === 0) return <Card title="Thời khóa biểu" icon="table"><Empty text="Lớp của con chưa được xếp thời khóa biểu." icon="table" /></Card>;

    const days = [2, 3, 4, 5, 6, 7];
    const codes = Array.from(new Set(d.rows.map((r) => r.code)));
    const color = (code: string) => COLORS[codes.indexOf(code) % COLORS.length];
    const cell = (w: number, p: number) => d.rows.find((r) => r.weekday === w && r.period === p);

    return (
        <div className={s.stack}>
            <Card title={`Thời khóa biểu lớp ${d.class_name ?? ''}`} icon="table" right={<span className={s.muted}>{d.today_weekday ? `Hôm nay: ${weekdayName(d.today_weekday)}` : 'Hôm nay: Chủ nhật'}</span>}>
                <div className={s.tableWrap}>
                    <table className={s.tt}>
                        <thead><tr><th>Tiết</th>{days.map((w) => <th key={w} className={w === d.today_weekday ? s.ttToday : ''}>{weekdayName(w)}</th>)}</tr></thead>
                        <tbody>
                        {d.periods.map((p) => (
                            <tr key={p.period}>
                                <th><b>Tiết {p.period}</b><small>{p.start} – {p.end}</small></th>
                                {days.map((w) => {
                                    const c = cell(w, p.period);
                                    return (
                                        <td key={w} className={w === d.today_weekday ? s.ttToday : ''}>
                                            {c ? <div className={s.ttCell} style={{ borderLeftColor: color(c.code), background: color(c.code) + '14' }}><b>{c.subject}</b><small>{c.teacher ?? ''}</small></div> : <span className={s.muted}>—</span>}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </Card>
            <Card title="Môn học trong tuần" icon="book">
                <div className={s.chips}>
                    {codes.map((c) => {
                        const r = d.rows.find((x) => x.code === c)!;
                        const n = d.rows.filter((x) => x.code === c).length;
                        return <span key={c} className={s.subjChip} style={{ borderColor: color(c), color: color(c) }}>{r.subject} · {n} tiết</span>;
                    })}
                </div>
            </Card>
        </div>
    );
}