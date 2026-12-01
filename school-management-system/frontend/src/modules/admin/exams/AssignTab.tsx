'use client';

import { useEffect, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Bar, Empty, Field, Spinner } from './ui';
import { STATUS, addMin, dm, errMsg, hm, weekday } from './lib';
import type { ExCtx } from './types';

export default function AssignTab({ ctx }: { ctx: ExCtx }) {
    const toast = useToast();
    const [periods, setPeriods] = useState<any[]>([]);
    const [sch, setSch] = useState<any | null>(null);
    const [sid, setSid] = useState<number | null>(null);
    const [det, setDet] = useState<any | null>(null);
    const [edit, setEdit] = useState<any | null>(null);
    const [overwrite, setOverwrite] = useState(false);
    const [busy, setBusy] = useState(false);
    const [short, setShort] = useState<string[]>([]);
    const pid = ctx.periodId;

    useEffect(() => {
        adminExams.periods(ctx.year).then((r: any[]) => {
            setPeriods(r);
            if (!r.find((p) => p.id === pid)) ctx.setPeriodId(r[0]?.id ?? null);
        }).catch((e) => toast.error('Không tải được kỳ thi', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ctx.year]);

    useEffect(() => {
        setSch(null);
        if (!pid) return;
        adminExams.schedule(pid).then((r) => {
            setSch(r);
            setSid((cur) => (r.items.find((i: any) => i.id === cur) ? cur : r.items[0]?.id ?? null));
        }).catch((e) => toast.error('Không tải được lịch thi', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pid, ctx.tick]);

    useEffect(() => {
        setDet(null);
        if (sid) adminExams.assignments(sid).then(setDet).catch((e) => toast.error('Không tải được phân công', errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sid, ctx.tick]);

    const locked = sch?.period?.status === 'closed';
    const auto = async (scheduleId: number | null) => {
        setBusy(true); setShort([]);
        try {
            const r = await adminExams.autoAssign(pid!, { schedule_id: scheduleId, overwrite });
            setShort(r.shortages || []);
            r.shortages?.length ? toast.warning(`Đã xếp ${r.assigned} phòng`, `${r.shortages.length} phòng còn thiếu giám thị.`) : toast.success(`Đã xếp ${r.assigned} phòng thi`, r.kept ? `Giữ nguyên ${r.kept} phòng đã phân công.` : 'Không có xung đột giờ coi thi.');
            ctx.bump();
        } catch (e) { toast.error('Không phân công tự động được', errMsg(e)); }
        setBusy(false);
    };

    const save = async () => {
        setBusy(true);
        try {
            await adminExams.saveAssignment(sid!, edit.class_id, { room: edit.room || null, proctor1_id: edit.p1 ? Number(edit.p1) : null, proctor2_id: edit.p2 ? Number(edit.p2) : null, note: edit.note || null });
            toast.success('Đã lưu phân công', `Lớp ${edit.class_name}`); setEdit(null); ctx.bump();
        } catch (e) { toast.error('Không lưu được phân công', errMsg(e)); }
        setBusy(false);
    };

    const clear = async (c: any) => {
        try { await adminExams.clearAssignment(sid!, c.class_id); toast.info('Đã xóa phân công', `Lớp ${c.class_name}`); ctx.bump(); }
        catch (e) { toast.error('Không xóa được', errMsg(e)); }
    };

    const cur = sch?.items?.find((i: any) => i.id === sid);
    const conflicts = (sch?.conflicts || []) as any[];

    if (!pid && periods.length === 0) return <div className="ex-card"><Empty icon="door" title="Chưa có kỳ thi" text="Tạo kỳ thi và lịch thi trước khi phân phòng." action={<button className="ex-btn pri" onClick={() => ctx.go('periods')}>Đến tab Kỳ thi</button>} /></div>;

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <select className="ex-sel" style={{ minWidth: 260 }} value={pid ?? ''} onChange={(e) => ctx.setPeriodId(Number(e.target.value))}>{periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                    {sch && <Badge tone={STATUS[sch.period.status]?.tone || 'slate'}>{STATUS[sch.period.status]?.label}</Badge>}
                    <div className="ex-grow" />
                    <label className="ex-check"><input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} />Ghi đè phân công cũ</label>
                    <button className="ex-btn" disabled={busy || locked || !cur} onClick={() => auto(sid)}><Icon name="swap" size={15} />Tự động xếp môn này</button>
                    <button className="ex-btn pri" disabled={busy || locked || !sch?.items?.length} onClick={() => auto(null)}><Icon name="layers" size={15} />Tự động xếp cả kỳ thi</button>
                </div>
                <div className="ex-note" style={{ marginTop: 12 }}><Icon name="info" size={17} /><span>Mỗi lớp thi tại phòng học của lớp với 2 giám thị. Hệ thống tránh trùng giờ, không xếp giáo viên coi thi lớp mình dạy môn đó hoặc chủ nhiệm, và chia đều số ca.</span></div>
            </div>

            {short.length > 0 && <div className="ex-alerts">{short.slice(0, 5).map((s, i) => <div key={i} className="ex-alert warn"><Icon name="alert" size={17} /><span>{s}</span></div>)}</div>}

            {!sch ? <Spinner /> : sch.items.length === 0 ? (
                <div className="ex-card"><Empty title="Kỳ thi chưa có lịch thi" text="Thêm lịch thi ở tab “Lịch thi” rồi quay lại phân công." action={<button className="ex-btn pri" onClick={() => ctx.go('schedule')}>Đến tab Lịch thi</button>} /></div>
            ) : (
                <>
                    <div className="ex-sel-sch">
                        {sch.items.map((i: any) => {
                            const pct = i.class_need ? Math.round((i.class_done * 100) / i.class_need) : 0;
                            return (
                                <button key={i.id} className={`ex-sch ${sid === i.id ? 'on' : ''}`} onClick={() => setSid(i.id)}>
                                    <b>{i.subject} · K{i.grade}</b>
                                    <small>{weekday(i.exam_date)} {dm(i.exam_date)} · {hm(i.start_time)}–{addMin(i.start_time, i.duration_minutes)}</small>
                                    <div className="ex-prog"><Bar value={pct} tone={pct >= 100 ? 'green' : pct > 0 ? 'amber' : 'red'} /><span>{i.class_done}/{i.class_need}</span></div>
                                </button>
                            );
                        })}
                    </div>

                    <div className="ex-card">
                        <div className="ex-card-h"><h3>{cur ? `${cur.subject} – Khối ${cur.grade}` : 'Phòng thi'}</h3>{cur && <small>{weekday(cur.exam_date)} {dm(cur.exam_date)} · {hm(cur.start_time)}–{addMin(cur.start_time, cur.duration_minutes)} · {cur.exam_format}</small>}</div>
                        {!det ? <Spinner /> : (
                            <div className="ex-tw"><table className="ex-t"><thead><tr><th>Lớp</th><th>Sĩ số</th><th>Phòng thi</th><th>Giám thị</th><th>GV bộ môn lớp</th><th /></tr></thead><tbody>
                            {det.classes.map((c: any) => (
                                <tr key={c.class_id}>
                                    <td><b>{c.class_name}</b><small>GVCN: {c.homeroom_name || '—'}</small></td>
                                    <td>{c.students}</td>
                                    <td>{c.room ? <Badge tone="indigo">{c.room}</Badge> : <span className="ex-miss">Chưa có phòng</span>}</td>
                                    <td>{c.proctor1_name || c.proctor2_name ? <div className="ex-pers"><span><Icon name="user" size={13} />{c.proctor1_name || <i className="ex-miss">Thiếu GT1</i>}</span><span><Icon name="user" size={13} />{c.proctor2_name || <i className="ex-miss">Thiếu GT2</i>}</span></div> : <span className="ex-miss">Chưa phân công</span>}</td>
                                    <td>{c.subject_teacher || '—'}</td>
                                    <td><div className="ex-acts">
                                        <button className="ex-ibtn" title="Sửa" disabled={locked} onClick={() => setEdit({ class_id: c.class_id, class_name: c.class_name, room: c.room || c.class_room || c.class_name, p1: c.proctor1_id || '', p2: c.proctor2_id || '', note: c.note || '' })}><Icon name="edit" size={16} /></button>
                                        {c.assignment_id && <button className="ex-ibtn dng" title="Xóa phân công" disabled={locked} onClick={() => clear(c)}><Icon name="trash" size={16} /></button>}
                                    </div></td>
                                </tr>
                            ))}
                            </tbody></table></div>
                        )}
                    </div>

                    <div className="ex-card">
                        <div className="ex-card-h"><h3>Kiểm tra xung đột</h3><small>{conflicts.length ? `${conflicts.length} mục` : ''}</small></div>
                        {conflicts.length === 0 ? <div className="ex-okbox"><Icon name="check" size={19} />Không có xung đột lịch thi, phòng hay giám thị.</div> : (
                            <div className="ex-alerts">{conflicts.slice(0, 30).map((c, i) => <div key={i} className={`ex-alert ${c.severity}`}><Icon name={c.severity === 'info' ? 'info' : 'alert'} size={17} /><span>{c.text}</span></div>)}</div>
                        )}
                    </div>
                </>
            )}

            <Modal open={!!edit} onClose={() => setEdit(null)} title={`Phân công lớp ${edit?.class_name || ''}`} subtitle={cur ? `${cur.subject} – ${dm(cur.exam_date)} ${hm(cur.start_time)}` : ''}
                   footer={<><button className="a-btn" onClick={() => setEdit(null)}>Hủy</button><button className="a-btn pri" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu phân công'}</button></>}>
                {edit && (
                    <div className="ex ex-form" style={{ minHeight: 0 }}>
                        <Field label="Phòng thi">
                            <input className="ex-in" list="ex-rooms" maxLength={30} value={edit.room} onChange={(e) => setEdit({ ...edit, room: e.target.value })} />
                            <datalist id="ex-rooms">{ctx.meta.rooms.map((r: any) => <option key={r.code} value={r.code}>{r.name}</option>)}{ctx.meta.classes.map((c: any) => <option key={`c${c.id}`} value={c.room || c.name} />)}</datalist>
                        </Field>
                        <div className="ex-grid2">
                            {(['p1', 'p2'] as const).map((k, n) => (
                                <Field key={k} label={`Giám thị ${n + 1}`}>
                                    <select className="ex-sel" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}>
                                        <option value="">— Chưa chọn —</option>
                                        {ctx.meta.teachers.map((t: any) => <option key={t.id} value={t.id}>{t.full_name}{t.main_subject ? ` (${t.main_subject})` : ''}</option>)}
                                    </select>
                                </Field>
                            ))}
                        </div>
                        <Field label="Ghi chú"><input className="ex-in" maxLength={255} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
                    </div>
                )}
            </Modal>
        </div>
    );
}