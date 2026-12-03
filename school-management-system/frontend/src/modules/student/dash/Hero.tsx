'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { INSIGHT, WEEKDAY, dmy, greeting, hm, initial, minutesOf, num, pct, vndShort } from './format';
import type { SectionProps } from './types';
import { Icon, IconName } from './ui';

/** Đồng hồ nhẹ: cập nhật mỗi 30 giây để tô sáng tiết đang học. */
export function useNow(): Date {
    const [n, setN] = useState(() => new Date());
    useEffect(() => { const t = setInterval(() => setN(new Date()), 30000); return () => clearInterval(t); }, []);
    return n;
}

/** Tìm tiết đang diễn ra / tiết kế tiếp hôm nay. */
export function lessonState(rows: any[], now: Date) {
    const m = now.getHours() * 60 + now.getMinutes();
    let cur: any = null, next: any = null;
    for (const r of rows) {
        const s = minutesOf(r.start_time), e = minutesOf(r.end_time);
        if (s === null || e === null) continue;
        if (m >= s && m < e) cur = { ...r, left: e - m };
        else if (m < s && !next) next = { ...r, in: s - m };
    }
    return { cur, next };
}

export function Hero({ d, onLeave, onGoal, onTodo, onStudy, onSim }: SectionProps) {
    const now = useNow();
    const a = d.academic, t = d.attendance, h = d.homework.counts, f = d.fees;
    const { cur, next } = lessonState(d.timetable.today.rows, now);
    const hwOpen = h.overdue + h.upcoming;
    const chip = cur ? <>Đang học: <b>Tiết {cur.period} · {cur.subject}</b> · còn {cur.left} phút</>
        : next ? <>Tiết kế tiếp: <b>Tiết {next.period} · {next.subject}</b> lúc {hm(next.start_time)} (sau {next.in >= 60 ? `${Math.floor(next.in / 60)} giờ ${next.in % 60} phút` : `${next.in} phút`})</>
            : d.timetable.today.rows.length ? <>Hôm nay đã hết tiết học</> : <>Hôm nay không có tiết học</>;
    const kpi = (label: string, value: React.ReactNode, sub: React.ReactNode, alert = false, href?: string) => {
        const inner = <><b>{value}</b><span>{label}</span><span style={{ display: 'block', opacity: .8, fontSize: '.84em' }}>{sub}</span></>;
        return href ? <Link href={href} className={`sd-hk ${alert ? 'alert' : ''}`} style={{ textDecoration: 'none' }}>{inner}</Link> : <div className={`sd-hk ${alert ? 'alert' : ''}`}>{inner}</div>;
    };
    return (
        <>
            <section className="sd-hero">
                <div className="sd-hero-top">
                    <div>
                        <p className="sd-hello">{greeting(now.getHours())},</p>
                        <h1>{d.student.full_name}</h1>
                        <p>{WEEKDAY[now.getDay()]}, {dmy(now.toISOString().slice(0, 10))} · Lớp {d.class.name}{d.class.homeroom_teacher ? ` · GVCN: ${d.class.homeroom_teacher}` : ''} · Năm học {d.year}</p>
                    </div>
                    <div className="sd-hero-actions" style={{ display: 'flex', gap: '.6em', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span className="sd-now"><Icon name="clock" size={16} /><span>{chip}</span></span>
                    </div>
                </div>
                <div className="sd-hero-kpis">
                    {kpi('Điểm TB cả năm', <>{num(a.avg_year, 2)}</>, a.rank_label ? `Học lực ${a.rank_label}` : 'Chưa có điểm', false, '/student/grades')}
                    {kpi('Thứ hạng trong lớp', a.rank_class ? `${a.rank_class}/${a.class_size}` : '—', a.rank_grade ? `Khối: ${a.rank_grade}/${a.grade_size}` : '', false, '/student/grades')}
                    {kpi('Chuyên cần', pct(t.rate), `Lớp: ${pct(t.class_rate)} · chuỗi ${t.streak} buổi`, t.rate !== null && t.rate < 90, '/student/attendance')}
                    {kpi('Bài tập cần xử lý', hwOpen, `${h.overdue} quá hạn · ${h.upcoming} sắp đến hạn`, h.overdue > 0, '/student/homework')}
                    {kpi('Học phí còn nợ', f.outstanding ? vndShort(f.outstanding) : '0 đ', f.overdue_count ? `${f.overdue_count} khoản quá hạn` : 'Không quá hạn', f.overdue_count > 0, '/student/fees')}
                    {kpi('Ví học phí', f.wallet === null ? '—' : vndShort(f.wallet), 'Số dư hiện có', false, '/student/fees')}
                </div>
            </section>
            <div className="sd-quick">
                <button onClick={onLeave}><Icon name="calendar" size={16} />Xin nghỉ học</button>
                <button onClick={onGoal}><Icon name="star" size={16} />Đặt mục tiêu</button>
                <button onClick={onSim}><Icon name="chart" size={16} />Giả lập điểm</button>
                <button onClick={() => onTodo?.()}><Icon name="plus" size={16} />Thêm việc cần làm</button>
                <button onClick={onStudy}><Icon name="book" size={16} />Ghi giờ tự học</button>
                {([['/student/schedule', 'Thời khóa biểu', 'calendar'], ['/student/grades', 'Bảng điểm', 'rank'], ['/student/attendance', 'Chuyên cần', 'check'], ['/student/homework', 'Bài tập', 'note'], ['/student/notifications', 'Thông báo', 'bell']] as [string, string, IconName][]).map(([href, label, ic]) => (
                    <Link key={href} href={href}><Icon name={ic} size={16} />{label}</Link>
                ))}
            </div>
        </>
    );
}

export function Insights({ d, openSubject }: SectionProps) {
    if (!d.insights.length) return null;
    return (
        <div className="sd-card">
            <h2><span>Gợi ý cho em hôm nay</span><span className="sd-sub">Tự động từ điểm số, chuyên cần, bài tập, học phí của riêng em</span></h2>
            <div className="sd-insights">
                {d.insights.map((i: any, k: number) => {
                    const s = INSIGHT[i.level];
                    const body = <><span className="ic"><Icon name={s.icon as IconName} size={18} /></span><span><b>{i.title}</b><small>{i.detail}</small></span></>;
                    const cls = `sd-ins ${s.tone === 'bad' ? 'bad' : s.tone === 'warn' ? 'warn' : s.tone === 'ok' ? 'ok' : 'info'}`;
                    if (i.href) return <Link key={k} href={i.href} className={cls}>{body}</Link>;
                    if (i.subject_id && openSubject) return <button key={k} className={cls} onClick={() => openSubject(i.subject_id)}>{body}</button>;
                    return <div key={k} className={cls}>{body}</div>;
                })}
            </div>
        </div>
    );
}
export { initial };