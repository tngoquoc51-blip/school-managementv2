'use client';

import { useEffect, useMemo, useState } from 'react';
import { errMsg, trackApi } from '@/modules/homeroom/progress/service';
import type { Meta, Profile, Sem } from '@/modules/homeroom/progress/types';
import { LV, NOTE_KIND, PLAN_ST, SEMS, age, ckNeeded, dmy, evaluateLevel, f1, f2, signed } from '@/modules/homeroom/progress/util';
import { Empty, Icon, Modal, Skeleton, useUI } from '@/app/bgh/rewards/ui';
import { LineChart } from './charts';
import { LevelChip, Score } from './parts';

type Sub = 'grades' | 'trend' | 'sim' | 'track' | 'links';
const SUBS: { k: Sub; l: string }[] = [{ k: 'grades', l: 'Điểm chi tiết' }, { k: 'trend', l: 'Xu hướng' }, { k: 'sim', l: 'Mô phỏng & mục tiêu' }, { k: 'track', l: 'Theo dõi & hỗ trợ' }, { k: 'links', l: 'Chuyên cần & khen thưởng' }];

/** Hồ sơ học lực của MỘT học sinh – dữ liệu lấy theo đúng mã học sinh, chỉ trong lớp của giáo viên chủ nhiệm */
export default function StudentDrawer({ id, meta, sem, yearId, onClose, changed }: { id: number; meta: Meta; sem: Sem; yearId: number; onClose: () => void; changed: () => void }) {
    const { toast, confirm } = useUI();
    const [p, setP] = useState<Profile | null>(null);
    const [err, setErr] = useState('');
    const [sub, setSub] = useState<Sub>('grades');
    const [per, setPer] = useState<Sem>(sem);

    const load = () => trackApi.profile(id, yearId).then(setP).catch((e) => setErr(errMsg(e)));
    useEffect(() => { setP(null); setErr(''); setSub('grades'); load(); /* eslint-disable-next-line */ }, [id, yearId]);

    // --- mô phỏng ---
    const [sim, setSim] = useState<Record<number, string>>({});
    const [subTarget, setSubTarget] = useState('6.5');
    const [goal, setGoal] = useState('');
    const [goalNote, setGoalNote] = useState('');
    useEffect(() => { setSim({}); }, [per, id]);

    // --- biểu mẫu ---
    const [noteKind, setNoteKind] = useState<'follow' | 'parent' | 'praise' | 'warn'>('follow');
    const [noteText, setNoteText] = useState('');
    const [plan, setPlan] = useState({ title: '', subject_id: '', actions: '', due_date: '' });
    const [aw, setAw] = useState({ title: '', reason: '' });
    const [busy, setBusy] = useState(false);

    const pp = p?.periods[per];
    const periodLabel = per === 'year' ? 'cả năm học' : `học kỳ ${per}`;
    const simResult = useMemo(() => {
        if (!pp) return null;
        const subs = pp.subjects.map((s) => ({ id: s.subject_id, tbm: sim[s.subject_id] !== undefined && sim[s.subject_id] !== '' && !s.assessed ? Number(sim[s.subject_id]) : s.tbm, assessment: s.assessment }));
        return evaluateLevel(subs, meta.key_subject_ids);
    }, [pp, sim, meta.key_subject_ids]);

    if (err) return <Modal title="Hồ sơ học lực" drawer onClose={onClose} footer={<button className="btn ghost" onClick={onClose}>Đóng</button>}><div className="rw-err"><Icon n="alert" />{err}</div></Modal>;
    if (!p || !pp) return <Modal title="Hồ sơ học lực" drawer onClose={onClose}><Skeleton h={320} /></Modal>;

    const can = p.can_write;
    const wrap = async (fn: () => Promise<{ message?: string }>, ok: string, after?: () => void) => {
        if (busy) return;
        setBusy(true);
        try { const r = await fn(); toast('success', ok, r.message); after?.(); await load(); changed(); }
        catch (e) { toast('error', 'Không thực hiện được', errMsg(e)); }
        setBusy(false);
    };
    const goalFor = (s: 1 | 2) => p.goals.find((g) => g.semester === s);
    const g = per !== 'year' ? goalFor(Number(per) as 1 | 2) : undefined;
    const numeric = pp.subjects.filter((s) => !s.assessed);

    const histLabels: string[] = [];
    const histPts: (number | null)[] = [];
    p.history.forEach((h) => { histLabels.push('HK1 ' + h.label.replace(/\s/g, '').slice(2)); histPts.push(h['1'].avg); histLabels.push('HK2 ' + h.label.replace(/\s/g, '').slice(2)); histPts.push(h['2'].avg); });

    return (
        <Modal title="Hồ sơ học lực học sinh" drawer onClose={onClose}
               footer={<><button className="btn ghost" onClick={() => window.print()}><Icon n="print" s={16} />In phiếu theo dõi</button><span className="spacer" /><button className="btn ghost" onClick={onClose}>Đóng</button></>}>
            <div className="rw-stack">
                <div className="pt-pf">
                    <span className="av">{p.student.full_name.split(' ').slice(-1)[0][0]}</span>
                    <div><h3>{p.student.full_name}</h3><small>{p.student.code} · {p.student.gender || '—'} · {dmy(p.student.birth_date)}{age(p.student.birth_date) ? ` (${age(p.student.birth_date)} tuổi)` : ''} · Lớp {p.class.name} · GVCN {p.class.homeroom_name || '—'}</small></div>
                    <div className="kp">
                        <div><b>{f2(pp.avg)}</b><span>ĐTB {periodLabel}</span></div>
                        <div><b><LevelChip level={pp.level} /></b><span>Học lực</span></div>
                        <div><b>{pp.rank ?? '—'}/{pp.class_size}</b><span>Hạng trong lớp</span></div>
                        <div><b>{pp.conduct ?? '—'}</b><span>Hạnh kiểm</span></div>
                    </div>
                </div>

                <div className="row"><div className="seg">{SEMS.map((s) => <button key={s.k} className={per === s.k ? 'on' : ''} onClick={() => setPer(s.k)}>{s.l}</button>)}</div>
                    {pp.below5 > 0 && <span className="pt-lv warn">{pp.below5} môn dưới 5,0</span>}{pp.below35 > 0 && <span className="pt-lv bad">{pp.below35} môn dưới 3,5</span>}</div>

                <div className="pt-sub">{SUBS.map((s) => <button key={s.k} className={sub === s.k ? 'on' : ''} onClick={() => setSub(s.k)}>{s.l}</button>)}</div>

                {/* ===================== Điểm chi tiết ===================== */}
                {sub === 'grades' && (
                    <div className="panel" style={{ overflow: 'auto' }}>
                        <table className="tbl">
                            <thead>{per === 'year'
                                ? <tr><th>Môn học</th><th className="num">HK1</th><th className="num">HK2</th><th className="num">Cả năm</th><th className="num">TB lớp</th><th className="num">Chênh</th></tr>
                                : <tr><th>Môn học</th><th className="num">TX1</th><th className="num">TX2</th><th className="num">TX3</th><th className="num">TX4</th><th className="num">GK</th><th className="num">CK</th><th className="num">TBM</th><th className="num">TB lớp</th><th className="num">Chênh</th></tr>}</thead>
                            <tbody>
                            {pp.subjects.map((s) => per === 'year' ? (
                                <tr key={s.subject_id}><td><b>{s.name}</b></td>
                                    {s.assessed ? <td colSpan={3} className="num"><span className={`pt-lv ${s.assessment === 'Đạt' ? 'good' : 'bad'}`}>{s.assessment}</span></td>
                                        : <><td className="num"><Score v={s.hk1} /></td><td className="num"><Score v={s.hk2} /></td><td className="num"><Score v={s.tbm} /></td></>}
                                    <td className="num">{f2(s.class_avg)}</td><td className="num">{s.delta !== null ? <span className={s.delta >= 0 ? 'badge good' : 'badge bad'}>{signed(s.delta)}</span> : '—'}</td></tr>
                            ) : (
                                <tr key={s.subject_id}><td><b>{s.name}</b></td>
                                    {[...s.tx, s.gk, s.ck].map((v, i) => <td key={i} className="num">{v === null ? '—' : f1(v)}</td>)}
                                    <td className="num">{s.assessed ? <span className={`pt-lv ${s.assessment === 'Đạt' ? 'good' : 'bad'}`}>{s.assessment}</span> : <Score v={s.tbm} />}</td>
                                    <td className="num">{f2(s.class_avg)}</td><td className="num">{s.delta !== null ? <span className={s.delta >= 0 ? 'badge good' : 'badge bad'}>{signed(s.delta)}</span> : '—'}</td></tr>
                            ))}
                            </tbody>
                        </table>
                        <div className="hint" style={{ padding: '10px 14px' }}>TBM = (TX1 + TX2 + TX3 + TX4 + 2×GK + 3×CK) ÷ 9. Điểm cả năm của môn = (HK1 + 2×HK2) ÷ 3. Xếp loại theo Thông tư 22/2021.</div>
                    </div>
                )}

                {/* ===================== Xu hướng ===================== */}
                {sub === 'trend' && (
                    <>
                        <div className="rw-cols">
                            <div className="panel"><div className="ph"><h3>Điểm trung bình qua các kỳ</h3></div><div className="pb">
                                {histPts.some((x) => x !== null) ? <LineChart labels={histLabels} series={[{ name: p.student.full_name, color: '#1a63c0', points: histPts }]} min={3} max={10} /> : <Empty icon="info" text="Chưa có dữ liệu." />}</div></div>
                            <div className="panel" style={{ overflow: 'auto' }}><div className="ph"><h3>Lịch sử các năm học</h3></div>
                                <table className="tbl"><thead><tr><th>Năm học</th><th>HK1</th><th>HK2</th><th>Cả năm</th></tr></thead><tbody>
                                {p.history.map((h) => <tr key={h.year_id}><td><b>{h.label}</b></td>{(['1', '2', 'year'] as const).map((k) => <td key={k}><Score v={h[k].avg} d={2} /> <LevelChip level={h[k].level} />{h[k].conduct && <div className="hint">HK: {h[k].conduct}</div>}</td>)}</tr>)}
                                </tbody></table></div>
                        </div>
                        <div className="rw-cols">
                            <div className="panel"><div className="ph"><h3>Điểm các môn so với TB lớp ({periodLabel})</h3></div><div className="pb">
                                {numeric.map((s) => (
                                    <div className="pt-cmp" key={s.subject_id}><b>{s.name}</b>
                                        <div className="t"><i style={{ width: `${(s.tbm ?? 0) * 10}%` }} />{s.class_avg !== null && <em style={{ left: `calc(${s.class_avg * 10}% - 1px)` }} />}</div><b style={{ textAlign: 'right' }}>{f1(s.tbm)}</b></div>
                                ))}
                                <div className="pt-legend"><span><i style={{ background: '#1a63c0' }} />Điểm của em</span><span><i style={{ background: '#c48a1c' }} />TB lớp</span></div></div></div>
                            <div className="panel"><div className="ph"><h3>Môn mạnh / môn cần cải thiện</h3></div><div className="pb" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                                <div><div className="hint">Nổi trội so với lớp</div>{p.strengths.map((s) => <div key={s.subject_id} style={{ margin: '6px 0' }}><b>{s.name}</b> <span className="badge good">{signed(s.delta)}</span></div>)}</div>
                                <div><div className="hint">Thấp hơn lớp nhiều nhất</div>{p.weaknesses.map((s) => <div key={s.subject_id} style={{ margin: '6px 0' }}><b>{s.name}</b> <span className="badge bad">{signed(s.delta)}</span></div>)}</div></div></div>
                        </div>
                    </>
                )}

                {/* ===================== Mô phỏng + mục tiêu ===================== */}
                {sub === 'sim' && (per === 'year' ? <div className="rw-err"><Icon n="info" />Chọn Học kỳ 1 hoặc Học kỳ 2 để mô phỏng điểm và đặt mục tiêu.</div> : (
                    <>
                        <div className="rw-cols">
                            <div className="panel"><div className="ph"><h3>Mô phỏng: nếu điểm các môn thay đổi…</h3></div><div className="pb pt-sim">
                                <div className="muted" style={{ marginBottom: 8 }}>Nhập TBM dự kiến của từng môn để xem học lực thay đổi thế nào (không ghi vào DB).</div>
                                <table className="tbl"><thead><tr><th>Môn</th><th className="num">TBM hiện tại</th><th className="num">TBM dự kiến</th></tr></thead><tbody>
                                {numeric.map((s) => <tr key={s.subject_id}><td><b>{s.name}</b></td><td className="num"><Score v={s.tbm} /></td>
                                    <td className="num"><input type="number" min="0" max="10" step="0.1" value={sim[s.subject_id] ?? ''} placeholder={f1(s.tbm)} onChange={(e) => setSim((x) => ({ ...x, [s.subject_id]: e.target.value }))} /></td></tr>)}
                                </tbody></table>
                                <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => setSim({})}>Đặt lại</button>
                            </div></div>
                            <div className="panel"><div className="ph"><h3>Kết quả mô phỏng</h3></div><div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                                <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                                    <div><div className="hint">Hiện tại</div><b style={{ fontSize: 22 }}>{f2(pp.avg)}</b> <LevelChip level={pp.level} /></div><Icon n="back" s={18} />
                                    <div><div className="hint">Sau mô phỏng</div><b style={{ fontSize: 22 }}>{f2(simResult?.avg)}</b> <LevelChip level={simResult?.level} /></div>
                                    {simResult?.avg != null && pp.avg != null && <span className={`badge ${simResult.avg >= pp.avg ? 'good' : 'bad'}`}>{signed(simResult.avg - pp.avg)}</span>}
                                </div>
                                {simResult?.level && pp.level && simResult.level !== pp.level && <div className="pt-ck ok"><Icon n="info" s={16} /><div>Học lực chuyển từ <b>{LV[pp.level].l}</b> sang <b>{LV[simResult.level].l}</b>.</div></div>}
                                <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%' }} />
                                <b>Mục tiêu điểm trung bình {periodLabel}</b>
                                {g && <div className="muted">Mục tiêu đã đặt: <b>{f1(Number(g.target_avg))}</b>{pp.avg != null && <> · {pp.avg >= Number(g.target_avg) ? <span className="badge good">Đã đạt</span> : <span className="badge warn">Còn thiếu {f2(Number(g.target_avg) - pp.avg)}</span>}</>}{g.note ? ` · ${g.note}` : ''}</div>}
                                {can && <div className="grid2"><label className="fld">Mục tiêu ĐTB<input type="number" min="3" max="10" step="0.1" value={goal} placeholder={g ? String(g.target_avg) : '7.5'} onChange={(e) => setGoal(e.target.value)} /></label>
                                    <label className="fld">Ghi chú<input value={goalNote} onChange={(e) => setGoalNote(e.target.value)} placeholder="Cam kết của học sinh…" /></label></div>}
                                {can && <button className="btn primary" disabled={busy || !goal} onClick={() => wrap(() => trackApi.saveGoal(id, { semester: Number(per), target_avg: Number(goal), note: goalNote || null, year_id: yearId }), 'Đã lưu mục tiêu', () => { setGoal(''); setGoalNote(''); })}>Lưu mục tiêu</button>}
                            </div></div>
                        </div>
                        <div className="panel" style={{ overflow: 'auto' }}>
                            <div className="ph"><h3>Điểm cuối kỳ (CK) cần đạt để mỗi môn có TBM ≥</h3><span className="spacer" /><input type="number" min="3" max="10" step="0.5" value={subTarget} onChange={(e) => setSubTarget(e.target.value)} style={{ width: 80 }} aria-label="TBM mục tiêu của môn" /></div>
                            <table className="tbl"><thead><tr><th>Môn</th><th className="num">TX đã có</th><th className="num">GK</th><th className="num">CK hiện tại</th><th className="num">CK cần đạt</th></tr></thead><tbody>
                            {numeric.map((s) => {
                                const need = ckNeeded(s.tx, s.gk, Number(subTarget) || 0);
                                return <tr key={s.subject_id}><td><b>{s.name}</b></td><td className="num">{s.tx.filter((x) => x !== null).map((x) => f1(x as number)).join(' · ') || '—'}</td><td className="num">{f1(s.gk)}</td><td className="num">{f1(s.ck)}</td>
                                    <td className="num">{need === null ? '—' : need > 10 ? <span className="badge bad">Không thể đạt</span> : need <= 0 ? <span className="badge good">Đã đạt</span> : <b>{f1(need)}</b>}</td></tr>;
                            })}
                            </tbody></table>
                        </div>
                    </>
                ))}

                {/* ===================== Theo dõi & hỗ trợ ===================== */}
                {sub === 'track' && (
                    <div className="rw-cols">
                        <div className="panel"><div className="ph"><h3>Ghi chú theo dõi ({p.notes.length})</h3></div><div className="pb">
                            {can && (
                                <div style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <div className="seg">{(Object.keys(NOTE_KIND) as (keyof typeof NOTE_KIND)[]).map((k) => <button key={k} className={noteKind === k ? 'on' : ''} onClick={() => setNoteKind(k as any)}>{NOTE_KIND[k].l}</button>)}</div>
                                    <textarea className="pt-ta" value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Nội dung trao đổi, nhận xét, cam kết…" />
                                    <button className="btn primary" disabled={busy || noteText.trim().length < 3} onClick={() => wrap(() => trackApi.addNote(id, { kind: noteKind, content: noteText, year_id: yearId }), 'Đã ghi vào hồ sơ theo dõi', () => setNoteText(''))}>Ghi vào hồ sơ</button>
                                </div>
                            )}
                            {!p.notes.length ? <Empty icon="log" text="Chưa có ghi chú nào." /> : p.notes.map((n) => (
                                <div className="pt-note" key={n.id}><span className={`ic ${NOTE_KIND[n.kind].tone}`}><Icon n={NOTE_KIND[n.kind].icon} s={15} /></span>
                                    <div style={{ flex: 1 }}><b style={{ fontSize: 12.5 }}>{NOTE_KIND[n.kind].l}</b><div style={{ lineHeight: 1.5 }}>{n.content}</div><div className="hint">{n.created_by_name} · {dmy(n.created_at.slice(0, 10))}</div></div>
                                    {can && <button className="icon-btn" title="Xóa" onClick={async () => { if (await confirm({ title: 'Xóa ghi chú?', danger: true, ok: 'Xóa', msg: 'Ghi chú sẽ bị xóa khỏi hồ sơ.' })) wrap(() => trackApi.delNote(n.id), 'Đã xóa ghi chú'); }}><Icon n="trash" s={15} /></button>}
                                </div>
                            ))}
                        </div></div>

                        <div className="panel"><div className="ph"><h3>Kế hoạch hỗ trợ ({p.plans.length})</h3></div><div className="pb">
                            {can && (
                                <div style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <input value={plan.title} onChange={(e) => setPlan({ ...plan, title: e.target.value })} placeholder="Tên kế hoạch (ví dụ: Kèm cặp môn Toán)" />
                                    <div className="grid2"><select value={plan.subject_id} onChange={(e) => setPlan({ ...plan, subject_id: e.target.value })}><option value="">Môn liên quan (nếu có)</option>{meta.subjects.filter((s) => !s.assessed).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                                        <input type="date" value={plan.due_date} onChange={(e) => setPlan({ ...plan, due_date: e.target.value })} aria-label="Hạn hoàn thành" /></div>
                                    <textarea className="pt-ta" value={plan.actions} onChange={(e) => setPlan({ ...plan, actions: e.target.value })} placeholder="Biện pháp: bạn kèm cặp, bài tập củng cố, lịch kiểm tra lại…" />
                                    <button className="btn primary" disabled={busy || plan.title.trim().length < 3} onClick={() => wrap(() => trackApi.addPlan(id, { title: plan.title, subject_id: plan.subject_id ? Number(plan.subject_id) : null, actions: plan.actions || null, due_date: plan.due_date || null, year_id: yearId }), 'Đã lập kế hoạch hỗ trợ', () => setPlan({ title: '', subject_id: '', actions: '', due_date: '' }))}>Lập kế hoạch</button>
                                </div>
                            )}
                            {!p.plans.length ? <Empty icon="flag" text="Chưa có kế hoạch hỗ trợ." /> : p.plans.map((x) => (
                                <div className={`pt-plan${x.status === 'done' ? ' done' : ''}`} key={x.id} style={{ marginBottom: 10 }}>
                                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><b style={{ flex: 1 }}>{x.title}</b><span className={`pt-lv ${PLAN_ST[x.status].tone}`}>{PLAN_ST[x.status].l}</span></div>
                                    {x.actions && <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>{x.actions}</div>}
                                    <div className="hint">{x.subject_name ? `Môn ${x.subject_name} · ` : ''}{x.owner_name || '—'}{x.due_date ? ` · hạn ${dmy(x.due_date)}` : ''}</div>
                                    {can && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                        {(['todo', 'doing', 'done'] as const).filter((s) => s !== x.status).map((s) => <button key={s} className="btn ghost sm" onClick={() => wrap(() => trackApi.updatePlan(x.id, { status: s }), 'Đã cập nhật kế hoạch')}>→ {PLAN_ST[s].l}</button>)}
                                        <button className="icon-btn" title="Xóa" onClick={async () => { if (await confirm({ title: 'Xóa kế hoạch?', danger: true, ok: 'Xóa', msg: `Kế hoạch "${x.title}" sẽ bị xóa.` })) wrap(() => trackApi.delPlan(x.id), 'Đã xóa kế hoạch'); }}><Icon n="trash" s={15} /></button></div>}
                                </div>
                            ))}
                        </div></div>
                    </div>
                )}

                {/* ===================== Liên kết: chuyên cần, sổ đầu bài, khen thưởng ===================== */}
                {sub === 'links' && (
                    <div className="rw-cols">
                        <div className="panel"><div className="ph"><h3>Chuyên cần năm học (điểm danh từng tiết)</h3></div><div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                                <span className={`pt-lv ${p.attendance.rate !== null && p.attendance.rate < 90 ? 'bad' : 'good'}`}>Chuyên cần {p.attendance.rate !== null ? f1(p.attendance.rate) + '%' : '—'}</span>
                                <span className="pt-lv bad">Vắng không phép {p.attendance.unexcused}</span><span className="pt-lv info">Vắng có phép {p.attendance.excused}</span><span className="pt-lv warn">Đi muộn {p.attendance.late}</span>
                            </div>
                            <div className="hint">Tổng {p.attendance.total} lượt điểm danh trong năm học.</div>
                            <b>Ghi chú nề nếp từ Sổ đầu bài</b>
                            {!p.lesson_notes.length ? <div className="muted">Chưa có ghi chú nào.</div> : p.lesson_notes.map((n) => <div key={n.id} className="pt-note"><span className={`ic ${n.kind === 'praise' ? 'good' : n.kind === 'violation' ? 'bad' : 'info'}`}><Icon n={n.kind === 'praise' ? 'star' : n.kind === 'violation' ? 'alert' : 'info'} s={15} /></span><div><div style={{ lineHeight: 1.5 }}>{n.content}</div><div className="hint">{dmy(n.note_date)}</div></div></div>)}
                        </div></div>
                        <div className="panel"><div className="ph"><h3>Khen thưởng của học sinh</h3></div><div className="pb" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {!p.awards.length ? <div className="muted">Chưa có khen thưởng nào.</div> : p.awards.map((a) => <div key={a.id} className="mini" style={{ padding: '8px 0' }}><span className="n"><b>{a.title}</b><span>{dmy(a.created_at.slice(0, 10))}</span></span><span className={`badge ${a.status === 'approved' ? 'good' : a.status === 'rejected' ? 'bad' : 'warn'}`}>{a.status === 'approved' ? 'Đã duyệt' : a.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}</span></div>)}
                            {can && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
                                    <b>Đề xuất khen thưởng tới Ban Giám hiệu</b>
                                    <input value={aw.title} onChange={(e) => setAw({ ...aw, title: e.target.value })} placeholder={pp.level ? `Học sinh ${LV[pp.level].l} ${periodLabel}` : 'Danh hiệu khen thưởng'} />
                                    <textarea className="pt-ta" value={aw.reason} onChange={(e) => setAw({ ...aw, reason: e.target.value })} placeholder={`ĐTB ${f2(pp.avg)}, xếp hạng ${pp.rank}/${pp.class_size} trong lớp…`} />
                                    <button className="btn brass" disabled={busy || aw.title.trim().length < 3 || aw.reason.trim().length < 5} onClick={() => wrap(() => trackApi.award(id, { title: aw.title, reason: aw.reason, period_label: periodLabel, year_id: yearId }), 'Đã gửi đề xuất khen thưởng', () => setAw({ title: '', reason: '' }))}><Icon n="award" s={16} />Gửi đề xuất</button>
                                </div>
                            )}
                        </div></div>
                    </div>
                )}
            </div>

            {/* Phiếu theo dõi học lực – chỉ hiện khi in */}
            <div className="pt-sheet">
                <h2>PHIẾU THEO DÕI HỌC LỰC</h2>
                <div className="sub">Năm học {p.year.label} · {per === 'year' ? 'Cả năm' : `Học kỳ ${per}`}</div>
                <div style={{ fontSize: 13 }}><b>Học sinh:</b> {p.student.full_name} &nbsp;·&nbsp; <b>Mã:</b> {p.student.code} &nbsp;·&nbsp; <b>Lớp:</b> {p.class.name} &nbsp;·&nbsp; <b>GVCN:</b> {p.class.homeroom_name || '—'}</div>
                <table><thead><tr><th>Môn học</th>{per === 'year' ? <><th>HK1</th><th>HK2</th><th>Cả năm</th></> : <><th>TX1</th><th>TX2</th><th>TX3</th><th>TX4</th><th>GK</th><th>CK</th><th>TBM</th></>}<th>TB lớp</th></tr></thead>
                    <tbody>{pp.subjects.map((s) => <tr key={s.subject_id}><td className="l">{s.name}</td>
                        {per === 'year' ? <><td>{s.assessed ? s.assessment : f1(s.hk1)}</td><td>{s.assessed ? '' : f1(s.hk2)}</td><td>{s.assessed ? '' : f1(s.tbm)}</td></> : <>{[...s.tx, s.gk, s.ck].map((v, i) => <td key={i}>{v === null ? '' : f1(v)}</td>)}<td><b>{s.assessed ? s.assessment : f1(s.tbm)}</b></td></>}
                        <td>{s.assessed ? '' : f2(s.class_avg)}</td></tr>)}</tbody></table>
                <p style={{ marginTop: 10, fontSize: 13 }}><b>Điểm trung bình:</b> {f2(pp.avg)} &nbsp;·&nbsp; <b>Học lực:</b> {pp.level ? LV[pp.level].l : '—'} &nbsp;·&nbsp; <b>Hạng:</b> {pp.rank ?? '—'}/{pp.class_size} &nbsp;·&nbsp; <b>Hạnh kiểm:</b> {pp.conduct ?? '—'}</p>
                <div className="sg"><div>Giáo viên chủ nhiệm<br /><i>(ký, ghi rõ họ tên)</i></div><div>Phụ huynh học sinh<br /><i>(ký, ghi rõ họ tên)</i></div></div>
            </div>
        </Modal>
    );
}