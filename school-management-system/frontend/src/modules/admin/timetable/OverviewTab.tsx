'use client';

import { useEffect, useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Badge, Bar, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg } from '@/modules/admin/exams/lib';
import { DAY, REQ_KIND, REQ_STATUS, cellStyle } from './lib';
import type { TtCtx } from './types';

export default function OverviewTab({ ctx }: { ctx: TtCtx }) {
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');
    useEffect(() => { setErr(''); adminTimetable.overview().then(setD).catch((e) => setErr(errMsg(e))); }, [ctx.tick]);

    if (err) return <div className="ex-card"><Empty icon="alert" title="Không tải được tổng quan" text={err} /></div>;
    if (!d) return <Spinner />;
    const k = d.kpi; const pct = k.slots ? Math.round((k.filled * 100) / k.slots) : 0;
    const maxLoad = Math.max(1, ...d.loads.map((l: any) => Number(l.periods)));
    const cur = d.now.period ? d.periods.find((p: any) => p.id === d.now.period) : null;

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="ex-kpis">
                <Kpi tone={k.classes_full === k.classes ? 'green' : 'amber'} icon="check" label="Lớp đã đủ thời khóa biểu" value={`${k.classes_full}/${k.classes}`} hint={`${k.filled}/${k.slots} tiết đã xếp (${pct}%)`} />
                <Kpi tone={k.clashes ? 'red' : 'green'} icon={k.clashes ? 'alert' : 'check'} label="Trùng giờ giáo viên" value={k.clashes} hint={k.clashes ? 'Cần xử lý ngay' : 'Không có xung đột'} />
                <Kpi tone={k.quota ? 'amber' : 'green'} icon="list" label="Môn lệch số tiết/tuần" value={k.quota} hint={k.quota ? 'Thiếu hoặc thừa so với định mức' : 'Đúng định mức'} />
                <Kpi tone={k.pending ? 'amber' : 'violet'} icon="swap" label="Yêu cầu đổi tiết chờ duyệt" value={k.pending} />
                <Kpi tone="indigo" icon="users" label="Giáo viên" value={k.teachers} hint={`TB ${k.avg_load} tiết/tuần · cao nhất ${k.max_load} · ${k.teachers_idle} chưa có tiết`} />
            </div>

            <div className="ex-cols">
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Đang diễn ra</h3><small>{d.now.weekday <= 7 ? `${DAY[d.now.weekday]} · ${d.now.time}` : 'Chủ nhật'}</small></div>
                    {!cur ? <Empty icon="calendar" title="Hiện không trong giờ học" text="Khi đến giờ của các tiết, danh sách lớp đang học sẽ hiện ở đây." /> : (
                        <>
                            <div className="ex-note" style={{ marginBottom: 12 }}><Icon name="info" size={18} /><span>Tiết {cur.id} ({cur.start_time}–{cur.end_time}): {d.now.lessons.length} lớp đang học</span></div>
                            <div>{d.now.lessons.map((l: any) => <span key={l.class_name} className="tt-chip" style={cellStyle(l.color)}>{l.class_name} · {l.subject}<small style={{ color: 'var(--ex-mut)' }}>{l.teacher}</small></span>)}</div>
                        </>
                    )}
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Tiến độ theo khối</h3></div>
                    <div className="ex-list">{d.by_grade.map((g: any) => { const p = g.slots ? Math.round((g.filled * 100) / g.slots) : 0; return (
                        <div key={g.grade} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 52px', gap: 12, alignItems: 'center' }}><b>Khối {g.grade}</b><Bar value={p} tone={p >= 100 ? 'green' : p > 0 ? 'amber' : 'red'} /><b>{p}%</b></div>); })}</div>
                    <div className="ex-card-h" style={{ marginTop: 18 }}><h3>Lớp</h3><small>Bấm để mở thời khóa biểu</small></div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{d.classes.map((c: any) => <button key={c.id} className={`at-chip ${c.filled < c.slots ? 'red' : ''}`} style={{ background: c.filled >= c.slots ? undefined : undefined }} onClick={() => ctx.go('class', { classId: c.id })}>{c.name} {c.filled}/{c.slots}</button>)}</div>
                </div>
            </div>

            <div className="ex-cols">
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Khối lượng dạy của giáo viên</h3><button className="ex-btn sm" onClick={() => ctx.go('teacher')}>Xem tất cả</button></div>
                    <div className="ex-list">{d.loads.map((l: any) => (
                        <div key={l.id} className="ex-row" style={{ cursor: 'pointer' }} onClick={() => ctx.go('teacher', { teacherId: l.id })}>
                            <div className="ex-row-m"><b>{l.full_name}</b><small>{l.code}</small></div>
                            <div className="ex-prog" style={{ minWidth: 220 }}><Bar value={(Number(l.periods) * 100) / maxLoad} /><span>{l.periods} tiết</span></div>
                        </div>))}</div>
                </div>
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Yêu cầu đổi tiết</h3><button className="ex-btn sm" onClick={() => ctx.go('requests')}>Xem tất cả</button></div>
                    {d.recent_requests.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Không có yêu cầu nào đang chờ duyệt.</p> : (
                        <div className="ex-list">{d.recent_requests.map((r: any) => (
                            <div key={r.id} className="ex-row"><div className="ex-row-m"><b>{r.teacher} · {REQ_KIND[r.kind] || r.kind}</b><small>Lớp {r.class_name} · {r.subject} · {dmy(r.att_date)} tiết {r.period}</small></div><Badge tone={REQ_STATUS[r.status]?.tone || 'slate'}>{REQ_STATUS[r.status]?.label}</Badge></div>))}</div>
                    )}
                </div>
            </div>
        </div>
    );
}