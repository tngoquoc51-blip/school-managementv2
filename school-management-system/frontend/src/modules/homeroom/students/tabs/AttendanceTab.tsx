'use client';

import s from '../students.module.css';
import { ATT_STATUS, dvn, monthLabel, rateTone, weekday } from '../format';
import type { StudentDetail } from '../types';
import { Badge, Empty, Icon } from '../ui';

interface Props {
    d: StudentDetail;
    onContact: (topic: string) => void;
}

const SEG: { key: 'present' | 'late' | 'excused' | 'unexcused'; label: string }[] = [
    { key: 'present', label: 'Có mặt' },
    { key: 'late', label: 'Đi muộn' },
    { key: 'excused', label: 'Vắng có phép' },
    { key: 'unexcused', label: 'Vắng không phép' },
];

export default function AttendanceTab({ d, onContact }: Props) {
    const t = d.attendance.totals;
    const months = d.attendance.months;

    if (t.total === 0) {
        return <Empty icon="calendar" title="Chưa có dữ liệu điểm danh" text="Dữ liệu chuyên cần sẽ xuất hiện khi giáo viên bộ môn hoặc bạn điểm danh lớp." />;
    }

    return (
        <div className={s.tabGrid}>
            <div className={s.colMain}>
                <div className={s.kpis}>
                    {SEG.map((x) => (
                        <div key={x.key} className={`${s.kpi} ${s['k_' + (x.key === 'present' ? 'ok' : x.key === 'late' ? 'warn' : x.key === 'excused' ? 'info' : 'bad')]}`}>
                            <small>{x.label}</small>
                            <b>{t[x.key]}</b>
                            <em>{Math.round((100 * t[x.key]) / t.total)}% tổng số buổi</em>
                        </div>
                    ))}
                </div>

                <section className={s.block}>
                    <h4><Icon name="trend" size={16} />Chuyên cần theo tháng</h4>
                    <div className={s.bars}>
                        {months.map((m) => {
                            const tot = m.present + m.late + m.excused + m.unexcused || 1;
                            const rate = Math.round((1000 * (m.present + m.late)) / tot) / 10;
                            return (
                                <div key={m.month} className={s.barCol} title={`${monthLabel(m.month)}: ${m.present} có mặt, ${m.late} muộn, ${m.excused} có phép, ${m.unexcused} không phép`}>
                                    <b className={s['x_' + rateTone(rate)]}>{Math.round(rate)}%</b>
                                    <div className={s.barStack}>
                                        {SEG.slice().reverse().map((x) => (
                                            <i key={x.key} className={s['seg_' + x.key]} style={{ height: `${(100 * m[x.key]) / tot}%` }} />
                                        ))}
                                    </div>
                                    <small>{monthLabel(m.month)}</small>
                                </div>
                            );
                        })}
                    </div>
                    <div className={s.legend}>
                        {SEG.map((x) => <span key={x.key}><i className={s['seg_' + x.key]} />{x.label}</span>)}
                    </div>
                </section>
            </div>

            <aside className={s.colSide}>
                <section className={s.block}>
                    <h4><Icon name="alert" size={16} />Các buổi vắng, đi muộn gần đây</h4>
                    {d.attendance.recent.length === 0 ? (
                        <p className={s.okLine}><Icon name="check" size={16} />Học sinh chưa vắng hay đi muộn buổi nào.</p>
                    ) : (
                        <ul className={s.absList}>
                            {d.attendance.recent.map((a) => (
                                <li key={a.att_date + a.status}>
                                    <span><b>{dvn(a.att_date)}</b><small>{weekday(a.att_date)}</small></span>
                                    <Badge tone={ATT_STATUS[a.status]?.tone ?? 'mut'}>{ATT_STATUS[a.status]?.label ?? a.status}</Badge>
                                </li>
                            ))}
                        </ul>
                    )}
                    {t.unexcused >= 3 && (
                        <button type="button" className={s.btnPrimary} onClick={() => onContact(`Vắng không phép ${t.unexcused} buổi`)}>
                            <Icon name="phone" size={15} />Liên hệ phụ huynh về việc vắng học
                        </button>
                    )}
                </section>
            </aside>
        </div>
    );
}