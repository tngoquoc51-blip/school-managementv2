// Đặt tại: frontend/src/modules/academic/assignments/views/ClassesView.tsx
'use client';
import { useEffect, useState } from 'react';
import { asg } from '../api';
import AddSubjectModal from '../dialogs/AddSubjectModal';
import { Card, Ctx, Empty, Level, LoadBar, Skel, subjColor } from '../ui';

export default function ClassesView({ ctx }: { ctx: Ctx }) {
    const list = ctx.meta.classes.filter((c: any) => !ctx.grade || c.grade === ctx.grade);
    const [sel, setSel] = useState<number>(Number(ctx.nav.class_id) || list[0]?.id || 0);
    const [d, setD] = useState<any>(null);
    const [add, setAdd] = useState<any>(null);
    useEffect(() => { if (ctx.nav.class_id) setSel(Number(ctx.nav.class_id)); }, [ctx.nav.class_id]);
    useEffect(() => {
        if (!sel) return; setD(null);
        asg.classDetail(sel, ctx.year).then(setD).catch((e) => ctx.notify(false, e.message));
    }, [sel, ctx.year, ctx.rev]); // eslint-disable-line

    const remove = async (r: any) => {
        if (!window.confirm(`Gỡ môn ${r.subject} khỏi lớp ${d.class.name}?`)) return;
        try { const x = await asg.removeSubject(r.id); ctx.notify(true, x.message); ctx.changed(); } catch (e: any) { ctx.notify(false, e.message); }
    };
    return (
        <div className="as-cols as-c23">
            <Card title={`Danh sách lớp (${list.length})`}>
                <div className="as-cl">{list.map((c: any) => (
                    <button key={c.id} className={sel === c.id ? 'on' : ''} onClick={() => setSel(c.id)}>
                        <div><b>Lớp {c.name}</b><small>GVCN: {c.homeroom ?? '—'} · {c.students} HS</small></div>
                        <span className={`as-pill ${c.subjects === 0 ? 'r' : ''}`}>{c.subjects} môn</span>
                    </button>))}</div>
            </Card>
            <div>
                {!d ? <Skel rows={6} /> : (
                    <Card title={`Lớp ${d.class.name} · ${d.total_periods} tiết/tuần`} right={<span className="as-sub">GVCN: {d.class.homeroom ?? '—'} · {d.class.students} học sinh</span>}>
                        {d.rows.length === 0 ? <Empty text="Lớp này chưa được phân công môn học nào." /> : (
                            <div className="as-tw"><table className="as-t">
                                <thead><tr><th>Môn học</th><th className="n">Tiết</th><th>Giáo viên</th><th>Tải của GV</th><th>TKB</th><th /></tr></thead>
                                <tbody>{d.rows.map((r: any) => (
                                    <tr key={r.id}>
                                        <td><span className="as-dot" style={{ background: subjColor(r.color) }} /><b>{r.subject}</b></td>
                                        <td className="n">{r.periods}</td>
                                        <td><button className="as-chip" onClick={() => ctx.openTeacher(r.teacher_id)}>{r.teacher}</button><span className="as-sub">{r.teacher_code}
                                            {!r.qualified && <b style={{ color: '#be123c' }}> · Sai chuyên môn</b>}{r.conflict && <b style={{ color: '#be123c' }}> · Trùng lịch</b>}</span></td>
                                        <td style={{ minWidth: 130 }}><LoadBar periods={r.teacher_load} limits={ctx.meta.limits} /></td>
                                        <td><span className={`as-pill ${r.placed >= r.periods ? 'g' : 'a'}`}>{r.placed}/{r.periods}</span></td>
                                        <td className="n" style={{ whiteSpace: 'nowrap' }}>
                                            <button className="as-btn sm" onClick={() => ctx.openReassign(r.id)}>Đổi GV</button>{' '}
                                            <button className="as-btn sm bad" onClick={() => remove(r)} title="Gỡ môn khỏi lớp">Gỡ</button></td>
                                    </tr>))}</tbody>
                            </table></div>
                        )}
                        {d.missing.length > 0 && (
                            <div style={{ marginTop: 14 }}>
                                <b>Môn còn thiếu của khối {d.class.grade}:</b>
                                <div className="as-chips" style={{ marginTop: 8 }}>{d.missing.map((m: any) => <button key={m.id} className="as-chip add" onClick={() => setAdd(m)}>+ {m.name}</button>)}</div>
                            </div>
                        )}
                    </Card>
                )}
            </div>
            {add && d && <AddSubjectModal classId={d.class.id} className={d.class.name} subject={add} ctx={ctx} onClose={() => setAdd(null)} />}
        </div>
    );
}