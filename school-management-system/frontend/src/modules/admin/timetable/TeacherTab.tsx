'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Bar, Empty, Kpi, Spinner } from '@/modules/admin/exams/ui';
import { errMsg } from '@/modules/admin/exams/lib';
import { DAY, cellStyle, key } from './lib';
import type { TtCtx } from './types';

export default function TeacherTab({ ctx }: { ctx: TtCtx }) {
    const toast = useToast();
    const [list, setList] = useState<any[] | null>(null);
    const [q, setQ] = useState('');
    const [d, setD] = useState<any>(null);
    const periods: any[] = ctx.meta.periods; const days: number[] = ctx.meta.days;
    const tid = ctx.teacherId;

    useEffect(() => { adminTimetable.teachers().then(setList).catch((e) => { toast.error('Không tải được giáo viên', errMsg(e)); setList([]); }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ctx.tick]);
    useEffect(() => {
        setD(null);
        if (tid) adminTimetable.teacherGrid(tid).then(setD).catch((e) => toast.error('Không tải được thời khóa biểu giáo viên', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tid, ctx.tick]);

    const shown = useMemo(() => (list || []).filter((t) => !q || `${t.full_name} ${t.code} ${t.main_subject || ''}`.toLowerCase().includes(q.toLowerCase())), [list, q]);
    const max = Math.max(1, ...(list || []).map((t) => Number(t.periods)));
    const map = useMemo(() => { const m = new Map<string, any>(); (d?.cells || []).forEach((c: any) => m.set(key(Number(c.weekday), Number(c.period)), c)); return m; }, [d]);
    const total = d?.cells?.length || 0; const slots = days.length * periods.length;

    return (
        <div className="ex-fadein tt-two">
            <div className="ex-card">
                <input className="ex-in" placeholder="Tìm giáo viên, mã, môn…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
                {!list ? <Spinner /> : <div className="ex-list" style={{ maxHeight: 640, overflowY: 'auto' }}>{shown.map((t) => (
                    <div key={t.id} className="ex-row" style={{ cursor: 'pointer', ...(t.id === tid ? { borderColor: 'var(--ex-pri)', background: 'var(--ex-pri-soft)' } : {}) }} onClick={() => ctx.go('teacher', { teacherId: t.id })}>
                        <div className="ex-row-m"><b>{t.full_name}</b><small>{t.main_subject || t.code}{t.homeroom ? ` · GVCN ${t.homeroom}` : ''}</small><Bar value={(Number(t.periods) * 100) / max} /></div>
                        <b>{t.periods}</b>
                    </div>))}</div>}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {!tid ? <div className="ex-card"><Empty icon="users" title="Chọn một giáo viên" text="Xem lịch dạy cả tuần, các lớp được phân công và số tiết trống." /></div> : !d ? <Spinner /> : (
                    <>
                        <div className="ex-kpis">
                            <Kpi tone="indigo" icon="list" label="Tiết dạy/tuần" value={total} hint={`${slots - total} tiết trống`} />
                            <Kpi tone="cyan" icon="users" label="Số lớp dạy" value={d.assignments.length ? new Set(d.assignments.map((a: any) => a.class_id)).size : 0} />
                            <Kpi tone="violet" icon="check" label="Chủ nhiệm" value={d.homeroom || '—'} />
                        </div>
                        <div className="ex-card" style={{ padding: 14 }}>
                            <div className="ex-card-h" style={{ padding: '0 6px' }}><h3>{d.teacher.full_name}</h3><small>{d.teacher.main_subject} · {d.teacher.code}</small></div>
                            <div className="tt-wrap" style={{ border: 0 }}><table className="tt-grid"><thead><tr><th />{days.map((dd) => <th key={dd}>{DAY[dd]}</th>)}</tr></thead><tbody>
                            {periods.map((p) => (<tr key={p.id}><td className="p">Tiết {p.id}<small>{p.start_time}–{p.end_time}</small></td>
                                {days.map((dd) => { const c = map.get(key(dd, p.id)); return (
                                    <td key={dd}><button className={`tt-cell ${c ? 'f' : 'ro'}`} style={c ? cellStyle(c.color) : undefined} onClick={() => c && ctx.go('class', { classId: Number(c.class_id) })} disabled={!c}>
                                        {c ? <><b>{c.class_name}</b><small>{c.subject}{c.room ? ` · ${c.room}` : ''}</small></> : <small>Trống</small>}</button></td>); })}</tr>))}
                            </tbody></table></div>
                        </div>
                        <div className="ex-card">
                            <div className="ex-card-h"><h3>Phân công giảng dạy</h3></div>
                            <div>{d.assignments.map((a: any) => <span key={`${a.class_id}-${a.subject}`} className="at-chip" style={{ margin: '3px 6px 3px 0' }} onClick={() => ctx.go('class', { classId: Number(a.class_id) })}>{a.class_name} · {a.subject} <Badge tone="indigo">{a.periods}</Badge></span>)}</div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}