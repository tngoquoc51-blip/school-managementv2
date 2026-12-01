'use client';

import { useEffect, useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Badge, Empty, Spinner } from '@/modules/admin/exams/ui';
import { errMsg } from '@/modules/admin/exams/lib';
import { DAY } from './lib';
import type { TtCtx } from './types';

export default function CheckTab({ ctx }: { ctx: TtCtx }) {
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');
    useEffect(() => { setD(null); adminTimetable.check().then(setD).catch((e) => setErr(errMsg(e))); }, [ctx.tick]);
    if (err) return <div className="ex-card"><Empty icon="alert" title="Không kiểm tra được" text={err} /></div>;
    if (!d) return <Spinner />;
    const ok = !d.clashes.length && !d.quota.length && !d.empty.length;

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {ok && <div className="ex-okbox"><Icon name="check" size={20} />Thời khóa biểu hợp lệ: không trùng giờ giáo viên, đủ số tiết mỗi môn, mọi lớp đã kín lịch.</div>}
            <div className="ex-card">
                <div className="ex-card-h"><h3>Giáo viên bị trùng giờ</h3><Badge tone={d.clashes.length ? 'red' : 'green'}>{d.clashes.length}</Badge></div>
                {d.clashes.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Không có giáo viên nào dạy hai lớp cùng lúc.</p> : <div className="ex-alerts">{d.clashes.map((c: any, i: number) => (
                    <div key={i} className="ex-alert error"><Icon name="alert" size={17} /><span><b>{c.teacher}</b> dạy {c.n} lớp cùng lúc vào {DAY[Number(c.weekday)]} tiết {c.period}: {c.classes}</span></div>))}</div>}
            </div>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Môn lệch số tiết/tuần</h3><Badge tone={d.quota.length ? 'amber' : 'green'}>{d.quota.length}</Badge></div>
                {d.quota.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Tất cả môn đúng định mức.</p> : (
                    <div className="ex-tw"><table className="ex-t"><thead><tr><th>Lớp</th><th>Môn</th><th>Giáo viên</th><th>Đã xếp</th><th>Định mức</th><th /></tr></thead><tbody>{d.quota.map((q: any, i: number) => (
                        <tr key={i}><td><b>{q.class_name}</b></td><td>{q.subject}</td><td>{q.teacher || '—'}</td><td><Badge tone={Number(q.got) < Number(q.req) ? 'amber' : 'red'}>{q.got}</Badge></td><td>{q.req}</td>
                            <td><div className="ex-acts"><button className="ex-btn sm" onClick={() => ctx.go('class', { classId: Number(q.class_id) })}>Mở lớp</button></div></td></tr>))}</tbody></table></div>
                )}
            </div>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Lớp chưa kín thời khóa biểu</h3><Badge tone={d.empty.length ? 'amber' : 'green'}>{d.empty.length}</Badge></div>
                {d.empty.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Mọi lớp đã kín lịch.</p> : <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>{d.empty.map((c: any) => <button key={c.class_id} className="at-chip red" onClick={() => ctx.go('class', { classId: c.class_id })}>Lớp {c.class_name}: {c.filled}/{c.slots}</button>)}</div>}
            </div>
        </div>
    );
}