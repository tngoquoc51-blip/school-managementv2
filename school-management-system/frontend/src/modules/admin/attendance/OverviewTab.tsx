'use client';

import { useEffect, useState } from 'react';
import { adminAttendance } from '@/services/adminAttendance';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Bar, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { dm, dmy, errMsg } from '@/modules/admin/exams/lib';
import { ST, pct, rateTone } from './lib';
import type { AtCtx } from './types';

export default function OverviewTab({ ctx }: { ctx: AtCtx }) {
    const toast = useToast();
    const [d, setD] = useState<any>(null);
    const [heat, setHeat] = useState<any>(null);
    const [err, setErr] = useState('');

    useEffect(() => {
        setErr('');
        adminAttendance.overview(ctx.date).then((r) => setD(r.data)).catch((e) => setErr(errMsg(e)));
        adminAttendance.heatmap(ctx.date).then((r) => setHeat(r.data)).catch(() => setHeat({ dates: [], classes: [] }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctx.date, ctx.tick]);

    const remind = async () => {
        try {
            const r = await adminAttendance.remind({ kind: 'homeroom', date: ctx.date });
            toast.success('Đã gửi nhắc điểm danh', `${r.data.count} lớp chưa điểm danh.`);
            ctx.bump();
        } catch (e) { toast.error('Không gửi được', errMsg(e)); }
    };

    if (err) return <div className="ex-card"><Empty icon="alert" title="Không tải được tổng quan" text={err} /></div>;
    if (!d) return <Spinner />;
    const tone = rateTone(d.day.total ? d.day.rate : null, d.good_rate, d.warn_rate);
    const max = 100;

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {d.is_weekend && <div className="ex-note"><Icon name="info" size={18} /><span>{dmy(d.date)} là cuối tuần nên thường không có điểm danh. Chọn ngày khác ở góc trên để xem.</span></div>}
            <div className="ex-kpis">
                <Kpi tone="indigo" icon="users" label="Học sinh toàn trường" value={d.students} hint={`${d.classes_total} lớp`} />
                <Kpi tone={d.classes_marked >= d.classes_total ? 'green' : 'amber'} icon="check" label="Lớp đã điểm danh" value={`${d.classes_marked}/${d.classes_total}`} hint={d.unmarked.length ? `${d.unmarked.length} lớp chưa điểm danh` : 'Đã đủ tất cả lớp'} />
                <Kpi tone={tone === 'green' ? 'green' : tone === 'amber' ? 'amber' : tone === 'red' ? 'red' : 'cyan'} icon="chart" label="Chuyên cần hôm nay" value={d.day.total ? pct(d.day.rate) : '—'} hint={`Ngưỡng tốt ≥ ${d.good_rate}%`} />
                <Kpi tone="red" icon="alert" label="Vắng hôm nay" value={d.day.absent} hint={`${d.day.unexcused} không phép · ${d.day.late} đi muộn`} />
                <Kpi tone="amber" icon="list" label="Đơn nghỉ chờ duyệt" value={d.pending_leaves} hint={`${d.leaves_today} em nghỉ có phép hôm nay`} />
                <Kpi tone={d.alerts_high ? 'red' : 'violet'} icon="info" label="Cảnh báo chuyên cần" value={d.alerts_count} hint={`${d.alerts_high} mức cao · ${d.open_cases} hồ sơ đang mở`} />
            </div>

            <div className="ex-cols">
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Xu hướng 14 ngày</h3><small>Tỉ lệ chuyên cần toàn trường</small></div>
                    <div className="at-bars">
                        {d.series.map((s: any) => {
                            const t = s.rate == null ? 'none' : s.rate >= d.good_rate ? '' : s.rate >= d.warn_rate ? 'warn' : 'bad';
                            return (
                                <div key={s.d} className="at-bar" title={`${dmy(s.d)}: ${s.rate == null ? 'chưa có' : s.rate + '%'}`}>
                                    <b>{s.rate == null ? '' : Math.round(s.rate)}</b>
                                    <i className={t} style={{ height: s.rate == null ? 3 : `${(s.rate / max) * 100}%` }} />
                                    <span>{dm(s.d)}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Theo khối (30 ngày)</h3></div>
                    <div className="ex-list">
                        {d.by_grade.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có dữ liệu.</p> : d.by_grade.map((g: any) => (
                            <div key={g.grade} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 56px', gap: 12, alignItems: 'center' }}>
                                <b>Khối {g.grade}</b><Bar value={g.rate} tone={rateTone(g.rate, d.good_rate, d.warn_rate) === 'green' ? 'green' : rateTone(g.rate, d.good_rate, d.warn_rate) === 'amber' ? 'amber' : 'red'} /><b>{pct(g.rate)}</b>
                            </div>
                        ))}
                    </div>
                    <div className="ex-card-h" style={{ marginTop: 20 }}><h3>Lớp thấp nhất</h3></div>
                    <div className="ex-list">
                        {d.worst.map((c: any) => (
                            <div key={c.id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => ctx.go('sheet', { classId: c.id })}>
                                <div className="ex-row-m"><b>Lớp {c.name}</b><small>{c.absent} lượt vắng · {c.late} đi muộn</small></div><Badge tone={rateTone(c.rate, d.good_rate, d.warn_rate)}>{pct(c.rate)}</Badge>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <div className="ex-cols">
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Lớp chưa điểm danh ({dmy(d.date)})</h3>{d.unmarked.length > 0 && !d.is_weekend && <button className="ex-btn sm pri" onClick={remind}><Icon name="info" size={15} />Nhắc GVCN</button>}</div>
                    {d.unmarked.length === 0 ? <div className="ex-okbox"><Icon name="check" size={19} />Tất cả lớp đã điểm danh.</div> : (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{d.unmarked.map((c: any) => <button key={c.id} className="at-chip red" onClick={() => ctx.go('sheet', { classId: c.id })}>Lớp {c.name}</button>)}</div>
                    )}
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Học sinh vắng / muộn hôm nay</h3><button className="ex-btn sm" onClick={() => ctx.go('students')}>Xem học sinh</button></div>
                    {d.absent_today.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Không có học sinh vắng hoặc đi muộn.</p> : (
                        <div className="ex-list">{d.absent_today.map((s: any) => (
                            <div key={s.student_id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => ctx.go('students', { studentId: s.student_id })}>
                                <div className="ex-row-m"><b>{s.name}</b><small>{s.code} · Lớp {s.class_name}{s.note ? ` · ${s.note}` : ''}</small></div><Badge tone={ST[s.status]?.tone || 'slate'}>{ST[s.status]?.label}</Badge>
                            </div>
                        ))}</div>
                    )}
                </div>
            </div>

            <div className="ex-card">
                <div className="ex-card-h"><h3>Bản đồ nhiệt chuyên cần</h3><small>Mỗi ô là tỉ lệ chuyên cần của một lớp trong ngày – bấm để mở điểm danh</small></div>
                {!heat ? <Spinner /> : heat.dates.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Chưa có dữ liệu.</p> : (
                    <div className="at-heat"><table><thead><tr><th />{heat.dates.map((x: string) => <th key={x}>{dm(x)}</th>)}</tr></thead><tbody>
                    {heat.classes.map((c: any) => (
                        <tr key={c.id}><td className="l">{c.name}</td>{heat.dates.map((x: string) => {
                            const v = c.cells[x];
                            const k = v == null ? 'n' : v >= d.good_rate ? 'g' : v >= d.warn_rate ? 'a' : 'r';
                            return <td key={x}><button className={`at-cell ${k}`} disabled={v == null} title={v == null ? 'Chưa điểm danh' : `${v}%`} onClick={() => ctx.go('sheet', { classId: c.id, date: x })}>{v == null ? '·' : Math.round(v)}</button></td>;
                        })}</tr>
                    ))}
                    </tbody></table></div>
                )}
            </div>
        </div>
    );
}