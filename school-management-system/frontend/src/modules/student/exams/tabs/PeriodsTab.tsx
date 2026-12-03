'use client';

import s from '../hs.module.css';
import { useCtx } from '../ctx';
import { daysText, fmtDate, STATUS_LABEL } from '../format';
import { Bar, Card, Chip, Empty, Icon } from '../ui';
import { KindTag } from '../components/bits';

export default function PeriodsTab({ onYear }: { onYear: (id: number) => void }) {
    const { ov, goTab, openItem } = useCtx();
    return (
        <div className={s.stack}>
            {ov.enrollments.length > 1 && (
                <Card title="Quá trình học tập" sub="Chọn năm học để xem kỳ thi tương ứng">
                    <div className={s.yearRow}>
                        {ov.enrollments.map((e) => (
                            <button key={e.year_id} className={`${s.yearChip} ${e.year_id === ov.year?.year_id ? s.yearOn : ''}`} onClick={() => onYear(e.year_id)}>
                                <b>{e.year_label}</b><small>Lớp {e.class_name} · Khối {e.grade}{e.homeroom ? ` · GVCN ${e.homeroom}` : ''}</small>
                            </button>
                        ))}
                    </div>
                </Card>
            )}
            {!ov.periods.length ? <Card><Empty icon="history" title="Năm học này chưa có kỳ thi nào được công bố" hint="Khi nhà trường công bố kỳ thi, thông tin sẽ hiện tại đây." /></Card> : (
                <div className={s.periodGrid}>
                    {ov.periods.map((p) => {
                        const pct = p.total ? (p.done * 100) / p.total : 0;
                        return (
                            <section key={p.id} className={s.periodCard}>
                                <header><div><span className={s.pcCode}>{p.code} · HK{p.semester}</span><h3>{p.name}</h3></div><KindTag kind={p.kind} /></header>
                                <p className={s.pcDates}><Icon name="calendar" size={14} />{fmtDate(p.start_date)} – {fmtDate(p.end_date)}{p.status === 'closed' && <Chip tone="mute">Đã kết thúc</Chip>}</p>
                                <div className={s.pcInfo}>
                                    <div><em>Số báo danh</em><b className={s.mono}>{p.sbd || '—'}</b></div>
                                    <div><em>Phòng thi</em><b>{p.room ? p.room.code : '—'}</b></div>
                                    <div><em>Số buổi</em><b>{p.done}/{p.total}</b></div>
                                </div>
                                <Bar value={pct} tone={pct >= 100 ? 'ok' : 'info'} />
                                {p.next ? (
                                    <p className={s.pcNext}><Icon name="clock" size={14} /><span><b>{p.next.subject}</b> · {p.next.weekday}, {fmtDate(p.next.date)} {p.next.start} <em>({daysText(p.next.days_left)} · {STATUS_LABEL[p.next.status]})</em></span></p>
                                ) : <p className={s.pcNext}><Icon name="check" size={14} /><span>Đã hoàn thành tất cả buổi thi của kỳ này</span></p>}
                                {p.note && <p className={s.pcNote}>{p.note}</p>}
                                <footer>
                                    <button className={s.btnSm} onClick={() => goTab('schedule', p.id)}>Xem lịch</button>
                                    <button className={s.btnSm} onClick={() => goTab('ticket', p.id)}>Giấy báo dự thi</button>
                                    <button className={s.btnSm} onClick={() => goTab('study', p.id)}>Ôn tập</button>
                                    {p.next && (() => { const f = ov.items.find((x) => x.id === p.next!.id); return f ? <button className={s.btnSm} onClick={() => openItem(f)}>Buổi kế tiếp</button> : null; })()}
                                </footer>
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
}