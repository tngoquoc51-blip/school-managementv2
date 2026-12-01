// Đặt tại: frontend/src/modules/academic/assignments/dialogs/SwapModal.tsx
'use client';
import { useEffect, useState } from 'react';
import { Modal } from '@/app/academic/_components/ui';
import { asg } from '../api';
import { Ctx, Skel } from '../ui';

export default function SwapModal({ csId, ctx, onClose }: { csId: number; ctx: Ctx; onClose: () => void }) {
    const [a, setA] = useState<any>(null);
    const [others, setOthers] = useState<any[]>([]);
    const [b, setB] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    useEffect(() => {
        (async () => {
            try {
                const c = await asg.candidates(csId); setA(c.cs);
                const m = await asg.matrix(ctx.year, '');
                const list: any[] = [];
                for (const cl of m.classes) {
                    const cell = m.cells?.[cl.id]?.[c.cs.subject_id];
                    if (cell && cell.id !== csId && cell.teacher_id !== c.cs.teacher_id) list.push({ cs_id: cell.id, class_name: cl.name, teacher: cell.name, code: cell.code });
                }
                setOthers(list);
            } catch (e: any) { setErr(e.message); }
        })();
    }, [csId, ctx.year]);

    const pick = others.find((o) => String(o.cs_id) === b);
    const save = async () => {
        setBusy(true); setErr('');
        try { const r = await asg.swap(csId, Number(b)); ctx.notify(true, r.message); ctx.changed(); onClose(); }
        catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal title="Đổi chéo giáo viên giữa hai lớp" onClose={onClose}
               foot={<><button className="as-btn" onClick={onClose}>Hủy</button><button className="as-btn pri" disabled={!b || busy} onClick={save}>{busy ? 'Đang lưu…' : 'Đổi chéo'}</button></>}>
            {!a && !err && <Skel rows={3} />}
            {a && (
                <>
                    <p style={{ marginBottom: 10 }}>Môn <b>{a.subject}</b>: lớp <b>{a.class_name}</b> hiện do <b>{a.teacher}</b> phụ trách. Chọn lớp muốn đổi giáo viên cho nhau.</p>
                    <select className="as-sel" style={{ width: '100%' }} value={b} onChange={(e) => { setB(e.target.value); setErr(''); }}>
                        <option value="">— Chọn lớp để đổi chéo —</option>
                        {others.map((o) => <option key={o.cs_id} value={o.cs_id}>Lớp {o.class_name} – {o.teacher} ({o.code})</option>)}
                    </select>
                    {pick && <div className="as-ok" style={{ marginTop: 12 }}>Sau khi đổi: lớp <b>{a.class_name}</b> → <b>{pick.teacher}</b>; lớp <b>{pick.class_name}</b> → <b>{a.teacher}</b>.<br /><span className="as-sub">Số tiết của hai giáo viên không đổi.</span></div>}
                </>
            )}
            {err && <div className="as-err">{err}</div>}
        </Modal>
    );
}