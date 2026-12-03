'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import './dashboard.css';
import type { Dash } from './types';
import { dashboardService, errMsg } from './dashboardService';
import { Card, Empty, Progress, Ring, Skeleton, Toasts, dow, fmtDate, fmtTime } from './ui';
import TodoPanel from './TodoPanel';
import ClassDrawer from './ClassDrawer';

const QUICK = [
    { href: '/teacher/attendance', t: 'Điểm danh', d: 'Tiết hôm nay' },
    { href: '/teacher/lesson-log', t: 'Sổ đầu bài', d: 'Ghi tiết dạy' },
    { href: '/teacher/grades', t: 'Nhập điểm', d: 'Theo Thông tư 22' },
    { href: '/teacher/lesson-plan', t: 'Kế hoạch bài dạy', d: 'Soạn & nộp duyệt' },
    { href: '/teacher/homework', t: 'Bài tập', d: 'Giao & chấm' },
    { href: '/teacher/exams', t: 'Kiểm tra', d: 'Đề & bảng điểm' },
    { href: '/teacher/schedule', t: 'Thời khóa biểu', d: 'Đổi tiết, dạy bù' },
    { href: '/teacher/reports', t: 'Báo cáo', d: 'Chuyên môn' },
];
const PLAN_LABEL: Record<string, string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', revision: 'Cần sửa' };
const PHASE: Record<string, string> = { ongoing: 'Đang diễn ra', upcoming: 'Sắp tới', ended: 'Đã kết thúc' };
const NK: Record<string, string> = { announcement: 'Thông báo', schedule: 'Lịch dạy', attendance: 'Điểm danh', exam: 'Kiểm tra', finance: 'Tài chính', event: 'Sự kiện', system: 'Hệ thống' };

