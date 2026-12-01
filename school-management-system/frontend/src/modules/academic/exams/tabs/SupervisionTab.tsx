'use client';

import { useEffect, useMemo, useState } from 'react';
import s from '../ex.module.css';
import { errorMessage, exApi } from '../api';
import { AutoSuperviseDialog } from '../components/Dialogs';
import { GradeTag, NeedPeriod } from '../components/bits';
import { useEx } from '../ctx';
import { DUTY, GRADE_COLORS, dm, dmy, pctOf, wdShort } from '../format';
import type { DutyRow, Sched, SupGrid, TeacherLoad } from '../types';
import { Bar, Card, Chip, Drawer, Empty, ErrorBox, Icon, Skeleton, useAsync, useToast } from '../ui';

export default function SupervisionTab() {
    const ex = useEx(); const toast = useToast(); const sess = useAsync<Sched[]>(); const grid = useAsync<SupGrid>(); const load = useAsync<TeacherLoad[]>();
    const [sid, setSid] = useState<number | null>(null); const [view, setView] = useState<'session' | 'teacher'>('session'); const [auto, setAuto] = useState<null | 'one' | 'all'>(null);
    const [duty, setDuty] = useState<TeacherLoad | null>(null); const [busy, setBusy] = useState('');
    const p = ex.period; const locked = p?.status === 'closed';
    useEffect(() => { if (!p) return; sess.run(async () => { const r = await exApi.schedules(p.id); setSid((c) => (c && r.some((x) => x.id === c) ? c : (r.find((x) => x.sup_done < x.sup_need) ?? r[0])?.id ?? null)); return r; }); load.run(() => exApi.load(p.id)); }, [p?.id, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (p && sid) grid.run(() => exApi.grid(p.id, sid)); else grid.setData(null); }, [p?.id, sid, ex.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const byDay = useMemo(() => { const m = new Map<string, Sched[]>(); (sess.data ?? []).forEach((r) => m.set(r.date, [...(m.get(r.date) ?? []), r])); return [...m.entries()]; }, [sess.data]);
    if (!p) return <NeedPeriod goTab={ex.goTab} />;
    const sel = sess.data?.find((x) => x.id === sid) ?? null; const st = p.stats;

    const act = async (key: string, fn: () => Promise<{ message: string }>) => { setBusy(key); try { const r = await fn(); toast('ok', r.message); ex.reload(); } catch (e) { toast('err', errorMessage(e)); } finally { setBusy(''); } };
    const teachers = [...(load.data ?? [])].sort((a, b) => a.sessions - b.sessions || a.full_name.localeCompare(b.full_name, 'vi'));

    return (
        <div className={s.stack}>
            {locked && <div className={s.warnLine}><Icon name="lock" size={16} />Kỳ thi đã kết thúc nên bị khóa.</div>}
            {st.rooms === 0 && <div className={s.warnLine}><Icon name="alert" size={16} />Chưa xếp phòng thi nên chưa có phòng để phân công giám thị. <button className={s.link} onClick={() => ex.goTab('rooms')}>Đến tab Phòng thi</button></div>}
            <div className={s.rowBar}>
                <div className={s.seg}>
                    <button className={view === 'session' ? s.segOn : ''} onClick={() => setView('session')}>Theo buổi thi</button>
                    <button className={view === 'teacher' ? s.segOn : ''} onClick={() => setView('teacher')}>Theo giáo viên</button>
                </div>
                <div className={s.hbar} style={{ flex: 1, minWidth: 200 }}><Bar value={pctOf(st.sup_done, st.sup_need)} tone={st.sup_need && st.sup_done >= st.sup_need ? 'ok' : 'warn'} /><em style={{ minWidth: 110 }}>{st.sup_done}/{st.sup_need} lượt ({pctOf(st.sup_done, st.sup_need)}%)</em></div>
                <div className={s.toolRight}>
                    <button className={s.btn} onClick={() => exApi.exportCsv(p.id, 'duty')}><Icon name="download" size={16} />Xuất CSV</button>
                    <button className={s.btn} onClick={() => ex.goTab('print')}><Icon name="print" size={16} />In lịch coi thi</button>
                    {!locked && sel && <button className={s.btn} onClick={() => setAuto('one')}><Icon name="wand" size={16} />Tự phân công buổi này</button>}
                    {!locked && <button className={`${s.btn} ${s.primary}`} onClick={() => setAuto('all')}><Icon name="wand" size={16} />Tự phân công cả kỳ</button>}
                </div>
            </div>

            {view === 'session' ? (
                sess.error && !sess.data ? <ErrorBox message={sess.error} /> : !sess.data ? <Skeleton h={320} /> : sess.data.length === 0 ? <Card><Empty icon="shield" title="Kỳ thi chưa có buổi thi" hint="Thêm lịch thi ở tab Lịch thi trước." /></Card> : (
                    <div className={s.splitPane}>
                        <aside className={s.sessList} aria-label="Danh sách buổi thi">
                            {byDay.map(([d, items]) => (
                                <div key={d} className={s.sessDay}>
                                    <h4>{wdShort(items[0].weekday)}, {dm(d)}</h4>
                                    {items.map((r) => (
                                        <button key={r.id} className={`${s.sessItem} ${r.id === sid ? s.sessOn : ''}`} style={{ ['--gc' as string]: GRADE_COLORS[r.grade] }} onClick={() => setSid(r.id)}>
                                            <span><b>{r.subject}</b><small>{r.start}–{r.end} · Khối {r.grade}</small></span>
                                            <Chip tone={r.sup_need && r.sup_done >= r.sup_need ? 'ok' : r.sup_done ? 'warn' : 'mute'}>{r.sup_done}/{r.sup_need}</Chip>
                                        </button>
                                    ))}
                                </div>
                            ))}
                        </aside>
                        <section className={s.gridPane}>
                            {grid.error && !grid.data ? <ErrorBox message={grid.error} /> : !grid.data ? <Skeleton h={300} /> : (
                                <Card title={`${grid.data.schedule.subject} · khối ${grid.data.schedule.grade}`} sub={`${grid.data.schedule.weekday} ${dmy(grid.data.schedule.date)} · ${grid.data.schedule.start} – ${grid.data.schedule.end} · ${grid.data.schedule.format}`} right={<GradeTag grade={grid.data.schedule.grade} />} flush>
                                    {grid.data.rooms.length === 0 ? <Empty icon="door" title="Khối này chưa có phòng thi" hint="Hãy xếp phòng thi trước." /> : (
                                        <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Phòng</th><th className={s.r}>Thí sinh</th><th>Giám thị 1</th><th>Giám thị 2</th></tr></thead><tbody>
                                        {grid.data.rooms.map((r) => (
                                            <tr key={r.id}><td><b>{r.code}</b><span className={s.sub}>{r.name}</span></td><td className={s.r}>{r.count}</td>
                                                {[0, 1].map((i) => {
                                                    const sp = r.supervisors[i];
                                                    return <td key={i}>{sp ? (
                                                        <span className={s.supChip}><span><b>{sp.full_name}</b><small>{sp.code} · {sp.main_subject}</small></span>{!locked && <button className={s.xBtn} aria-label={`Gỡ ${sp.full_name}`} disabled={busy === 'rm' + sp.id} onClick={() => act('rm' + sp.id, () => exApi.unassign(p.id, sp.id))}><Icon name="x" size={14} /></button>}</span>
                                                    ) : locked ? <span className={s.muted}>Chưa phân công</span> : (
                                                        <select className={s.input} value="" disabled={busy === `as${r.id}${i}`} onChange={(e) => { const tid = Number(e.target.value); if (tid) act(`as${r.id}${i}`, () => exApi.assign(p.id, { schedule_id: grid.data!.schedule.id, room_id: r.id, teacher_id: tid })); }} aria-label={`Chọn giám thị ${i + 1} phòng ${r.code}`}>
                                                            <option value="">+ Chọn giáo viên…</option>
                                                            {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name} · {t.main_subject} ({t.sessions} buổi){t.main_subject === grid.data!.schedule.subject ? ' · dạy môn này' : ''}</option>)}
                                                        </select>
                                                    )}</td>;
                                                })}
                                            </tr>
                                        ))}
                                        </tbody></table></div>
                                    )}
                                </Card>
                            )}
                        </section>
                    </div>
                )
            ) : (
                load.error && !load.data ? <ErrorBox message={load.error} /> : !load.data ? <Skeleton h={300} /> : (
                    <Card title="Số buổi coi thi của giáo viên" sub="Nhấn một giáo viên để xem lịch coi thi cá nhân" flush>
                        <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Giáo viên</th><th>Môn chính</th><th className={s.r}>Số buổi</th><th>Phân bổ</th><th className={s.r}>Tổng giờ</th></tr></thead><tbody>
                        {load.data.map((t) => (
                            <tr key={t.id} className={s.click} onClick={() => setDuty(t)}><td><b>{t.full_name}</b><span className={s.sub}>{t.code}</span></td><td>{t.main_subject}</td><td className={s.r}>{t.sessions}</td>
                                <td><Bar value={pctOf(t.sessions, Math.max(1, ...load.data!.map((x) => x.sessions)))} tone="info" /></td><td className={s.r}>{(t.minutes / 60).toFixed(1).replace('.', ',')} giờ</td></tr>
                        ))}
                        </tbody></table></div>
                    </Card>
                )
            )}
            {auto && <AutoSuperviseDialog period={p} scheduleId={auto === 'one' ? sel?.id : undefined} onClose={() => setAuto(null)} onSaved={(m) => { toast('ok', m); setAuto(null); ex.reload(); }} />}
            {duty && <DutyDrawer pid={p.id} t={duty} onClose={() => setDuty(null)} />}
        </div>
    );
}

function DutyDrawer({ pid, t, onClose }: { pid: number; t: TeacherLoad; onClose: () => void }) {
    const q = useAsync<DutyRow[]>();
    useEffect(() => { q.run(() => exApi.duty(pid, t.id)); }, [pid, t.id]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <Drawer title={t.full_name} sub={`${t.code} · ${t.main_subject} · ${t.sessions} buổi coi thi`} onClose={onClose}>
            {q.error ? <ErrorBox message={q.error} /> : !q.data ? <Skeleton h={200} /> : q.data.length === 0 ? <Empty icon="shield" title="Chưa được phân công" /> : (
                <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Ngày</th><th>Giờ</th><th>Môn</th><th>Phòng</th><th>Nhiệm vụ</th></tr></thead><tbody>
                {q.data.map((d, i) => <tr key={i}><td><b>{d.weekday}</b><span className={s.sub}>{dmy(d.date)}</span></td><td>{d.start} – {d.end}</td><td>{d.subject} <GradeTag grade={d.grade} /></td><td>{d.room}</td><td>{DUTY[d.duty]}</td></tr>)}
                </tbody></table></div>
            )}
        </Drawer>
    );
}