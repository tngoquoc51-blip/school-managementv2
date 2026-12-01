'use client';

import { useEffect } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Icon } from '../../logs/components/Icons';
import { ErrorBox, Skeleton, useAsync } from '../../logs/components/ui';
import { cpApi } from '../api';
import { useCp } from '../ctx';
import { AWARD_ICON, E_STATUS, GROUP, GROUP_KEYS, P_STATUS, TIER, fmtD, medal, num, pts, range } from '../format';
import type { ClassDetail } from '../types';
import { Avatar, Ic, Meter, Tone } from './bits';

export default function ClassDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const cp = useCp();
    const st = useAsync<ClassDetail>();
    const load = () => st.run(() => cpApi.classDetail(id, cp.periodId));
    useEffect(() => { load(); }, [id, cp.periodId, cp.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    }, [onClose]);

    const d = st.data;
    const sum = d?.summary;
    const tier = sum ? TIER[sum.tier] : null;
    const maxAbs = Math.max(1, ...(sum ? GROUP_KEYS.map((g) => Math.abs(sum.groups[g])) : [1]));

    return (
        <>
            <div className={s.overlay} onClick={onClose} style={{ zIndex: 60 }} />
            <aside className={c.wide} role="dialog" aria-modal="true" aria-label="Chi tiết thi đua của lớp">
                <div className={c.wideHead}>
                    <Avatar name={d?.class.name ?? '…'} big />
                    <div className={c.grow}>
                        <div style={{ fontSize: 20, fontWeight: 800 }}>Lớp {d?.class.name ?? '…'} {sum && medal(sum.rank)}</div>
                        <div className={`${s.small} ${s.muted}`}>
                            {d ? <>GVCN: <b>{d.class.homeroom ?? 'Chưa phân công'}</b> · {d.class.students} học sinh · Khối {d.class.grade}</> : 'Đang tải…'}
                        </div>
                    </div>
                    <button className={s.iconBtn} onClick={onClose} aria-label="Đóng"><Icon name="x" /></button>
                </div>

                <div className={c.wideBody}>
                    {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d || !sum ? <><Skeleton h={120} /><Skeleton h={220} /></> : (
                        <>
                            <div className={c.miniGrid}>
                                <div className={c.miniCard}><b style={{ fontSize: 28 }}>{num(sum.total)}</b><span>Tổng điểm · {cp.period?.name}</span></div>
                                <div className={c.miniCard}><b>{sum.rank}<small style={{ fontSize: 13, color: 'var(--muted)' }}> / {d.total_classes}</small></b><span>Hạng toàn trường</span></div>
                                <div className={c.miniCard}><b>{sum.rank_grade}</b><span>Hạng trong khối {sum.grade}</span></div>
                                <div className={c.miniCard}><b style={{ color: 'var(--ok)' }}>{pts(sum.plus)}</b><span>Điểm cộng</span></div>
                                <div className={c.miniCard}><b style={{ color: 'var(--crit)' }}>{pts(sum.minus)}</b><span>Điểm trừ</span></div>
                                <div className={c.miniCard}>{tier && <Tone tone={tier.tone}>{tier.label}</Tone>}<span style={{ display: 'block', marginTop: 8 }}>Xếp loại kỳ này</span></div>
                            </div>

                            <section className={c.sec}>
                                <h4 className={c.secTitle}><Ic name="pulse" size={16} /> Điểm theo nhóm tiêu chí <span className={`${s.small} ${s.muted}`}>(so với điểm gốc {num(d.period.base_score)})</span></h4>
                                {GROUP_KEYS.map((g) => {
                                    const v = sum.groups[g];
                                    return (
                                        <div key={g} className={c.gbar}>
                                            <span style={{ fontWeight: 600 }}>{GROUP[g].label}</span>
                                            <div className={c.gbarTrack}>
                                                <i className={v >= 0 ? c.gp : c.gm} style={{ width: `${(Math.abs(v) / maxAbs) * 100}%` }} />
                                            </div>
                                            <span className={c.gnum} style={{ color: v > 0 ? 'var(--ok)' : v < 0 ? 'var(--crit)' : 'var(--muted)' }}>{pts(v)}</span>
                                        </div>
                                    );
                                })}
                            </section>

                            <section className={c.sec}>
                                <h4 className={c.secTitle}><Ic name="link" size={16} /> Dữ liệu liên thông từ các phân hệ khác</h4>
                                <div className={c.grid2}>
                                    <div className={c.miniCard}>
                                        <span>Chuyên cần (Điểm danh) · {range(d.period)}</span>
                                        {d.link.attendance ? (
                                            <>
                                                <b>{num(d.link.attendance.rate, 2)}%</b>
                                                <span>{d.link.attendance.unexcused} lượt vắng không phép · {d.link.attendance.excused} có phép · {d.link.attendance.late} đi muộn / {d.link.attendance.total} lượt</span>
                                            </>
                                        ) : <b style={{ color: 'var(--faint)' }}>Chưa có dữ liệu</b>}
                                    </div>
                                    <div className={c.miniCard}>
                                        <span>Điểm trung bình môn (Sổ điểm)</span>
                                        {d.link.gpa ? <><b>{num(d.link.gpa.avg, 2)}</b><span>{d.link.gpa.students} học sinh có điểm</span></> : <b style={{ color: 'var(--faint)' }}>Chưa có dữ liệu</b>}
                                    </div>
                                </div>
                            </section>

                            {d.history.length > 0 && (
                                <section className={c.sec}>
                                    <h4 className={c.secTitle}><Ic name="up" size={16} /> Diễn biến các kỳ trong năm</h4>
                                    <div style={{ display: 'grid', gap: 8 }}>
                                        {d.history.map((h) => (
                                            <div key={h.period_id} className={c.flex} style={{ gap: 12 }}>
                                                <div style={{ width: 170, fontWeight: 600, fontSize: 13 }} className={s.ellipsis}>{h.name}</div>
                                                <div className={c.grow}><Meter value={h.total - 70} max={50} /></div>
                                                <b style={{ width: 54, textAlign: 'right' }}>{num(h.total)}</b>
                                                <Tone tone={h.rank <= 3 ? 'ok' : h.rank <= h.of / 2 ? 'info' : 'muted'}>Hạng {h.rank}/{h.of}</Tone>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            )}

                            {d.awards.length > 0 && (
                                <section className={c.sec}>
                                    <h4 className={c.secTitle}><Ic name="trophy" size={16} /> Khen thưởng của lớp</h4>
                                    <div style={{ display: 'grid', gap: 8 }}>
                                        {d.awards.map((a) => <div key={a.id} className={c.flex}><span style={{ fontSize: 22 }}>{AWARD_ICON[a.award_type] ?? '🏅'}</span><b>{a.title}</b><span className={`${s.small} ${s.muted}`}>{a.period_name}</span></div>)}
                                    </div>
                                </section>
                            )}

                            <section className={c.sec}>
                                <h4 className={c.secTitle}><Ic name="list" size={16} /> Chi tiết các lần ghi nhận ({d.entries.length})</h4>
                                {d.entries.length === 0 ? <div className={c.empty}>Chưa có ghi nhận nào trong kỳ này.</div> : (
                                    <div className={c.timeline}>
                                        {d.entries.map((e) => {
                                            const tone = e.status === 'rejected' ? 'muted' : e.points > 0 ? 'ok' : 'crit';
                                            return (
                                                <div key={e.id} className={`${c.tlItem} ${c['c_' + tone]}`}>
                                                    <span className={c.tlDot} />
                                                    <div>
                                                        <div className={c.flex}>
                                                            <b>{e.criterion}</b>
                                                            <span className={c.ptsChip} style={{ opacity: e.status === 'rejected' ? .5 : 1 }}>{pts(e.points)}</span>
                                                            <Tone tone={E_STATUS[e.status].tone}>{E_STATUS[e.status].label}</Tone>
                                                            {e.source === 'auto' && <Tone tone="info">Tự động</Tone>}
                                                        </div>
                                                        <div className={`${s.small} ${s.muted}`}>{fmtD(e.event_date)} · {GROUP[e.group_key].label} · {e.recorded_by ?? '—'}</div>
                                                        {e.note && <div style={{ fontSize: 13, marginTop: 3 }}>{e.note}</div>}
                                                        {e.reject_reason && <div className={c.errLine} style={{ marginTop: 6 }}>Lý do từ chối: {e.reject_reason}</div>}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                </div>

                <div className={c.wideFoot}>
                    <Tone tone={P_STATUS[cp.period?.status ?? 'draft'].tone}>{P_STATUS[cp.period?.status ?? 'draft'].label}</Tone>
                    <span className={`${s.small} ${s.muted}`}>{cp.period?.name}</span>
                    <div className={c.right} />
                    {cp.period?.status === 'open' && <button className={`${s.btn} ${s.primary}`} onClick={() => cp.newEntry({ class_ids: [id] })}><Ic name="plus" size={15} /> Ghi nhận điểm cho lớp</button>}
                    {(cp.period?.status === 'closed' || cp.period?.status === 'published') && <button className={s.btn} onClick={() => cp.newAward(id)}><Ic name="trophy" size={15} /> Trao khen thưởng</button>}
                    <button className={s.btn} onClick={onClose}>Đóng</button>
                </div>
            </aside>
        </>
    );
}