export default function TeacherDashboardScreen() {
    const [d, setD] = useState<Dash | null>(null);
    const [err, setErr] = useState(''); const [loading, setLoading] = useState(true);
    const [openClass, setOpenClass] = useState<number | null>(null);
    const [tab, setTab] = useState<'low' | 'absent'>('low');
    const [toasts, setToasts] = useState<{ id: number; type: 'ok' | 'err'; text: string }[]>([]);
    const nid = useRef(1);

    const notify = useCallback((type: 'ok' | 'err', text: string) => setToasts((t) => [...t, { id: nid.current++, type, text }]), []);
    const closeToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

    const load = useCallback(async (silent = false) => {
        if (!silent) setLoading(true);
        try { setD(await dashboardService.summary()); setErr(''); } catch (e) { setErr(errMsg(e)); } finally { setLoading(false); }
    }, []);

    useEffect(() => {
        load();
        const iv = setInterval(() => load(true), 60000);               // tự làm mới mỗi phút
        const vis = () => document.visibilityState === 'visible' && load(true);
        document.addEventListener('visibilitychange', vis);
        return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
    }, [load]);

    const [rej, setRej] = useState<{ id: number; name: string } | null>(null);
    const [reason, setReason] = useState('');
    const review = async (id: number, decision: 'approve' | 'reject', note?: string) => {
        try { await dashboardService.reviewLeave(id, decision, note); notify('ok', decision === 'approve' ? 'Đã duyệt đơn xin nghỉ.' : 'Đã từ chối đơn xin nghỉ.'); setRej(null); setReason(''); load(true); }
        catch (e) { notify('err', errMsg(e)); }
    };
    const readNotice = async (n: any) => {
        if (n.read) return;
        try { const r = await dashboardService.readNotice(n.id); setD((p) => (p ? { ...p, notices: r, kpi: { ...p.kpi, notices_unread: r.unread } } : p)); } catch (e) { notify('err', errMsg(e)); }
    };

    if (loading && !d) return <div className="td"><Skeleton h={120} /><div className="td-kpis">{[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} h={92} />)}</div><Skeleton h={320} /></div>;
    if (err && !d) return <div className="td"><div className="td-alert big"><b>Không tải được dữ liệu dashboard.</b><p>{err}</p><button className="td-btn" onClick={() => load()}>Thử lại</button></div></div>;
    if (!d) return null;

    const k = d.kpi, gw = d.grade_window;
    const hour = new Date().getHours(); const hello = hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    const maxTrend = Math.max(1, ...d.attendance_trend.map((x) => x.present + x.late + x.excused + x.unexcused));
    const maxWeek = Math.max(1, ...d.week_load);
    const kpis = [
        { l: 'Lớp đang dạy', v: k.classes, m: `${k.students} học sinh`, c: 'sky', href: '/teacher/classes' },
        { l: 'Tiết hôm nay', v: k.periods_today, m: k.periods_today ? `Còn ${k.periods_left} tiết` : 'Hôm nay không có tiết', c: 'blue', href: '/teacher/schedule' },
        { l: 'Điểm TB môn', v: k.gpa ?? '–', m: k.good_pct != null ? `${k.good_pct}% giỏi · ${k.weak_pct}% yếu` : 'Chưa có điểm', c: 'green', href: '/teacher/grades' },
        { l: 'Chưa nộp điểm danh', v: k.missing_att, m: k.missing_att ? '7 ngày gần nhất' : 'Đã nộp đủ', c: k.missing_att ? 'rose' : 'green', href: '/teacher/attendance' },
        { l: 'Chưa ghi sổ đầu bài', v: k.missing_log, m: k.missing_log ? '7 ngày gần nhất' : 'Đã ghi đủ', c: k.missing_log ? 'amber' : 'green', href: '/teacher/lesson-log' },
        { l: 'Thông báo mới', v: k.notices_unread, m: 'Từ nhà trường', c: 'violet', href: '/teacher/notifications' },
    ];

    return (
        <div className="td">
            <section className="td-hero">
                <div>
                    <p className="td-eyebrow">{dow(d.today)} · {fmtDate(d.today)} · Năm học {d.school_year} · Học kỳ {d.semester}</p>
                    <h1>{hello}, {d.teacher?.full_name || 'Thầy/Cô'}</h1>
                    <p className="td-sub">{d.teacher?.position}{d.teacher?.subject ? ` · Bộ môn ${d.teacher.subject}` : ''}{d.homeroom ? ` · Chủ nhiệm lớp ${d.homeroom.name}` : ''}</p>
                </div>
                <div className="td-hero-r">
                    {gw && <span className={`td-pill ${gw.status === 'open' ? 'ok' : 'mute'}`}>Nhập điểm HK{d.semester}: {gw.status === 'open' ? 'đang mở' : 'đang đóng'}{gw.status === 'open' && gw.closes_at ? ` · hạn ${fmtDate(gw.closes_at)}` : ''}</span>}
                    <button type="button" className="td-btn ghost" onClick={() => { load(true); notify('ok', 'Đã cập nhật dữ liệu mới nhất.'); }}>Làm mới</button>
                </div>
            </section>

            <div className="td-kpis">
                {kpis.map((x) => (
                    <Link key={x.l} href={x.href} className={`td-kpi ${x.c}`}>
                        <span>{x.l}</span><b>{x.v}</b><small>{x.m}</small>
                    </Link>
                ))}
            </div>

            <div className="td-grid">
                <Card title="Thời khóa biểu hôm nay" sub={`${k.periods_today} tiết · tuần này ${k.periods_week} tiết`} action={<Link href="/teacher/schedule" className="td-link">Xem tất cả</Link>} className="span-8">
                    {d.today_schedule.length === 0 ? <Empty text={d.weekday === 8 ? 'Hôm nay là Chủ nhật – không có tiết dạy.' : 'Hôm nay Thầy/Cô không có tiết dạy.'} /> : (
                        <ul className="td-sched">
                            {d.today_schedule.map((s) => (
                                <li key={s.period} className={s.phase}>
                                    <div className="td-per"><b>Tiết {s.period}</b><small>{s.start} – {s.end}</small></div>
                                    <div className="td-sched-m">
                                        <b>{s.subject} · {s.class_name}</b>
                                        <small>Phòng {s.room || '—'} · {s.students} học sinh</small>
                                        <div className="td-tags">
                                            <em className={`td-tag ${s.phase === 'ongoing' ? 'green' : s.phase === 'ended' ? 'mute' : 'sky'}`}>{PHASE[s.phase]}</em>
                                            {s.att.locked ? <em className="td-tag green">Đã nộp điểm danh</em> : s.att.marked ? <em className="td-tag amber">Đã điểm danh · chưa nộp</em> : s.phase !== 'upcoming' && <em className="td-tag rose">Chưa điểm danh</em>}
                                            {s.logged ? <em className="td-tag green">Đã ghi sổ</em> : s.phase === 'ended' && <em className="td-tag amber">Chưa ghi sổ</em>}
                                        </div>
                                    </div>
                                    <div className="td-sched-a">
                                        <Link href="/teacher/attendance" className="td-btn sm">Điểm danh</Link>
                                        <Link href="/teacher/lesson-log" className="td-btn sm ghost">Sổ đầu bài</Link>
                                        <button type="button" className="td-btn sm ghost" onClick={() => setOpenClass(s.class_id)}>Lớp</button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="td-week">
                        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((n, i) => (
                            <div key={n} className={d.weekday === i + 2 ? 'now' : ''}><i style={{ height: `${(d.week_load[i] / maxWeek) * 100}%` }} /><b>{d.week_load[i]}</b><span>{n}</span></div>
                        ))}
                    </div>
                </Card>

                <Card title="Cần xử lý" sub="Tự tổng hợp từ dữ liệu hệ thống" className="span-4">
                    {d.todo.length === 0 ? <Empty text="Không có việc tồn đọng. Làm tốt lắm!" /> : (
                        <ul className="td-todo-sys">
                            {d.todo.map((t) => (
                                <li key={t.key} className={t.level}><Link href={t.href}><b>{t.title}</b><small>{t.meta}</small></Link></li>
                            ))}
                        </ul>
                    )}
                </Card>

                <Card title="Các lớp đang dạy" sub="Điểm TBM, chuyên cần 30 ngày và tiến độ nhập điểm — bấm vào lớp để xem từng học sinh" className="span-12">
                    <div className="td-tbl-wrap">
                        <table className="td-tbl hover">
                            <thead><tr><th>Lớp</th><th>Sĩ số</th><th>Tiết/tuần</th><th>ĐTB</th><th>Giỏi</th><th>Yếu</th><th>Chuyên cần</th><th>Vắng KP</th><th>Tiến độ nhập điểm</th></tr></thead>
                            <tbody>
                            {d.classes.map((c) => (
                                <tr key={c.id} onClick={() => setOpenClass(c.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpenClass(c.id)}>
                                    <td><b>{c.name}</b>{c.homeroom && <em className="td-tag sky">GVCN</em>}</td>
                                    <td>{c.students}</td><td>{c.periods}</td>
                                    <td><b>{c.gpa ?? '–'}</b></td>
                                    <td>{c.good_pct != null ? c.good_pct + '%' : '–'}</td>
                                    <td className={c.weak_pct > 10 ? 'bad' : ''}>{c.weak_pct != null ? c.weak_pct + '%' : '–'}</td>
                                    <td style={{ minWidth: 110 }}>{c.att_rate == null ? '–' : <><small>{c.att_rate}%</small><Progress value={c.att_rate} color={c.att_rate < 92 ? '#f59e0b' : '#059669'} /></>}</td>
                                    <td className={c.unexcused > 5 ? 'bad' : ''}>{c.unexcused}</td>
                                    <td style={{ minWidth: 130 }}>{c.grade_done_pct == null ? <small>Chưa có bảng điểm</small> : <><small>{c.grade_done_pct}%{c.grade_missing ? ` · thiếu ${c.grade_missing}` : ''}</small><Progress value={c.grade_done_pct} color={c.grade_done_pct < 100 ? '#0ea5e9' : '#059669'} /></>}</td>
                                </tr>
                            ))}
                            {!d.classes.length && <tr><td colSpan={9} className="td-empty">Chưa được phân công lớp nào.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </Card>

                <Card title="Chuyên cần 7 ngày" sub="Lượt học sinh theo tiết dạy của bạn" className="span-5">
                    <div className="td-bars">
                        {d.attendance_trend.map((x) => {
                            const tot = x.present + x.late + x.excused + x.unexcused;
                            return (
                                <div key={x.date} title={`${fmtDate(x.date)}: ${x.present} có mặt, ${x.late} muộn, ${x.excused} có phép, ${x.unexcused} không phép`}>
                                    <div className="stack" style={{ height: `${(tot / maxTrend) * 100}%` }}>
                                        <i style={{ flex: x.unexcused, background: '#e11d48' }} /><i style={{ flex: x.excused, background: '#f59e0b' }} />
                                        <i style={{ flex: x.late, background: '#8b5cf6' }} /><i style={{ flex: x.present, background: '#0ea5e9' }} />
                                    </div>
                                    <span>{dow(x.date)}</span>
                                </div>
                            );
                        })}
                    </div>
                    <div className="td-legend"><span><i style={{ background: '#0ea5e9' }} />Có mặt</span><span><i style={{ background: '#8b5cf6' }} />Muộn</span><span><i style={{ background: '#f59e0b' }} />Có phép</span><span><i style={{ background: '#e11d48' }} />Không phép</span></div>
                </Card>

                <Card title="Học sinh cần chú ý" sub="Dữ liệu thật từng học sinh trong các lớp bạn dạy" className="span-7"
                      action={<div className="td-tabs"><button type="button" className={tab === 'low' ? 'on' : ''} onClick={() => setTab('low')}>Điểm thấp ({d.watch.low_grade.length})</button><button type="button" className={tab === 'absent' ? 'on' : ''} onClick={() => setTab('absent')}>Vắng nhiều ({d.watch.absent.length})</button></div>}>
                    {(tab === 'low' ? d.watch.low_grade : d.watch.absent).length === 0 ? <Empty text="Không có học sinh nào cần chú ý." /> : (
                        <ul className="td-watch">
                            {(tab === 'low' ? d.watch.low_grade : d.watch.absent).map((s: any) => (
                                <li key={s.id + '-' + tab} onClick={() => setOpenClass(s.class_id)}>
                                    <span className="av">{String(s.full_name).trim().split(' ').pop()?.[0]}</span>
                                    <div><b>{s.full_name}</b><small>{s.code} · Lớp {s.class_name}</small></div>
                                    {tab === 'low' ? <em className="td-tag rose">TBM {s.tbm}</em> : <em className="td-tag rose">{s.un} vắng KP · {s.late} muộn</em>}
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>

                {d.homeroom && (
                    <Card title={`Lớp chủ nhiệm ${d.homeroom.name}`} sub={`Phòng ${d.homeroom.room || '—'}`} className="span-5"
                          action={<button type="button" className="td-link" onClick={() => setOpenClass(d.homeroom!.class_id)}>Xem lớp</button>}>
                        <div className="td-hr">
                            <Ring value={d.homeroom.today ? Math.round((d.homeroom.today.present * 100) / d.homeroom.today.total) : null} color="#059669" />
                            <div><b>{d.homeroom.students}</b><small>Học sinh ({d.homeroom.male} nam · {d.homeroom.female} nữ)</small></div>
                            <div><b>{d.homeroom.gpa ?? '–'}</b><small>ĐTB lớp HK{d.semester}</small></div>
                            <div><b>{d.homeroom.today ? `${d.homeroom.today.unexcused + d.homeroom.today.excused}` : '–'}</b><small>Vắng hôm nay</small></div>
                        </div>
                        <h4 className="td-h4">Đơn xin nghỉ chờ duyệt ({k.leaves_pending})</h4>
                        {d.leaves.length === 0 ? <Empty text="Không có đơn chờ duyệt." /> : (
                            <ul className="td-leaves">
                                {d.leaves.map((l: any) => (
                                    <li key={l.id}>
                                        <div><b>{l.full_name}</b><small>{fmtDate(l.from_date)}{l.to_date !== l.from_date ? ` → ${fmtDate(l.to_date)}` : ''} · {l.reason}</small></div>
                                        <button type="button" className="td-btn sm" onClick={() => review(l.id, 'approve')}>Duyệt</button>
                                        <button type="button" className="td-btn sm danger" onClick={() => { setRej({ id: l.id, name: l.full_name }); setReason(''); }}>Từ chối</button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                )}

                <Card title="Thông báo từ nhà trường" sub={`${k.notices_unread} chưa đọc`} action={<Link href="/teacher/notifications" className="td-link">Hộp thư</Link>} className={d.homeroom ? 'span-7' : 'span-6'}>
                    {d.notices.items.length === 0 ? <Empty text="Chưa có thông báo." /> : (
                        <ul className="td-notices">
                            {d.notices.items.map((n: any) => (
                                <li key={n.id} className={n.read ? '' : 'unread'} onClick={() => readNotice(n)}>
                                    <span className={`dot ${n.priority}`} />
                                    <div><b>{n.pinned ? '📌 ' : ''}{n.title}</b><p>{n.body}</p><small>{NK[n.kind] || 'Thông báo'} · {n.sender} · {fmtDate(n.created_at)}</small></div>
                                    {n.link && <Link href={n.link} className="td-link" onClick={(e) => e.stopPropagation()}>Mở</Link>}
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>

                <Card title="Công việc của tôi" sub="Ghi chú cá nhân, lưu trong hệ thống" className={d.homeroom ? 'span-5' : 'span-6'}>
                    <TodoPanel items={d.personal_todos} notify={notify} onChange={(t) => setD((p) => (p ? { ...p, personal_todos: t } : p))} />
                </Card>

                <Card title="Kế hoạch bài dạy" action={<Link href="/teacher/lesson-plan" className="td-link">Quản lý</Link>} className="span-4">
                    <div className="td-mini">{Object.entries(PLAN_LABEL).map(([key, label]) => <div key={key} className={key}><b>{d.plans.count[key] || 0}</b><span>{label}</span></div>)}</div>
                    {d.plans.recent.slice(0, 3).map((p: any) => <div key={p.id} className="td-row"><span>{p.title}</span><em className={`td-tag ${p.status === 'approved' ? 'green' : p.status === 'pending' ? 'sky' : 'rose'}`}>{PLAN_LABEL[p.status] || p.status}</em></div>)}
                </Card>

                <Card title="Bài tập & yêu cầu" className="span-4">
                    <div className="td-mini">
                        <div><b>{d.homework?.open ?? 0}</b><span>Đang mở</span></div>
                        <div className="revision"><b>{d.homework?.soon ?? 0}</b><span>Hạn ≤ 3 ngày</span></div>
                        <div className="pending"><b>{d.tt_requests.pending || 0}</b><span>Đổi tiết chờ duyệt</span></div>
                    </div>
                    <div className="td-row"><span>Yêu cầu đổi tiết đã duyệt</span><b>{d.tt_requests.approved || 0}</b></div>
                    <div className="td-row"><span>Yêu cầu bị từ chối</span><b>{d.tt_requests.rejected || 0}</b></div>
                    <Link href="/teacher/homework" className="td-btn ghost block">Mở quản lý bài tập</Link>
                </Card>

                <Card title="Lịch họp & dự giờ" className="span-4">
                    {!d.meetings.length && !d.observations.length ? <Empty text="Chưa có lịch họp hay dự giờ sắp tới." /> : (
                        <ul className="td-events">
                            {d.meetings.map((m: any) => <li key={'m' + m.id}><em className="td-tag violet">Họp</em><div><b>{m.title}</b><small>{fmtDate(m.starts_at)} {fmtTime(m.starts_at)} · {m.room_name || m.location || (m.mode === 'online' ? 'Trực tuyến' : '—')}</small></div></li>)}
                            {d.observations.map((o: any) => <li key={'o' + o.id}><em className="td-tag amber">Dự giờ</em><div><b>{o.subject || 'Tiết dạy'} · {o.class_name || ''}</b><small>{fmtDate(o.observed_on)} · tiết {o.period} · {o.topic || 'Chưa có chủ đề'}</small></div></li>)}
                        </ul>
                    )}
                </Card>

                <Card title="Thao tác nhanh" className="span-12">
                    <div className="td-quick">{QUICK.map((q) => <Link key={q.href} href={q.href}><b>{q.t}</b><span>{q.d}</span></Link>)}</div>
                </Card>
            </div>

            {rej && (
                <div className="td-drawer-bg" onClick={() => setRej(null)}>
                    <div className="td-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                        <h3>Từ chối đơn xin nghỉ</h3>
                        <p>Nhập lý do gửi tới học sinh <b>{rej.name}</b>:</p>
                        <textarea autoFocus rows={3} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Em cần nộp giấy xác nhận của phụ huynh…" />
                        <div className="td-modal-a">
                            <button type="button" className="td-btn ghost" onClick={() => setRej(null)}>Hủy</button>
                            <button type="button" className="td-btn danger" disabled={!reason.trim()} onClick={() => review(rej.id, 'reject', reason.trim())}>Xác nhận từ chối</button>
                        </div>
                    </div>
                </div>
            )}
            {openClass != null && <ClassDrawer classId={openClass} onClose={() => setOpenClass(null)} />}
            <Toasts items={toasts} onClose={closeToast} />
        </div>
    );
}