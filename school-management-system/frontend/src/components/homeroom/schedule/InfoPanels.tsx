'use client';

import { useEffect, useState } from 'react';
import { scheduleApi } from './api';
import { useToast } from './Toast';
import type { AuditRow, Exam, Stats, TeacherRow } from './types';
import { AUDIT_LABEL, WEEKDAY_SHORT, colorVars, dmy, initials } from './util';

function useLoad<T>(fn: () => Promise<T>, deps: unknown[], title: string) {
    const toast = useToast();
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    useEffect(() => {
        let alive = true;
        setLoading(true);
        fn()
            .then((d) => alive && setData(d))
            .catch((e: any) => alive && toast.error(title, e.message))
            .finally(() => alive && setLoading(false));
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    return { data, loading };
}

const Loading = () => <div className="hrs-loading"><span className="hrs-spinner" /> Đang tải…</div>;

export function TeachersPanel({ classId, refreshKey }: { classId: number; refreshKey: number }) {
    const { data, loading } = useLoad<TeacherRow[]>(() => scheduleApi.teachers(classId), [classId, refreshKey], 'Không tải được danh sách giáo viên');
    if (loading || !data) return <Loading />;
    return (
        <section className="hrs-panel">
            <div className="hrs-panel__head"><div><h3>Giáo viên bộ môn của lớp</h3><p className="hrs-muted">{data.length} môn học · liên hệ nhanh khi cần trao đổi.</p></div></div>
            <div className="hrs-cards">
                {data.map((t) => (
                    <article key={t.cs_id} className="hrs-person" style={colorVars(t.color)}>
                        <span className="hrs-avatar hrs-avatar--lg">{initials(t.name)}</span>
                        <div>
                            <b>{t.name}</b>{t.is_homeroom && <span className="hrs-chip hrs-chip--info">GVCN</span>}
                            <p className="hrs-person__subject">{t.subject}</p>
                            <p className="hrs-muted">{t.phone ? <a href={`tel:${t.phone}`}>{t.phone}</a> : 'Chưa có SĐT'}{t.email ? <> · <a href={`mailto:${t.email}`}>{t.email}</a></> : ''}</p>
                            <p className="hrs-muted hrs-small">{t.scheduled}/{t.required} tiết/tuần{t.scheduled !== t.required ? ' · chưa khớp chương trình' : ''}</p>
                        </div>
                    </article>
                ))}
            </div>
        </section>
    );
}

export function StatsPanel({ classId, refreshKey }: { classId: number; refreshKey: number }) {
    const { data, loading } = useLoad<Stats>(() => scheduleApi.stats(classId), [classId, refreshKey], 'Không tải được thống kê');
    if (loading || !data) return <Loading />;
    const max = Math.max(1, ...data.subjects.map((s) => Math.max(s.required, s.scheduled)));
    return (
        <section className="hrs-panel">
            <div className="hrs-panel__head"><div><h3>Thống kê thời khóa biểu</h3><p className="hrs-muted">{data.total_lessons} tiết/tuần · tối đa {data.max_same_day} tiết cùng môn mỗi ngày.</p></div></div>
            {data.warnings.length > 0 ? (
                <div className="hrs-alert hrs-alert--warn"><b>Cần lưu ý ({data.warnings.length})</b><ul>{data.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>
            ) : <div className="hrs-alert hrs-alert--ok">Thời khóa biểu hợp lệ: đủ số tiết từng môn, không vượt giới hạn mỗi ngày.</div>}

            <div className="hrs-two">
                <div className="hrs-card">
                    <h4>Số tiết từng môn</h4>
                    {data.subjects.map((s) => (
                        <div key={s.subject} className="hrs-bar" style={colorVars(s.color)}>
                            <span>{s.subject}</span>
                            <div className="hrs-bar__track"><i style={{ width: `${(s.scheduled / max) * 100}%` }} /><u style={{ left: `${(s.required / max) * 100}%` }} title="Theo chương trình" /></div>
                            <b>{s.scheduled}/{s.required}</b>
                        </div>
                    ))}
                </div>
                <div className="hrs-card">
                    <h4>Khối lượng theo ngày</h4>
                    {data.days.map((d) => (
                        <div key={d.weekday} className="hrs-day">
                            <b>{WEEKDAY_SHORT[d.weekday]}</b>
                            <span>{d.subjects.join(' · ')}</span>
                            <em>{d.lessons} tiết</em>
                        </div>
                    ))}
                    <h4 className="hrs-mt">Số tiết của từng giáo viên (tại lớp này)</h4>
                    {data.teachers.map((t) => <div key={t.teacher_id} className="hrs-day"><b>{t.name}</b><span /><em>{t.periods} tiết</em></div>)}
                </div>
            </div>
        </section>
    );
}

export function ExamsPanel({ classId, refreshKey }: { classId: number; refreshKey: number }) {
    const { data, loading } = useLoad<Exam[]>(() => scheduleApi.exams(classId), [classId, refreshKey], 'Không tải được lịch thi');
    if (loading || !data) return <Loading />;
    const today = new Date().toISOString().slice(0, 10);
    return (
        <section className="hrs-panel">
            <div className="hrs-panel__head"><div><h3>Lịch thi của khối</h3><p className="hrs-muted">{data.length} bài thi đã công bố.</p></div></div>
            {data.length === 0 ? <div className="hrs-empty">Chưa có lịch thi được công bố.</div> : (
                <div className="hrs-tablewrap">
                    <table className="hrs-table">
                        <thead><tr><th>Ngày</th><th>Giờ</th><th>Môn</th><th>Kỳ thi</th><th>Hình thức</th><th>Ghi chú</th></tr></thead>
                        <tbody>
                        {data.map((e) => (
                            <tr key={e.id} className={e.date < today ? 'is-past' : ''}>
                                <td>{dmy(e.date)}</td>
                                <td>{e.start}–{e.end} ({e.duration}′)</td>
                                <td><span className="hrs-dot" style={colorVars(e.color)} />{e.subject}</td>
                                <td>{e.period_name}</td>
                                <td>{e.format}</td>
                                <td>{e.note || '—'}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

export function AuditPanel({ classId, refreshKey }: { classId: number; refreshKey: number }) {
    const { data, loading } = useLoad<AuditRow[]>(() => scheduleApi.audit(classId), [classId, refreshKey], 'Không tải được nhật ký');
    if (loading || !data) return <Loading />;
    return (
        <section className="hrs-panel">
            <div className="hrs-panel__head"><div><h3>Nhật ký thay đổi thời khóa biểu</h3><p className="hrs-muted">Mọi thay đổi do giáo vụ thực hiện đối với lớp này.</p></div></div>
            {data.length === 0 ? <div className="hrs-empty">Chưa có thay đổi nào được ghi nhận.</div> : (
                <ol className="hrs-timeline">
                    {data.map((a) => (
                        <li key={a.id}>
                            <time>{a.created_at.slice(8, 10)}/{a.created_at.slice(5, 7)}/{a.created_at.slice(0, 4)} {a.created_at.slice(11, 16)}</time>
                            <b>{AUDIT_LABEL[a.action] || a.action}</b>
                            <span>
                {a.weekday ? `${WEEKDAY_SHORT[a.weekday] || ''} · tiết ${a.period} · ` : ''}
                                {a.old_label ? `${a.old_label} → ` : ''}{a.new_label || ''}
              </span>
                            <small>{a.staff_name}{a.note ? ` — ${a.note}` : ''}</small>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}