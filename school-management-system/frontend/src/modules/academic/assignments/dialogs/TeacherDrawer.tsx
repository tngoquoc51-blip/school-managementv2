// Đặt tại: frontend/src/modules/academic/assignments/dialogs/TeacherDrawer.tsx
'use client';
import { useEffect, useState } from 'react';
import { asg } from '../api';
import { Ctx, Drawer, Level, LoadBar, Skel, WEEKDAY, subjColor } from '../ui';

export default function TeacherDrawer({ id, ctx, onClose }: { id: number; ctx: Ctx; onClose: () => void }) {
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');
    useEffect(() => { setD(null); asg.teacher(id, ctx.year).then(setD).catch((e) => setErr(e.message)); }, [id, ctx.year, ctx.rev]);
    const t = d?.teacher;
    return (
        <Drawer title={t ? t.full_name : 'Đang tải…'} sub={t ? `${t.code} · Môn chính: ${t.main_subject ?? '—'}${t.homeroom ? ` · GVCN lớp ${t.homeroom.name}` : ''}` : undefined} onClose={onClose}>
            {err && <div className="as-err">{err}</div>}
            {!d && !err && <Skel rows={5} />}
            {d && (
                <>
                    <div className="as-kv">
                        <div><span>Tiết / tuần</span><b>{t.periods}</b></div><div><span>Số lớp</span><b>{t.classes}</b></div>
                        <div><span>Đã xếp TKB</span><b>{d.placed}</b></div><div><span>Mức tải</span><Level level={t.level} /></div>
                    </div>
                    <LoadBar periods={t.periods} limits={ctx.meta.limits} />
                    <div className="as-card" style={{ margin: 0 }}>
                        <header><h3>Các lớp đang phụ trách</h3><button className="as-btn sm pri" onClick={() => ctx.openBulk({ teacher_id: t.id, subject_id: t.main_subject_id })}>+ Nhận thêm lớp</button></header>
                        {d.assignments.length === 0 ? <div className="as-empty">Chưa được phân công lớp nào.</div> : (
                            <div className="as-tw"><table className="as-t" style={{ minWidth: 0 }}><tbody>
                            {d.assignments.map((a: any) => (
                                <tr key={a.cs_id}><td><b>Lớp {a.class_name}</b><span className="as-sub">{a.subject}</span></td><td className="n">{a.periods} tiết</td>
                                    <td className="n"><button className="as-btn sm" onClick={() => ctx.openReassign(a.cs_id)}>Chuyển lớp này</button></td></tr>))}
                            </tbody></table></div>
                        )}
                    </div>
                    <div className="as-card" style={{ margin: 0 }}>
                        <header><h3>Thời khóa biểu tuần</h3></header>
                        <div className="as-grid">
                            <div className="h" />{d.weekdays.map((w: number) => <div key={w} className="h">{WEEKDAY[w]}</div>)}
                            {d.periods.map((p: any) => (
                                <FragmentRow key={p.id} p={p} weekdays={d.weekdays} grid={d.grid} />
                            ))}
                        </div>
                    </div>
                    <div className="as-chips">{d.qualified_subjects.map((s: any) => <span key={s.id} className="as-pill">Chuyên môn: {s.name}</span>)}</div>
                </>
            )}
        </Drawer>
    );
}

function FragmentRow({ p, weekdays, grid }: { p: any; weekdays: number[]; grid: any }) {
    return (
        <>
            <div className="p">Tiết {p.id}</div>
            {weekdays.map((w) => {
                const c = grid?.[w]?.[p.id];
                return c ? <div key={w} className="u" style={{ background: subjColor(c.color) }} title={`${c.subject} – lớp ${c.class_name}`}>{c.class_name}</div> : <div key={w} className="f">·</div>;
            })}
        </>
    );
}