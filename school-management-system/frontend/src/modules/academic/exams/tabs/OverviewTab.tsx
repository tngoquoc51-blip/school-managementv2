'use client';

import { useEffect } from 'react';
import s from '../ex.module.css';
import { exApi } from '../api';
import { GradeTag, Steps } from '../components/bits';
import { useEx } from '../ctx';
import { GRADE_COLORS, daysTo, dm, dmy, num, pctOf, wdShort } from '../format';
import type { Overview } from '../types';
import { Bar, Card, Chip, Empty, ErrorBox, Icon, Skeleton, Stat, useAsync } from '../ui';

const LINKS = [
    { href: '/academic/timetable', label: 'Thời khóa biểu', hint: 'Xem tiết học trước/sau kỳ thi', icon: 'calendar' },
    { href: '/academic/classes', label: 'Quản lý lớp', hint: 'Sĩ số và danh sách lớp', icon: 'users' },
    { href: '/academic/grades', label: 'Quản lý điểm', hint: 'Mở nhập điểm sau khi thi', icon: 'book' },
    { href: '/academic/assignments', label: 'Phân công giảng dạy', hint: 'Giáo viên bộ môn', icon: 'list' },
];

export default function OverviewTab() {
    const ex = useEx(); const ov = useAsync<Overview>();
    useEffect(() => { ov.run(() => exApi.overview(ex.yearId)); }, [ex.yearId, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (ov.error && !ov.data) return <ErrorBox message={ov.error} onRetry={() => ov.run(() => exApi.overview(ex.yearId))} />;
    if (!ov.data) return <div className={s.stack}><Skeleton h={170} /><Skeleton h={100} /><Skeleton h={240} /></div>;
    const o = ov.data; const k = o.kpi; const p = ex.period; const today = ex.lk.today;
    const left = p ? daysTo(p.start_date, today) : 0; const endLeft = p ? daysTo(p.end_date, today) : 0;
    const when = !p ? '' : p.status === 'draft' ? 'Bản nháp, chưa công bố' : left > 0 ? `Còn ${left} ngày nữa đến kỳ thi` : endLeft >= 0 ? `Đang diễn ra · còn ${endLeft} ngày` : `Đã kết thúc ${-endLeft} ngày trước`;
    const maxSub = Math.max(1, ...o.by_subject.map((x) => x.n));
    return (
        <div className={s.stack}>
            {p ? (
                <section className={s.hero}>
                    <div className={s.heroMain}>
                        <span className={s.eyebrow}>Kỳ thi đang theo dõi · Năm học {ex.lk.years.find((y) => y.id === p.school_year_id)?.label ?? ''} · HK{p.semester}</span>
                        <h2>{p.name}</h2>
                        <p>{dmy(p.start_date)} – {dmy(p.end_date)} · {p.stats.sessions} buổi thi · {p.stats.grades.map((g) => `K${g}`).join(', ') || 'chưa có khối'} · <b>{when}</b></p>
                        <Steps p={p} onGo={ex.goTab} />
                    </div>
                    <div className={s.heroSide}>
                        <button className={`${s.btn} ${s.light}`} onClick={() => ex.goTab('schedule')}><Icon name="calendar" size={16} />Mở lịch thi</button>
                        <button className={`${s.btn} ${s.ghostLight}`} onClick={() => ex.goTab('rooms')}><Icon name="door" size={16} />Xếp phòng thi</button>
                        <button className={`${s.btn} ${s.ghostLight}`} onClick={() => ex.goTab('periods')}><Icon name="flag" size={16} />Quản lý kỳ thi</button>
                    </div>
                </section>
            ) : (
                <Card><Empty icon="calendar" title="Năm học này chưa có kỳ thi" hint="Vào tab Kỳ thi để tạo kỳ thi đầu tiên." /></Card>
            )}

            <div className={s.stats}>
                <Stat icon="flag" tone="info" label="Kỳ thi trong năm" value={num(k.periods)} sub={`${k.published} đã công bố · ${k.draft} nháp · ${k.closed} kết thúc`} onClick={() => ex.goTab('periods')} />
                <Stat icon="calendar" tone="warn" label="Buổi thi" value={num(k.sessions)} sub={`${k.upcoming} buổi sắp tới · ${k.today} buổi hôm nay`} onClick={() => ex.goTab('schedule')} />
                <Stat icon="users" tone="ok" label="Thí sinh" value={num(k.candidates)} sub={`${num(k.students)} học sinh trong năm học`} onClick={() => ex.goTab('candidates')} />
                <Stat icon="door" tone="mute" label="Phòng thi đang dùng" value={num(k.rooms)} sub="Danh mục phòng của trường" onClick={() => ex.goTab('rooms')} />
                <Stat icon="shield" tone="info" label="Giáo viên có thể coi thi" value={num(k.teachers)} sub="Tự cân bằng số buổi" onClick={() => ex.goTab('supervision')} />
            </div>

            <div className={s.grid2} style={{ alignItems: 'start' }}>
                <Card title="Cần xử lý" sub="Cảnh báo tự động từ dữ liệu thật">
                    {o.alerts.length === 0 ? <div className={s.okLine}><Icon name="check" size={16} />Không có cảnh báo. Mọi kỳ thi đang ổn.</div> : (
                        <ul className={s.alerts}>
                            {o.alerts.map((a, i) => (
                                <li key={i}><button className={`${s.alert} ${s['al_' + (a.level === 'error' ? 'danger' : a.level === 'warn' ? 'warn' : 'info')]}`} onClick={() => { ex.setPeriodId(a.period_id); ex.goTab(a.level === 'info' ? 'periods' : 'schedule'); }}>
                                    <span className={s.alertIcon}><Icon name={a.level === 'error' ? 'alert' : a.level === 'warn' ? 'clock' : 'info'} size={16} /></span>
                                    <span><b>{a.text}</b><small>{a.period}</small></span><Icon name="arrow" size={15} />
                                </button></li>
                            ))}
                        </ul>
                    )}
                </Card>
                <Card title="Buổi thi sắp tới" sub="12 buổi gần nhất kể từ hôm nay" flush>
                    {o.next.length === 0 ? <Empty icon="calendar" title="Chưa có buổi thi sắp tới" hint="Thêm lịch thi ở tab Lịch thi." /> : (
                        <ul className={s.timeline}>
                            {o.next.map((n) => (
                                <li key={n.id}>
                                    <div className={s.tlDate}><b>{dm(n.date)}</b><small>{wdShort(n.weekday)}</small></div>
                                    <div className={s.tlBody}><b>{n.subject}</b><small>{n.start} – {n.end} · {n.format} · {n.period_name}{n.period_status === 'draft' ? ' (nháp)' : ''}</small></div>
                                    <GradeTag grade={n.grade} />
                                </li>
                            ))}
                        </ul>
                    )}
                </Card>
            </div>

            <div className={s.grid3}>
                <Card title="Buổi thi theo khối" sub="Toàn bộ kỳ thi trong năm">
                    {o.by_grade.map((g) => <div key={g.grade} className={s.hrow}><div><b>Khối {g.grade}</b></div><div className={s.hbar}><Bar value={pctOf(g.n, Math.max(...o.by_grade.map((x) => x.n)))} tone="info" /><em style={{ color: GRADE_COLORS[g.grade] }}>{g.n}</em></div></div>)}
                    {o.by_grade.length === 0 && <Empty title="Chưa có dữ liệu" />}
                </Card>
                <Card title="Buổi thi theo môn">
                    {o.by_subject.slice(0, 8).map((x) => <div key={x.name} className={s.hrow}><div><b>{x.name}</b></div><div className={s.hbar}><Bar value={pctOf(x.n, maxSub)} tone="ok" /><em>{x.n}</em></div></div>)}
                    {o.by_subject.length === 0 && <Empty title="Chưa có dữ liệu" />}
                </Card>
                <Card title="Liên kết chức năng khác" sub="Mở nhanh các phân hệ Giáo vụ liên quan">
                    <div className={s.linkList}>{LINKS.map((l) => <a key={l.href} href={l.href} className={s.linkTile}><Icon name={l.icon} size={18} /><span><b>{l.label}</b><small>{l.hint}</small></span></a>)}</div>
                </Card>
            </div>

            <Card title="Các kỳ thi trong năm học" sub="Nhấn vào một kỳ thi để làm việc" flush>
                <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Kỳ thi</th><th>Thời gian</th><th className={s.r}>Buổi</th><th className={s.r}>Thí sinh</th><th>Giám thị</th><th>Trạng thái</th></tr></thead><tbody>
                {o.periods.map((x) => (
                    <tr key={x.id} className={s.click} onClick={() => { ex.setPeriodId(x.id); ex.goTab('schedule'); }}>
                        <td><b>{x.name}</b><span className={s.sub}>{x.code} · HK{x.semester}</span></td><td>{dmy(x.start_date)} – {dmy(x.end_date)}</td><td className={s.r}>{x.stats.sessions}</td><td className={s.r}>{x.stats.candidates}</td>
                        <td><div className={s.hbar}><Bar value={pctOf(x.stats.sup_done, x.stats.sup_need)} tone={x.stats.sup_need && x.stats.sup_done >= x.stats.sup_need ? 'ok' : 'warn'} /><em>{pctOf(x.stats.sup_done, x.stats.sup_need)}%</em></div></td>
                        <td><Chip tone={x.status === 'draft' ? 'mute' : x.status === 'closed' ? 'info' : 'ok'}>{x.status_label}</Chip></td>
                    </tr>
                ))}
                {o.periods.length === 0 && <tr><td colSpan={6}><Empty title="Chưa có kỳ thi" /></td></tr>}
                </tbody></table></div>
            </Card>
        </div>
    );
}