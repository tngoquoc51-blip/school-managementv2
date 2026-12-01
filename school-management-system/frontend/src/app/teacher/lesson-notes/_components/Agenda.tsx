'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Agenda as AgendaT, AgendaSlot, Meta } from '../_lib/types';
import { useFeedback } from './feedback';
import { Preset } from './NewNoteModal';
import { Btn, cx, Empty, fmtDate, Icon, Ring, Skeleton, StatusBadge } from './ui';

/** Lịch dạy theo thời khóa biểu: mỗi tiết hiện giáo án đã gắn, hoặc nút gắn / soạn mới đúng tiết đó. */
export default function Agenda({ meta, refreshKey, onOpen, onNew, onChanged }: { meta: Meta; refreshKey: number; onOpen: (id: number) => void; onNew: (p: Preset) => void; onChanged: () => void }) {
    const { toast, confirm } = useFeedback();
    const [sem, setSem] = useState(meta.current.semester);
    const [week, setWeek] = useState(meta.current.week);
    const [data, setData] = useState<AgendaT | null>(null);
    const [err, setErr] = useState('');
    const [pick, setPick] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState('');

    const load = useCallback(() => {
        setErr('');
        api.agenda({ semester: sem, week_no: week }).then(setData).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tải được lịch dạy.'));
    }, [sem, week]);
    useEffect(() => { load(); }, [load, refreshKey]);

    const key = (s: AgendaSlot) => `${s.class_id}|${s.date}|${s.period}`;
    const fail = (e: unknown, t: string) => toast({ tone: 'error', title: t, text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' });

    const link = async (s: AgendaSlot) => {
        const id = Number(pick[key(s)]);
        if (!id) return;
        setBusy(key(s));
        try { await api.linkSlot(id, s.class_id, s.date, s.period); toast({ tone: 'success', title: 'Đã gắn giáo án vào tiết học', text: `${s.class_name} · tiết ${s.period} · ${fmtDate(s.date)}` }); load(); onChanged(); }
        catch (e) { fail(e, 'Chưa gắn được giáo án'); } finally { setBusy(''); }
    };
    const unlink = async (s: AgendaSlot) => {
        if (!s.note) return;
        const c = await confirm({ title: 'Gỡ giáo án khỏi tiết này?', text: `Giáo án “${s.note.title}” vẫn còn trong kho, chỉ không gắn với tiết ${s.period} lớp ${s.class_name} nữa.`, confirmLabel: 'Gỡ khỏi tiết', tone: 'danger' });
        if (!c.ok) return;
        try { await api.unlinkSlot(s.note.id, s.class_id); toast({ tone: 'success', title: 'Đã gỡ giáo án khỏi tiết học' }); load(); onChanged(); }
        catch (e) { fail(e, 'Chưa gỡ được'); }
    };
    const create = (s: AgendaSlot) => onNew({
        week, semester: sem, subjectId: s.subject_id, grade: s.grade, plannedDate: s.date,
        classes: [{ class_id: s.class_id, taught_on: s.date, period: s.period }],
        hint: `Giáo án sẽ được gắn sẵn với lớp ${s.class_name}, tiết ${s.period}, ngày ${fmtDate(s.date)}.`,
    });

    const isCur = sem === meta.current.semester && week === meta.current.week;
    const shift = (d: number) => setWeek((w) => Math.max(1, Math.min(40, w + d)));

    return (
        <div className="gn-agenda">
            <div className="gn-toolbar">
                <div className="gn-wk-nav">
                    <Btn size="sm" icon="chevL" onClick={() => shift(-1)} disabled={week <= 1} aria-label="Tuần trước" />
                    <div><b>Tuần {week}</b><span className="gn-mu">{data ? `${fmtDate(data.week.from)} – ${fmtDate(data.week.to)}` : '…'}</span></div>
                    <Btn size="sm" icon="chevR" onClick={() => shift(1)} disabled={week >= 40} aria-label="Tuần sau" />
                </div>
                <select value={sem} onChange={(e) => setSem(Number(e.target.value))} aria-label="Học kỳ">{meta.semesters.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
                {!isCur && <Btn size="sm" onClick={() => { setSem(meta.current.semester); setWeek(meta.current.week); }}>Về tuần này</Btn>}
                <span className="gn-grow" />
                {data && <span className={cx('gn-cover', data.stats.missing === 0 && data.stats.slots > 0 && 'full')}>
                    <Icon n={data.stats.missing === 0 && data.stats.slots > 0 ? 'check' : 'alert'} s={15} />{data.stats.linked}/{data.stats.slots} tiết đã có giáo án</span>}
            </div>

            {err ? <Empty icon="alert" title="Không tải được lịch dạy" text={err} action={<Btn icon="refresh" onClick={load}>Thử lại</Btn>} />
                : !data ? <Skeleton rows={3} h={120} />
                    : data.stats.slots === 0 ? <Empty icon="calendar" title="Tuần này không có tiết dạy" text="Thời khóa biểu của bạn chưa có tiết nào trong tuần này, hoặc thời khóa biểu chưa được xếp." />
                        : (
                            <div className="gn-days">
                                {data.days.filter((d) => d.slots.length > 0).map((d) => (
                                    <section key={d.date} className={cx('gn-day', d.is_today && 'today')}>
                                        <header><b>{d.label}</b><span>{fmtDate(d.date)}</span>{d.is_today && <em>Hôm nay</em>}</header>
                                        <div className="gn-slots">
                                            {d.slots.map((s) => {
                                                const cands = data.candidates.filter((c) => c.subject_id === s.subject_id);
                                                return (
                                                    <article key={key(s)} className={cx('gn-slot', s.note ? 'linked' : s.late ? 'late' : 'missing')}>
                                                        <div className="gn-slot-h"><span className="gn-period">Tiết {s.period}</span><span className="gn-mu">{s.start ? `${s.start}–${s.end}` : ''}</span>
                                                            <b>{s.class_name}</b><span className="gn-chip">{s.subject}</span></div>
                                                        {s.note ? (
                                                            <div className="gn-slot-note">
                                                                <button className="gn-slot-open" onClick={() => onOpen(s.note!.id)}><b>{s.note.title}</b>
                                                                    <span><StatusBadge s={s.note.status} />{s.note.is_taught && <em className="gn-done"><Icon n="check" s={13} />Đã dạy</em>}</span></button>
                                                                <Ring value={s.note.completeness} size={34} stroke={4} label={false} />
                                                                <button className="gn-ic-btn del" onClick={() => unlink(s)} title="Gỡ khỏi tiết"><Icon n="x" s={16} /></button>
                                                            </div>
                                                        ) : (
                                                            <div className="gn-slot-empty">
                                                                <p>{s.late ? 'Tiết đã qua, chưa có giáo án' : 'Chưa có giáo án cho tiết này'}</p>
                                                                {cands.length > 0 && (
                                                                    <div className="gn-slot-link">
                                                                        <select value={pick[key(s)] ?? ''} onChange={(e) => setPick((p) => ({ ...p, [key(s)]: e.target.value }))} aria-label="Chọn giáo án có sẵn">
                                                                            <option value="">Gắn giáo án có sẵn…</option>{cands.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                                                                        </select>
                                                                        <Btn size="sm" busy={busy === key(s)} disabled={!pick[key(s)]} onClick={() => link(s)}>Gắn</Btn>
                                                                    </div>
                                                                )}
                                                                <Btn size="sm" kind="soft" icon="plus" onClick={() => create(s)}>Soạn giáo án cho tiết này</Btn>
                                                            </div>
                                                        )}
                                                    </article>
                                                );
                                            })}
                                        </div>
                                    </section>
                                ))}
                            </div>
                        )}
        </div>
    );
}