'use client';
import { useEffect, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { WEEKDAY, num } from './format';
import { Bar, Empty, Icon, Skeleton, useUI } from './ui';
import type { Profile, Teacher } from './types';

export default function ClassTeaching({ p, onChanged }: { p: Profile; onChanged: () => void }) {
    const { scope } = useBc();
    const { toast, confirm } = useUI();
    const [teachers, setTeachers] = useState<Teacher[] | null>(null);
    const c = p.class;
    useEffect(() => { cApi.teachers(scope.year_id).then((r) => setTeachers(r.data)).catch((e) => toast('error', 'Không tải được giáo viên', errMsg(e))); }, [scope.year_id, toast]);

    const assign = async (subjectId: number, subjectName: string, value: string) => {
        const teacherId = value ? Number(value) : null;
        const t = teachers?.find((x) => x.id === teacherId);
        let force = false;
        if (t && !t.subject_ids.includes(subjectId) && t.main_subject_id !== subjectId) {
            const ok = await confirm({ title: 'Giáo viên chưa khai báo dạy môn này', message: `${t.full_name} chưa được khai báo dạy môn ${subjectName}. BGH vẫn phân công?`, okText: 'Vẫn phân công' });
            if (!ok.ok) return; force = true;
        }
        try { await cApi.setSubjectTeacher(c.id, subjectId, teacherId, force); toast('success', teacherId ? 'Đã phân công giảng dạy' : 'Đã bỏ phân công', `${subjectName} · lớp ${c.name}`); onChanged(); }
        catch (e) { toast('error', 'Chưa phân công được', errMsg(e)); }
    };

    const periods = Array.from(new Set(p.timetable.map((t) => t.period))).sort((a, b) => a - b);
    const maxP = Math.max(5, ...periods);
    const cell = (wd: number, pr: number) => p.timetable.find((t) => t.weekday === wd && t.period === pr);
    const unassigned = p.subjects.filter((s) => !s.teacher_id).length;

    return (
        <div className="bc-stack">
            {unassigned > 0 && <div className="bc-callout warn"><Icon n="alert" /><div>Còn <b>{unassigned}</b> môn học của khối {c.grade} chưa phân công giáo viên cho lớp {c.name}.</div></div>}
            <section className="bc-card flush">
                <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Giáo viên bộ môn</h3><span className="bc-sub">Chọn giáo viên trong danh sách để phân công hoặc đổi người dạy</span></div>
                {!teachers ? <Skeleton rows={6} /> : (
                    <div className="bc-tablewrap"><table className="bc-table">
                        <thead><tr><th>Môn</th><th>Giáo viên phụ trách</th><th className="bc-num">Tiết/tuần</th><th className="bc-num">Đã xếp TKB</th><th className="bc-num">Điểm TB</th><th className="bc-num">Tỷ lệ đạt</th></tr></thead>
                        <tbody>{p.subjects.map((s) => (
                            <tr key={s.subject_id}>
                                <td><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: s.color, marginRight: 8 }} /><b>{s.name}</b></td>
                                <td style={{ minWidth: 260 }}>
                                    <select className="bc-sel" value={s.teacher_id ?? ''} onChange={(e) => assign(s.subject_id, s.name, e.target.value)} aria-label={`Giáo viên môn ${s.name}`}>
                                        <option value="">— Chưa phân công —</option>
                                        {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}{t.subject_ids.includes(s.subject_id) || t.main_subject_id === s.subject_id ? '' : ' (khác chuyên môn)'}</option>)}
                                    </select>
                                </td>
                                <td className="bc-num">{s.periods_per_week}</td>
                                <td className="bc-num">{s.class_subject_id ? <span className={s.scheduled < s.periods_per_week ? 'bc-chip expiring' : ''}>{s.scheduled}/{s.periods_per_week}</span> : '—'}</td>
                                <td className="bc-num">{num(s.avg, 2)}</td>
                                <td className="bc-num">{s.pass_rate !== null ? <><b>{s.pass_rate}%</b><Bar value={s.pass_rate} tone={s.pass_rate < 80 ? 'warn' : 'pri'} /></> : '—'}</td>
                            </tr>
                        ))}</tbody>
                    </table></div>
                )}
            </section>
            <section className="bc-card">
                <div className="hd"><h3>Thời khóa biểu</h3><a className="bc-btn sm" href="/bgh/timetable"><Icon n="calendar" /> Mở trang Thời khóa biểu</a></div>
                {p.timetable.length === 0 ? <Empty icon="calendar" title="Lớp chưa có thời khóa biểu" hint="Xếp thời khóa biểu ở mục Thời khóa biểu." /> : (
                    <div className="bc-tablewrap" style={{ padding: 2 }}>
                        <div className="bc-tkb">
                            <div className="hd">Tiết</div>{[2, 3, 4, 5, 6, 7].map((d) => <div key={d} className="hd">{WEEKDAY[d]}</div>)}
                            {Array.from({ length: maxP }, (_, i) => i + 1).map((pr) => (
                                <div key={`r${pr}`} style={{ display: 'contents' }}>
                                    <div className="pr">{pr}</div>
                                    {[2, 3, 4, 5, 6, 7].map((d) => { const x = cell(d, pr); return x ? <div key={d} className="cell" style={{ borderLeft: `4px solid ${x.color}` }}><b>{x.name}</b><span>{x.teacher || '—'}</span></div> : <div key={d} />; })}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}