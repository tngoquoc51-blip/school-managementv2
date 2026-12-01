'use client';

import { useEffect, useMemo, useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { ConfirmDialog, Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Bar, Empty, Spinner } from '@/modules/admin/exams/ui';
import { errMsg } from '@/modules/admin/exams/lib';
import { DAY, cellStyle, key, subjColor } from './lib';
import type { TtCtx } from './types';

export default function ClassTab({ ctx }: { ctx: TtCtx }) {
    const toast = useToast();
    const [grade, setGrade] = useState(0);
    const [d, setD] = useState<any>(null);
    const [cells, setCells] = useState<Record<string, number | null>>({});
    const [orig, setOrig] = useState<Record<string, number | null>>({});
    const [brush, setBrush] = useState<number | 'erase' | null>(null);
    const [pick, setPick] = useState<string | null>(null);
    const [drag, setDrag] = useState<string | null>(null);
    const [over, setOver] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [clear, setClear] = useState(false);
    const periods: any[] = ctx.meta.periods; const days: number[] = ctx.meta.days;
    const classes: any[] = useMemo(() => ctx.meta.classes.filter((c: any) => !grade || c.grade === grade), [ctx.meta, grade]);
    const cid = ctx.classId ?? classes[0]?.id ?? null;

    useEffect(() => {
        setD(null);
        if (!cid) return;
        adminTimetable.classGrid(cid).then((r) => {
            setD(r);
            const m: Record<string, number | null> = {};
            days.forEach((dd) => periods.forEach((p) => { m[key(dd, p.id)] = null; }));
            r.cells.forEach((c: any) => { m[key(Number(c.weekday), Number(c.period))] = Number(c.class_subject_id); });
            setCells({ ...m }); setOrig({ ...m }); setBrush(null);
        }).catch((e) => { toast.error('Không tải được thời khóa biểu lớp', errMsg(e)); setD({ class: { name: '' }, subjects: [], cells: [], busy: [] }); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cid, ctx.tick]);

    const subj = useMemo(() => { const m = new Map<number, any>(); (d?.subjects || []).forEach((s: any) => m.set(Number(s.class_subject_id), s)); return m; }, [d]);
    const busyMap = useMemo(() => { const m = new Map<string, string>(); (d?.busy || []).forEach((b: any) => m.set(`${b.teacher_id}|${b.weekday}-${b.period}`, b.class_name)); return m; }, [d]);
    const used = useMemo(() => { const m = new Map<number, number>(); Object.values(cells).forEach((v) => { if (v) m.set(v, (m.get(v) || 0) + 1); }); return m; }, [cells]);
    const conflict = (csId: number | null, k: string) => (csId ? busyMap.get(`${subj.get(csId)?.teacher_id}|${k}`) : undefined);
    const dirtyKeys = Object.keys(cells).filter((k) => cells[k] !== orig[k]);

    const setCell = (k: string, v: number | null) => setCells((c) => ({ ...c, [k]: v }));
    const place = (k: string, csId: number | 'erase') => {
        if (csId === 'erase') { setCell(k, null); return; }
        const cf = conflict(csId, k);
        if (cf) { toast.warning('Giáo viên đang bận', `${subj.get(csId)?.teacher} đã dạy lớp ${cf} vào tiết này.`); return; }
        setCell(k, csId);
    };
    const click = (k: string) => { if (brush !== null) place(k, brush); else setPick(k); };
    const drop = (to: string) => {
        if (!drag || drag === to) { setDrag(null); setOver(null); return; }
        const a = cells[drag]; const b = cells[to];
        const ca = conflict(a, to); const cb = conflict(b, drag);
        if (ca || cb) toast.warning('Không thể hoán đổi', `${ca ? subj.get(a!)?.teacher : subj.get(b!)?.teacher} đang bận ở tiết đó.`);
        else setCells((c) => ({ ...c, [drag]: b, [to]: a }));
        setDrag(null); setOver(null);
    };

    const save = async () => {
        setBusy(true);
        try {
            const slots = dirtyKeys.map((k) => { const [w, p] = k.split('-').map(Number); return { weekday: w, period: p, class_subject_id: cells[k] ?? null }; });
            await adminTimetable.saveClass(cid!, slots);
            toast.success('Đã lưu thời khóa biểu', `Lớp ${d.class.name} – ${slots.length} ô thay đổi. Giáo viên, GVCN và học sinh thấy ngay.`);
            ctx.bump();
        } catch (e) { toast.error('Không lưu được', errMsg(e)); }
        setBusy(false);
    };
    const clearAll = () => { setCells((c) => Object.fromEntries(Object.keys(c).map((k) => [k, null]))); setClear(false); };

    if (!classes.length) return <div className="ex-card"><Empty icon="list" title="Chưa có lớp" /></div>;
    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card">
                <div className="ex-bar-row">
                    <select className="ex-sel" value={grade} onChange={(e) => { setGrade(Number(e.target.value)); ctx.go('class', { classId: undefined }); }}><option value={0}>Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                    <select className="ex-sel" style={{ minWidth: 200 }} value={cid ?? ''} onChange={(e) => ctx.go('class', { classId: Number(e.target.value) })}>{classes.map((c: any) => <option key={c.id} value={c.id}>Lớp {c.name}</option>)}</select>
                    {d && <span style={{ color: 'var(--ex-mut)' }}>GVCN: <b style={{ color: 'var(--ex-ink)' }}>{d.class.homeroom || '—'}</b> · Phòng: <b style={{ color: 'var(--ex-ink)' }}>{d.class.room || '—'}</b></span>}
                    <div className="ex-grow" />
                    <button className="ex-btn" disabled={!dirtyKeys.length} onClick={() => setCells({ ...orig })}>Hoàn tác</button>
                    <button className="ex-btn dng" onClick={() => setClear(true)}><Icon name="trash" size={15} />Xóa cả tuần</button>
                    <button className="ex-btn pri" disabled={busy || !dirtyKeys.length} onClick={save}><Icon name="save" size={15} />{busy ? 'Đang lưu…' : `Lưu${dirtyKeys.length ? ` (${dirtyKeys.length})` : ''}`}</button>
                </div>
            </div>

            {!d ? <Spinner /> : (
                <div className="tt-two" style={{ gridTemplateColumns: '1fr 320px' }}>
                    <div className="tt-wrap">
                        <table className="tt-grid"><thead><tr><th />{days.map((dd) => <th key={dd}>{DAY[dd]}</th>)}</tr></thead><tbody>
                        {periods.map((p) => (
                            <tr key={p.id}><td className="p">Tiết {p.id}<small>{p.start_time}–{p.end_time}</small></td>
                                {days.map((dd) => {
                                    const k = key(dd, p.id); const v = cells[k]; const s = v ? subj.get(v) : null;
                                    const cls = `tt-cell ${s ? 'f' : ''} ${cells[k] !== orig[k] ? 'dirty' : ''} ${over === k ? 'over' : ''}`;
                                    return (
                                        <td key={k}><button className={cls} style={s ? cellStyle(s.color) : undefined} draggable={!!s}
                                                            onDragStart={() => setDrag(k)} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)} onDrop={() => drop(k)} onClick={() => click(k)}>
                                            {s ? <><b>{s.name}</b><small>{s.teacher}</small></> : <span className="tt-plus">+</span>}
                                        </button></td>
                                    );
                                })}</tr>
                        ))}
                        </tbody></table>
                    </div>
                    <div className="ex-card" style={{ position: 'sticky', top: 70 }}>
                        <div className="ex-card-h"><h3>Môn học & định mức</h3></div>
                        <div className="ex-note" style={{ marginBottom: 12 }}><Icon name="info" size={17} /><span>Chọn một môn rồi bấm vào các ô để xếp nhanh. Kéo thả ô để hoán đổi tiết.</span></div>
                        <div className="tt-brush">
                            {d.subjects.map((s: any) => {
                                const got = used.get(Number(s.class_subject_id)) || 0; const q = got === Number(s.req) ? 'ok' : got < Number(s.req) ? 'low' : 'high';
                                return (
                                    <button key={s.class_subject_id} className={brush === Number(s.class_subject_id) ? 'on' : ''} onClick={() => setBrush(brush === Number(s.class_subject_id) ? null : Number(s.class_subject_id))}>
                                        <b><i className="ex-dot" style={{ background: subjColor(s.color) }} />{s.name}</b><span className={`tt-q ${q}`}>{got}/{s.req}</span>
                                        <small>{s.teacher || 'Chưa có giáo viên'}</small>
                                    </button>
                                );
                            })}
                            <button className={brush === 'erase' ? 'on' : ''} onClick={() => setBrush(brush === 'erase' ? null : 'erase')}><b>Gôm (xóa tiết)</b><small>Bấm vào ô để xóa</small></button>
                        </div>
                    </div>
                </div>
            )}

            <Modal open={!!pick} onClose={() => setPick(null)} title="Chọn môn cho tiết này" subtitle={pick ? `${DAY[Number(pick.split('-')[0])]} · Tiết ${pick.split('-')[1]}` : ''}
                   footer={<button className="a-btn" onClick={() => setPick(null)}>Đóng</button>}>
                {pick && d && (
                    <div className="ex ex-form" style={{ minHeight: 0 }}><div className="tt-pick">
                        {d.subjects.map((s: any) => {
                            const cf = conflict(Number(s.class_subject_id), pick); const got = used.get(Number(s.class_subject_id)) || 0;
                            return <button key={s.class_subject_id} disabled={!!cf} onClick={() => { place(pick, Number(s.class_subject_id)); setPick(null); }}>
                                <span><b>{s.name}</b><small>{cf ? `${s.teacher} đang dạy lớp ${cf}` : s.teacher}</small></span><span className={`tt-q ${got === Number(s.req) ? 'ok' : got < Number(s.req) ? 'low' : 'high'}`}>{got}/{s.req}</span></button>;
                        })}
                        {cells[pick] && <button onClick={() => { place(pick, 'erase'); setPick(null); }}><span><b style={{ color: 'var(--ex-err)' }}>Xóa tiết này</b></span></button>}
                    </div></div>
                )}
            </Modal>
            <ConfirmDialog open={clear} danger title="Xóa toàn bộ thời khóa biểu lớp?" confirmText="Xóa cả tuần" message={<>Tất cả ô của lớp <b>{d?.class?.name}</b> sẽ được làm trống (chưa lưu cho tới khi bạn bấm Lưu).</>} onConfirm={clearAll} onClose={() => setClear(false)} />
        </div>
    );
}