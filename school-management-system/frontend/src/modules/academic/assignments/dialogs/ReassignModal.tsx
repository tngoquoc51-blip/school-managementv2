// Đặt tại: frontend/src/modules/academic/assignments/dialogs/ReassignModal.tsx
'use client';
import { useEffect, useState } from 'react';
import { Modal } from '@/app/academic/_components/ui';
import { asg, errCode } from '../api';
import { Ctx, Level, LoadBar, Skel } from '../ui';

export default function ReassignModal({ csId, ctx, onClose }: { csId: number; ctx: Ctx; onClose: () => void }) {
    const [d, setD] = useState<any>(null);
    const [sel, setSel] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const [overload, setOverload] = useState('');

    useEffect(() => { asg.candidates(csId).then(setD).catch((e) => setErr(e.message)); }, [csId]);

    const save = async (confirm = false) => {
        if (!sel) return;
        setBusy(true); setErr('');
        try {
            const r = await asg.reassign({ cs_id: csId, teacher_id: sel, confirm_overload: confirm });
            ctx.notify(true, r.message); ctx.changed(); onClose();
        } catch (e: any) {
            if (errCode(e) === 'overload') setOverload(e.message); else { setOverload(''); setErr(e.message); }
        } finally { setBusy(false); }
    };

    const cs = d?.cs;
    return (
        <Modal title={cs ? `Đổi giáo viên · ${cs.subject} · Lớp ${cs.class_name}` : 'Đổi giáo viên'} onClose={onClose}
               foot={<>
                   {cs && <button className="as-btn" onClick={() => { onClose(); ctx.openSwap(csId); }}>⇄ Đổi chéo với lớp khác</button>}
                   <button className="as-btn" onClick={onClose}>Hủy</button>
                   {overload
                       ? <button className="as-btn warn" disabled={busy} onClick={() => save(true)}>Vẫn phân công</button>
                       : <button className="as-btn pri" disabled={!sel || busy} onClick={() => save(false)}>{busy ? 'Đang lưu…' : 'Lưu phân công'}</button>}
               </>}>
            {!d && !err && <Skel rows={4} />}
            {cs && (
                <>
                    <p style={{ marginBottom: 10 }}>Hiện tại: <b>{cs.teacher}</b> ({cs.teacher_code}) · {cs.periods} tiết/tuần. Chỉ hiện giáo viên đúng chuyên môn; hệ thống kiểm tra trùng thời khóa biểu trước khi lưu.</p>
                    <div className="as-cands">
                        {d.candidates.map((c: any) => {
                            const blocked = c.conflicts.length > 0 || c.current;
                            return (
                                <div key={c.id} className={`as-cand ${sel === c.id ? 'on' : ''} ${c.conflicts.length ? 'bad' : ''} ${c.current ? 'cur' : ''}`}
                                     onClick={() => { if (!blocked) { setSel(c.id); setOverload(''); setErr(''); } }} role="radio" aria-checked={sel === c.id}>
                                    <input type="radio" readOnly checked={sel === c.id} disabled={blocked} />
                                    <div>
                                        <b>{c.name} {c.current && <span className="as-pill">Đang phụ trách</span>} {c.class_homeroom ? <span className="as-pill g">GVCN lớp này</span> : c.homeroom && <span className="as-pill a">GVCN {c.homeroom}</span>}</b>
                                        <span className="as-sub">{c.code} · đang dạy {c.classes} lớp</span>
                                        {c.conflicts.length > 0 && <span className="as-sub" style={{ color: '#be123c' }}>Trùng lịch: lớp {c.conflicts[0].class_name} – {c.conflicts[0].label}{c.conflicts.length > 1 ? ` (+${c.conflicts.length - 1})` : ''}</span>}
                                    </div>
                                    <div className="w">
                                        <LoadBar periods={c.periods} limits={d.limits} extra={c.current ? 0 : cs.periods} />
                                        {!c.current && <span className="as-sub" style={{ textAlign: 'right' }}>Sau khi nhận: <Level level={c.after_level} /></span>}
                                    </div>
                                </div>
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