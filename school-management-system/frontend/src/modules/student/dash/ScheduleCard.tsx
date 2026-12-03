'use client';

import Link from 'next/link';
import { daysUntil, dm, hm, minutesOf, wd } from './format';
import { lessonState, useNow } from './Hero';
import type { SectionProps } from './types';
import { Badge, Empty, Icon } from './ui';

export function ScheduleCard({ d }: SectionProps) {
    const now = useNow();
    const tt = d.timetable;
    const todayRows: any[] = tt.today.rows;
    const m = now.getHours() * 60 + now.getMinutes();
    const allDone = todayRows.length > 0 && todayRows.every((r) => (minutesOf(r.end_time) ?? 0) <= m);
    const showNext = todayRows.length === 0 || allDone;
    const day = showNext ? tt.next : tt.today;
    const { cur } = lessonState(todayRows, now);
    return (
        <div className="sd-card">
            <h2><span>{showNext ? `Lịch học ${wd(day.date)}, ${dm(day.date)}` : 'Lịch học hôm nay'}</span><Link href="/student/schedule" className="sd-btn sd-btn-sm sd-btn-ghost">Xem cả tuần</Link></h2>
            {showNext && <p className="sd-muted" style={{ margin: '0 0 .7em' }}>{tt.is_sunday ? 'Hôm nay là Chủ nhật.' : allDone ? 'Hôm nay đã hết tiết học.' : 'Hôm nay không có tiết học.'} Đây là lịch của ngày học kế tiếp.</p>}
            {day.rows.length === 0 ? <Empty icon="calendar" title="Không có tiết học" /> : (
                <div className="sd-tt">
                    {day.rows.map((r: any) => {
                        const isCur = !showNext && cur && cur.period === r.period;
                        const done = !showNext && (minutesOf(r.end_time) ?? 0) <= m;
                        return (
                            <div key={r.period} className={isCur ? 'cur' : done ? 'done' : ''}>
                                <div className="p">Tiết {r.period}<small>{hm(r.start_time)}–{hm(r.end_time)}</small></div>
                                <div><b>{r.subject}</b><small style={{ display: 'block', color: isCur ? '#fff' : 'var(--sd-muted)' }}>GV: {r.teacher || '—'}</small></div>
                                {isCur && <Badge tone="ok" dot>Đang học</Badge>}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function ExamsCard({ d }: SectionProps) {
    const up: any[] = d.exams.upcoming, rec: any[] = d.exams.recent;
    const list = up.length ? up : rec;
    return (
        <div className="sd-card">
            <h2><span>{up.length ? 'Lịch thi sắp tới' : 'Các kỳ thi gần nhất'}</span><Link href="/student/schedule" className="sd-btn sd-btn-sm sd-btn-ghost">Xem lịch thi</Link></h2>
            {list.length === 0 ? <Empty icon="note" title="Chưa có lịch thi">Khi nhà trường công bố lịch thi của khối, em sẽ thấy ở đây.</Empty> : (
                <div className="sd-stack">
                    {!up.length && <p className="sd-muted" style={{ margin: 0 }}>Hiện chưa có kỳ thi sắp tới. Đây là các môn thi gần nhất đã diễn ra.</p>}
                    {list.map((e, i) => {
                        const n = daysUntil(e.exam_date);
                        return (
                            <div key={i} className="sd-row"><span className="sd-avatar" style={{ borderRadius: '.8em' }}><Icon name="note" size={16} /></span>
                                <div><b>{e.subject}</b><small>{e.period} · {wd(e.exam_date)}, {dm(e.exam_date)} · {hm(e.start_time)} · {e.duration_minutes} phút</small></div>
                                {n !== null && n >= 0 ? <Badge tone={n <= 3 ? 'bad' : n <= 7 ? 'warn' : 'info'}>{n === 0 ? 'Hôm nay' : `Còn ${n} ngày`}</Badge> : <Badge tone="mute">Đã thi</Badge>}</div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}