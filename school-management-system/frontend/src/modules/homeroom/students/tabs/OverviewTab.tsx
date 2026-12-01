'use client';

import s from '../students.module.css';
import { ageOf, ago, avgTone, conductTone, CHANNELS, dvn, genderLabel, LEVEL_META, NOTE_CATS, rateTone, RANK_META, LEAVE_STATUS } from '../format';
import type { StudentDetail, TabKey } from '../types';
import { Badge, Icon } from '../ui';

interface Props {
    d: StudentDetail;
    onFlag: () => void;
    onClearFlag: () => void;
    onNote: () => void;
    onContact: () => void;
    goTab: (t: TabKey) => void;
}

interface Ev { at: string; icon: 'flag' | 'note' | 'phone' | 'leave'; title: string; text: string }

export default function OverviewTab({ d, onFlag, onClearFlag, onNote, onContact, goTab }: Props) {
    const it = d.item;
    const stu = d.student;
    const conduct = d.conduct?.year_result || d.conduct?.hk2 || d.conduct?.hk1 || null;

    const events: Ev[] = [];
    d.notes.forEach((n) => events.push({ at: n.created_at || '', icon: 'note', title: `Ghi chú · ${NOTE_CATS[n.category]?.label ?? 'Khác'}`, text: n.content }));
    d.logs.forEach((l) => events.push({ at: l.created_at || '', icon: 'phone', title: `Liên hệ ${l.contact_with === 'father' ? 'cha' : l.contact_with === 'mother' ? 'mẹ' : 'phụ huynh'} · ${CHANNELS[l.channel] ?? l.channel}`, text: l.topic || l.content || '' }));
    d.leaves.forEach((l) => events.push({ at: l.created_at || l.from_date, icon: 'leave', title: `Đơn xin nghỉ · ${LEAVE_STATUS[l.status]?.label ?? l.status}`, text: `${dvn(l.from_date)} → ${dvn(l.to_date)}${l.reason ? ' · ' + l.reason : ''}` }));
    if (d.flag?.created_at) events.push({ at: d.flag.created_at, icon: 'flag', title: `Gắn cờ ${LEVEL_META[d.flag.level].label.toLowerCase()}`, text: d.flag.reason });
    events.sort((a, b) => b.at.localeCompare(a.at));

    return (
        <div className={s.tabGrid}>
            <div className={s.colMain}>
                <div className={s.kpis}>
                    <div className={`${s.kpi} ${s['k_' + rateTone(it.att.rate)]}`}>
                        <small>Chuyên cần</small>
                        <b>{it.att.rate === null ? '—' : `${it.att.rate}%`}</b>
                        <em>{it.att.total} buổi điểm danh</em>
                    </div>
                    <div className={`${s.kpi} ${s['k_' + (it.att.unexcused >= 3 ? 'bad' : it.att.unexcused ? 'warn' : 'ok')]}`}>
                        <small>Vắng không phép</small>
                        <b>{it.att.unexcused}</b>
                        <em>{it.att.excused} buổi có phép</em>
                    </div>
                    <div className={`${s.kpi} ${s['k_' + avgTone(it.avg)]}`}>
                        <small>Điểm trung bình</small>
                        <b>{it.avg ?? '—'}</b>
                        <em>{it.rank ? RANK_META[it.rank].label : 'Chưa có điểm'}{d.grades.class_pos ? ` · hạng ${d.grades.class_pos}/${d.grades.class_total}` : ''}</em>
                    </div>
                    <div className={`${s.kpi} ${s['k_' + conductTone(conduct)]}`}>
                        <small>Hạnh kiểm</small>
                        <b className={s.kpiText}>{conduct ?? '—'}</b>
                        <em>{d.conduct ? `HK1: ${d.conduct.hk1 || '—'} · HK2: ${d.conduct.hk2 || '—'}` : 'Chưa xếp loại'}</em>
                    </div>
                </div>

                <section className={s.block}>
                    <h4><Icon name="alert" size={16} />Cảnh báo tự động</h4>
                    {it.reasons.length === 0 ? (
                        <p className={s.okLine}><Icon name="check" size={16} />Không có dấu hiệu đáng lo về chuyên cần và học lực.</p>
                    ) : (
                        <ul className={s.reasons}>
                            {it.reasons.map((r) => <li key={r}>{r}</li>)}
                        </ul>
                    )}
                    {it.pending_leaves > 0 && (
                        <button type="button" className={s.linkBtn} onClick={() => goTab('leaves')}>Có {it.pending_leaves} đơn xin nghỉ đang chờ bạn duyệt →</button>
                    )}
                </section>

                <section className={s.block}>
                    <h4><Icon name="clock" size={16} />Hoạt động gần đây</h4>
                    {events.length === 0 ? (
                        <p className={s.dim}>Chưa có ghi chú, liên hệ hay đơn nghỉ nào cho học sinh này.</p>
                    ) : (
                        <ol className={s.timeline}>
                            {events.slice(0, 8).map((e, i) => (
                                <li key={i}>
                                    <span className={`${s.tlDot} ${s['tl_' + e.icon]}`}><Icon name={e.icon} size={13} /></span>
                                    <div>
                                        <b>{e.title}</b>
                                        {e.text && <p>{e.text}</p>}
                                        <small>{ago(e.at)}</small>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    )}
                </section>
            </div>

            <aside className={s.colSide}>
                <section className={`${s.block} ${d.flag ? s['flagBlock_' + d.flag.level] : ''}`}>
                    <h4><Icon name="flag" size={16} />Theo dõi</h4>
                    {d.flag ? (
                        <>
                            <Badge tone={LEVEL_META[d.flag.level].tone} icon="flag">{LEVEL_META[d.flag.level].label}</Badge>
                            <p className={s.flagReason}>{d.flag.reason}</p>
                            <small className={s.dim}>Gắn cờ {ago(d.flag.created_at)}</small>
                            <div className={s.rowBtns}>
                                <button type="button" className={s.btnGhost} onClick={onFlag}><Icon name="edit" size={15} />Sửa</button>
                                <button type="button" className={s.btnGhost} onClick={onClearFlag}><Icon name="check" size={15} />Gỡ cờ</button>
                            </div>
                        </>
                    ) : (
                        <>
                            <p className={s.dim}>Chưa gắn cờ. Gắn cờ để học sinh này nổi bật trong danh sách lớp và dashboard.</p>
                            <button type="button" className={s.btnPrimary} onClick={onFlag}><Icon name="flag" size={15} />Gắn cờ theo dõi</button>
                        </>
                    )}
                </section>

                <section className={s.block}>
                    <h4><Icon name="user" size={16} />Hồ sơ cá nhân</h4>
                    <dl className={s.info}>
                        <div><dt>Mã học sinh</dt><dd>{stu.code}</dd></div>
                        <div><dt>Giới tính</dt><dd>{genderLabel(stu.gender)}</dd></div>
                        <div><dt>Ngày sinh</dt><dd>{dvn(stu.birth_date)}{stu.birth_date ? ` (${ageOf(stu.birth_date)} tuổi)` : ''}</dd></div>
                        {stu.admission_year != null && stu.admission_year !== '' && <div><dt>Năm nhập học</dt><dd>{stu.admission_year}</dd></div>}
                        {stu.email && <div><dt>Email</dt><dd>{stu.email}</dd></div>}
                        {d.profile.map((p) => <div key={p.key}><dt>{p.label}</dt><dd>{p.value}</dd></div>)}
                    </dl>
                </section>

                <section className={s.block}>
                    <h4><Icon name="plus" size={16} />Thao tác nhanh</h4>
                    <div className={s.quick}>
                        <button type="button" onClick={onContact}><Icon name="phone" size={16} />Ghi liên hệ phụ huynh</button>
                        <button type="button" onClick={onNote}><Icon name="note" size={16} />Thêm ghi chú</button>
                        <button type="button" onClick={() => goTab('attendance')}><Icon name="calendar" size={16} />Xem chuyên cần</button>
                        <button type="button" onClick={() => goTab('grades')}><Icon name="book" size={16} />Xem điểm số</button>
                    </div>
                </section>
            </aside>
        </div>
    );
}