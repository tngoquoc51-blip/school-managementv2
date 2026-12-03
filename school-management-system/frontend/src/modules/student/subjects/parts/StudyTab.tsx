// Đặt tại: frontend/src/modules/student/subjects/parts/StudyTab.tsx
'use client';
import { ATT_LABEL, HW_STATUS, WEEKDAY, dmy, dmyHm, fmt, hm, subjColor } from '../format';
import { Card } from '../ui';

export default function StudyTab({ d }: { d: any }) {
    const color = subjColor(d.subject.color);
    const slots: any[] = d.timetable.slots; const periods: any[] = d.timetable.periods;
    const hw = d.homework.summary, at = d.attendance;
    const today = new Date().toISOString().slice(0, 10);
    const up = d.exams.filter((e: any) => e.exam_date >= today); const past = d.exams.filter((e: any) => e.exam_date < today);
    return (
        <>
            <div className="sb-cols sb-c2">
                <Card title="Lịch học môn này" right={<span className="sb-meta">{d.subject.periods} tiết/tuần</span>}>
                    {slots.length === 0 ? <div className="sb-empty">Chưa xếp thời khóa biểu.</div> : (
                        <div className="sb-tt">
                            <div className="h" />{[2, 3, 4, 5, 6, 7].map((w) => <div key={w} className="h">{WEEKDAY[w]}</div>)}
                            {periods.map((p) => (
                                <div key={p.id} style={{ display: 'contents' }}>
                                    <div className="p">Tiết {p.id}<br /><small>{hm(p.start_time)}</small></div>
                                    {[2, 3, 4, 5, 6, 7].map((w) => slots.some((s) => s.weekday === w && s.period === p.id)
                                        ? <div key={w} className="u" style={{ background: color }}>{d.subject.code}</div> : <div key={w} />)}
                                </div>
                            ))}
                        </div>
                    )}
                    <p className="sb-meta" style={{ marginTop: 10 }}>Giáo viên: <b>{d.teacher.name ?? '—'}</b>{d.teacher.code ? ` (${d.teacher.code})` : ''} · <a href="/student/schedule">Xem lịch học đầy đủ →</a></p>
                </Card>
                <Card title="Lịch thi môn này">
                    {d.exams.length === 0 ? <div className="sb-empty">Chưa có lịch thi.</div> : (
                        <div className="sb-rows">
                            {[...up, ...past.reverse()].map((e: any, i: number) => (
                                <div key={i} className="sb-row"><div><b>{e.period_name}</b><span className="s">{e.exam_format} · {e.duration_minutes} phút · {hm(e.start_time)}</span></div>
                                    <span className={`sb-tag ${e.exam_date >= today ? 'w' : ''}`}>{dmy(e.exam_date)}{e.exam_date >= today ? ' · sắp tới' : ''}</span></div>
                            ))}
                        </div>
                    )}
                    <p className="sb-meta" style={{ marginTop: 10 }}><a href="/student/exams">Xem lịch thi đầy đủ →</a></p>
                </Card>
            </div>

            <Card title="Bài tập môn này" right={<a className="sb-btn sm" href="/student/homework">Mở trang Bài tập →</a>}>
                {hw && hw.total > 0 && (
                    <div className="sb-parts" style={{ marginBottom: 14 }}>
                        <div className="sb-part"><span>Tổng số</span><b>{hw.total}</b></div>
                        <div className="sb-part"><span>Đã nộp</span><b>{hw.submitted ?? 0}</b></div>
                        <div className="sb-part"><span>Đang chờ nộp</span><b className="sb-score lo" style={{ fontSize: 26 }}>{hw.open_n ?? 0}</b></div>
                        <div className="sb-part"><span>Quá hạn chưa nộp</span><b className="sb-score bad" style={{ fontSize: 26 }}>{hw.missed ?? 0}</b></div>
                        <div className="sb-part fin"><span>Điểm bài tập TB</span><b>{hw.avg10 === null ? '—' : fmt(hw.avg10)}</b></div>
                    </div>
                )}
                {d.homework.rows.length === 0 ? <div className="sb-empty">Chưa có bài tập nào.</div> : (
                    <div className="sb-rows">{d.homework.rows.map((h: any) => (
                        <div key={h.id} className="sb-row"><div><b>{h.title}</b><span className="s">Hạn nộp {dmyHm(h.due_at)}{h.is_late ? ' · nộp muộn' : ''}</span></div>
                            <span className={`sb-tag ${h.my_status ? 'g' : new Date(h.due_at) < new Date() ? 'r' : 'w'}`}>
                                {h.my_status ? `${HW_STATUS[h.my_status] ?? h.my_status}${h.score !== null ? ` · ${fmt(Number(h.score))}/${fmt(Number(h.max_score), 0)}` : ''}` : new Date(h.due_at) < new Date() ? 'Chưa nộp (quá hạn)' : 'Chờ nộp'}</span></div>
                    ))}</div>
                )}
            </Card>

            <Card title="Chuyên cần môn này" right={<a className="sb-btn sm" href="/student/attendance">Mở trang Chuyên cần →</a>}>
                {at.total === 0 ? <div className="sb-empty">Chưa có dữ liệu điểm danh.</div> : (
                    <>
                        <div className="sb-parts" style={{ marginBottom: 14 }}>
                            <div className="sb-part fin"><span>Tỷ lệ có mặt</span><b>{at.rate}%</b></div>
                            <div className="sb-part"><span>Có mặt</span><b>{at.present}</b></div><div className="sb-part"><span>Đi muộn</span><b>{at.late}</b></div>
                            <div className="sb-part"><span>Nghỉ có phép</span><b>{at.excused}</b></div><div className="sb-part"><span>Nghỉ không phép</span><b className="sb-score bad" style={{ fontSize: 26 }}>{at.unexcused}</b></div>
                        </div>
                        {d.absences.length > 0 && <div className="sb-rows">{d.absences.map((a: any, i: number) => (
                            <div key={i} className="sb-row"><div><b>{dmy(a.att_date)} · tiết {a.period}</b><span className="s">{a.note || '—'}</span></div><span className={`sb-tag ${a.status === 'unexcused' ? 'r' : 'w'}`}>{ATT_LABEL[a.status] ?? a.status}</span></div>))}</div>}
                    </>
                )}
            </Card>
        </>
    );
}