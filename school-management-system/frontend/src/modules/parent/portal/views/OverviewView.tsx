'use client';

import s from '../portal.module.css';
import { api } from '../api';
import { useLoad } from '../hooks';
import { fmtDate, num, timeAgo, vnd, weekdayName } from '../format';
import type { TabKey } from '../types';
import { Card, classTone, CompareBar, conductTone, Empty, ErrorBox, Ico, levelTone, Pill, Ring, Skeleton, TrendChart } from '../ui';

interface Props { childId: number; refreshKey: number; go: (t: TabKey) => void }

const ATT_COLOR: Record<string, string> = { present: '#059669', late: '#f59e0b', absent_excused: '#0ea5e9', absent_unexcused: '#e11d48' };

export default function OverviewView({ childId, refreshKey, go }: Props) {
    const { data: d, err, reload } = useLoad(() => api.overview(childId), [childId, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={8} />;

    const k = d.kpis;
    const sum = d.summary as { gpa?: number | null; class_avg?: number | null; top_gpa?: number | null; best?: { subject: string; tbm: number } | null; weakest?: { subject: string; tbm: number } | null };
    const attColor = (k.attendance_rate ?? 100) >= 95 ? '#059669' : (k.attendance_rate ?? 100) >= 85 ? '#f59e0b' : '#e11d48';

    return (
        <div className={s.stack}>
            {/* Cảnh báo thông minh */}
            <div className={s.alerts}>
                {d.alerts.map((a, i) => (
                    <button key={i} className={`${s.alert} ${s['alert_' + a.level]}`} onClick={() => a.go && go(a.go as TabKey)} disabled={!a.go}>
                        <span className={s.alertIc}><Ico name={a.icon} size={22} /></span>
                        <span><b>{a.title}</b><small>{a.text}</small></span>
                        {a.go && <Ico name="chevR" size={18} />}
                    </button>
                ))}
            </div>

            {/* Chỉ số chính */}
            <div className={s.kpis}>
                <button className={`${s.kpi} ${s.kpiSky}`} onClick={() => go('academics')}>
                    <span className={s.kpiIc}><Ico name="book" size={22} /></span>
                    <small>Điểm trung bình {d.semester ? `HK${d.semester}` : 'cả năm'}</small>
                    <strong>{num(k.gpa, 2)}</strong>
                    <span className={s.kpiFoot}>{k.classification ? <Pill tone={classTone(k.classification)}>Học lực {k.classification}</Pill> : <Pill tone="mute">Chưa có điểm</Pill>}</span>
                </button>
                <button className={`${s.kpi} ${s.kpiViolet}`} onClick={() => go('academics')}>
                    <span className={s.kpiIc}><Ico name="trophy" size={22} /></span>
                    <small>Thứ hạng trong lớp</small>
                    <strong>{k.rank ?? '—'}<em>/{k.class_size ?? '—'}</em></strong>
                    <span className={s.kpiFoot}>{sum.class_avg != null ? `TB lớp ${num(sum.class_avg, 2)} · Cao nhất ${num(sum.top_gpa ?? null, 2)}` : 'Chưa xếp hạng'}</span>
                </button>
                <button className={`${s.kpi} ${s.kpiTeal}`} onClick={() => go('academics')}>
                    <span className={s.kpiIc}><Ico name="heart" size={22} /></span>
                    <small>Hạnh kiểm</small>
                    <strong>{k.conduct ?? '—'}</strong>
                    <span className={s.kpiFoot}>{k.conduct ? <Pill tone={conductTone(k.conduct)}>Năm học {d.year?.label}</Pill> : 'Chưa đánh giá'}</span>
                </button>
                <button className={`${s.kpi} ${s.kpiAmber}`} onClick={() => go('attendance')}>
                    <span className={s.kpiIc}><Ico name="calendar" size={22} /></span>
                    <small>Chuyên cần tháng này</small>
                    <strong>{k.attendance_rate == null ? '—' : `${k.attendance_rate}%`}</strong>
                    <span className={s.kpiFoot}>Nghỉ {k.absent_month} buổi · Muộn {k.late_month} lần</span>
                </button>
                <button className={`${s.kpi} ${k.debt > 0 ? s.kpiRose : s.kpiGreen}`} onClick={() => go('fees')}>
                    <span className={s.kpiIc}><Ico name="wallet" size={22} /></span>
                    <small>Học phí còn phải nộp</small>
                    <strong className={s.kpiMoney}>{vnd(k.debt)}</strong>
                    <span className={s.kpiFoot}>{k.debt > 0 ? (d.fees.next_due ? `Hạn gần nhất ${fmtDate(d.fees.next_due.due_date)}` : 'Cần thanh toán') : 'Đã hoàn thành học phí'}</span>
                </button>
            </div>

            <div className={s.grid2}>
                <Card title="Điểm các môn so với trung bình lớp" icon="target" right={<button className={s.link} onClick={() => go('academics')}>Bảng điểm chi tiết</button>}>
                    {d.subjects.length === 0 ? <Empty text="Chưa có điểm học kỳ này." icon="book" /> : (
                        <>
                            <div className={s.cmpList}>{d.subjects.map((x) => <CompareBar key={x.subject_id} name={x.subject} mine={x.tbm} avg={x.class_avg} tone={levelTone(x.level)} />)}</div>
                            <p className={s.legend}><i /> Vạch đen là điểm trung bình của cả lớp</p>
                            <div className={s.chips}>
                                {sum.best && <Pill tone="good">Tốt nhất: {sum.best.subject} ({num(sum.best.tbm)})</Pill>}
                                {sum.weakest && <Pill tone={sum.weakest.tbm < 5 ? 'bad' : 'warn'}>Cần cố gắng: {sum.weakest.subject} ({num(sum.weakest.tbm)})</Pill>}
                            </div>
                        </>
                    )}
                </Card>
                <Card title="Xu hướng điểm trung bình" icon="trend">
                    <TrendChart points={d.trend.map((t) => ({ label: t.label, value: t.gpa }))} />
                </Card>
            </div>

            <div className={s.grid3}>
                <Card title="Lịch học hôm nay" icon="table" right={<button className={s.link} onClick={() => go('timetable')}>Cả tuần</button>}>
                    {d.today.weekday == null ? <Empty text="Hôm nay là Chủ nhật, con được nghỉ." icon="home" /> : d.today.rows.length === 0 ? <Empty text="Hôm nay không có tiết học." icon="table" /> : (
                        <ul className={s.timeline}>
                            {d.today.rows.map((r) => {
                                const p = d.today.periods.find((x) => x.period === r.period);
                                return <li key={r.period}><time>{p ? `${p.start}` : `Tiết ${r.period}`}</time><div><b>{r.subject}</b><small>Tiết {r.period} · {r.teacher ?? '—'}</small></div></li>;
                            })}
                        </ul>
                    )}
                    {d.today.weekday != null && <p className={s.muted}>{weekdayName(d.today.weekday)}, {fmtDate(d.today.date)}</p>}
                </Card>

                <Card title="Chuyên cần gần đây" icon="calendar" right={<button className={s.link} onClick={() => go('attendance')}>Lịch tháng</button>}>
                    <div className={s.attWrap}>
                        <Ring value={k.attendance_rate} color={attColor} sub="đi học" />
                        <div className={s.attDots}>
                            {d.attendance_days.length === 0 && <Empty text="Chưa có dữ liệu điểm danh." icon="calendar" />}
                            {d.attendance_days.map((a) => (
                                <span key={a.date} className={s.attDot} style={{ background: ATT_COLOR[a.status] }} title={`${fmtDate(a.date)} · ${a.label}`}>{a.date.slice(8)}</span>
                            ))}
                        </div>
                    </div>
                    <p className={s.muted}>Đi học liên tiếp <b>{d.streak}</b> buổi · Tháng này: {d.attendance_stats.present} có mặt, {d.attendance_stats.late} muộn, {d.attendance_stats.absent_excused + d.attendance_stats.absent_unexcused} nghỉ</p>
                </Card>

                <Card title="Thông báo mới" icon="bell" right={<button className={s.link} onClick={() => go('notices')}>Xem tất cả{k.unread_notices ? ` (${k.unread_notices})` : ''}</button>}>
                    {d.notices.length === 0 ? <Empty text="Chưa có thông báo." icon="bell" /> : (
                        <ul className={s.noticeMini}>
                            {d.notices.map((n) => <li key={n.id} className={n.read ? '' : s.unread}><b>{n.title}</b><small>{n.type_label} · {timeAgo(n.created_at)}</small></li>)}
                        </ul>
                    )}
                </Card>
            </div>

            <div className={s.quick}>
                <button onClick={() => go('leaves')}><Ico name="clipboard" size={22} /><b>Xin nghỉ phép</b><small>Gửi đơn cho GVCN</small></button>
                <button onClick={() => go('messages')}><Ico name="chat" size={22} /><b>Nhắn GVCN{k.unread_messages ? ` (${k.unread_messages})` : ''}</b><small>{d.child.homeroom?.name ?? 'Chưa có GVCN'}</small></button>
                <button onClick={() => go('fees')}><Ico name="wallet" size={22} /><b>Học phí</b><small>Hóa đơn &amp; lịch sử nộp</small></button>
                <button onClick={() => go('profile')}><Ico name="user" size={22} /><b>Hồ sơ của con</b><small>Thông tin &amp; liên hệ</small></button>
            </div>
        </div>
    );
}