// Đặt tại: frontend/src/modules/academic/assignments/dialogs/BulkModal.tsx
'use client';
import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/app/academic/_components/ui';
import { asg, errCode } from '../api';
import { Ctx, Level, LoadBar, Skel } from '../ui';

export default function BulkModal({ preset, ctx, onClose }: { preset?: { subject_id?: number; teacher_id?: number }; ctx: Ctx; onClose: () => void }) {
    const [subject, setSubject] = useState<string>(preset?.subject_id ? String(preset.subject_id) : '');
    const [teacher, setTeacher] = useState<string>(preset?.teacher_id ? String(preset.teacher_id) : '');
    const [grade, setGrade] = useState<number | ''>('');
    const [picked, setPicked] = useState<Set<number>>(new Set());
    const [mx, setMx] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const [overload, setOverload] = useState('');
    const [res, setRes] = useState<any[] | null>(null);

    useEffect(() => { asg.matrix(ctx.year, '').then(setMx).catch((e) => setErr(e.message)); }, [ctx.year]);

    const subj = ctx.meta.subjects.find((s: any) => String(s.id) === subject);
    const teachers = useMemo(() => ctx.meta.teachers.filter((t: any) => t.status === 'active' && (!subject || t.subject_ids.includes(Number(subject)))), [ctx.meta, subject]);
    const tObj = ctx.meta.teachers.find((t: any) => String(t.id) === teacher);
    const classes = useMemo(() => (mx?.classes ?? []).filter((c: any) => (!grade || c.grade === grade) && mx?.cells?.[c.id]?.[Number(subject)]), [mx, grade, subject]);
    const cellOf = (cid: number) => mx?.cells?.[cid]?.[Number(subject)];
    const addPeriods = [...picked].filter((cid) => cellOf(cid) && cellOf(cid).teacher_id !== Number(teacher)).length * (subj?.periods ?? 0);

    const toggle = (id: number) => setPicked((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const allOn = classes.length > 0 && classes.every((c: any) => picked.has(c.id));

    const save = async (confirm = false) => {
        setBusy(true); setErr('');
        try {
            const r = await asg.bulk({ subject_id: Number(subject), teacher_id: Number(teacher), class_ids: [...picked], confirm_overload: confirm });
            ctx.notify(true, r.message); ctx.changed(); setRes(r.results); setOverload('');
        } catch (e: any) { if (errCode(e) === 'overload') setOverload(e.message); else setErr(e.message); }
        finally { setBusy(false); }
    };

    if (res) {
        return (
            <Modal title="Kết quả phân công hàng loạt" onClose={onClose} foot={<button className="as-btn pri" onClick={onClose}>Đóng</button>}>
                <div className="as-cands">{res.map((r, i) => <div key={i} className={r.ok ? 'as-ok' : 'as-err'} style={{ margin: 0 }}><b>Lớp {r.class_name}</b>: {r.message}</div>)}</div>
            </Modal>
        );
    }
    return (
        <Modal title="Phân công hàng loạt" onClose={onClose}
               foot={<><button className="as-btn" onClick={onClose}>Hủy</button>
                   {overload ? <button className="as-btn warn" disabled={busy} onClick={() => save(true)}>Vẫn phân công</button>
                       : <button className="as-btn pri" disabled={!subject || !teacher || !picked.size || busy} onClick={() => save(false)}>{busy ? 'Đang lưu…' : `Phân công ${picked.size || ''} lớp`}</button>}</>}>
            <div className="as-tool">
                <select className="as-sel" value={subject} onChange={(e) => { setSubject(e.target.value); setTeacher(''); setPicked(new Set()); setOverload(''); }}>
                    <option value="">— Chọn môn học —</option>{ctx.meta.subjects.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <select className="as-sel" value={teacher} disabled={!subject} onChange={(e) => { setTeacher(e.target.value); setOverload(''); }}>
                    <option value="">— Chọn giáo viên —</option>{teachers.map((t: any) => <option key={t.id} value={t.id}>{t.full_name} ({t.periods} tiết)</option>)}</select>
                <select className="as-sel" value={grade} onChange={(e) => setGrade(e.target.value ? Number(e.target.value) : '')}>
                    <option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
            </div>
            {tObj && <div style={{ marginBottom: 10 }}><LoadBar periods={tObj.periods} limits={ctx.meta.limits} extra={addPeriods} />
                <span className="as-sub">Sau khi nhận: {tObj.periods + addPeriods} tiết/tuần <Level level={tObj.periods + addPeriods > ctx.meta.limits.max ? 'over' : 'ok'} /></span></div>}
            {!mx ? <Skel rows={3} /> : !subject ? <p className="as-sub">Hãy chọn môn học để xem danh sách lớp.</p> : (
                <>
                    <label style={{ display: 'flex', gap: 8, marginBottom: 8, fontWeight: 700 }}>
                        <input type="checkbox" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(classes.map((c: any) => c.id)))} /> Chọn tất cả ({classes.length} lớp)</label>
                    <div className="as-cands" style={{ maxHeight: '32vh' }}>
                        {classes.map((c: any) => {
                            const cell = cellOf(c.id); const same = cell.teacher_id === Number(teacher);
                            return (
                                <label key={c.id} className={`as-cand ${picked.has(c.id) ? 'on' : ''}`} style={{ gridTemplateColumns: 'auto 1fr auto' }}>
                                    <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                                    <div><b>Lớp {c.name}</b><span className="as-sub">GVCN: {c.homeroom ?? '—'}</span></div>
                                    <span className={`as-pill ${same ? 'g' : ''}`}>{same ? 'Đã phụ trách' : `Hiện: ${cell.name}`}</span>
                                </label>
                            );
                        })}
                    </div>
                </>
            )}
            {overload && <div className="as-warn">⚠ {overload}</div>}
            {err && <div className="as-err">{err}</div>}
        </Modal>
    );
}