// Đặt tại: frontend/src/modules/academic/assignments/dialogs/AddSubjectModal.tsx
'use client';
import { useState } from 'react';
import { Modal } from '@/app/academic/_components/ui';
import { asg } from '../api';
import { Ctx } from '../ui';

export default function AddSubjectModal({ classId, className, subject, ctx, onClose }: { classId: number; className: string; subject: { id: number; name: string }; ctx: Ctx; onClose: () => void }) {
    const [tid, setTid] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const list = ctx.meta.teachers.filter((t: any) => t.status === 'active' && t.subject_ids.includes(subject.id)).sort((a: any, b: any) => a.periods - b.periods);
    const save = async () => {
        setBusy(true); setErr('');
        try { const r = await asg.addSubject({ class_id: classId, subject_id: subject.id, teacher_id: Number(tid) }); ctx.notify(true, r.message); ctx.changed(); onClose(); }
        catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal title={`Thêm môn ${subject.name} cho lớp ${className}`} onClose={onClose}
               foot={<><button className="as-btn" onClick={onClose}>Hủy</button><button className="as-btn pri" disabled={!tid || busy} onClick={save}>{busy ? 'Đang lưu…' : 'Thêm môn'}</button></>}>
            <p style={{ marginBottom: 10 }}>Chọn giáo viên phụ trách (xếp theo số tiết từ ít đến nhiều):</p>
            <select className="as-sel" style={{ width: '100%' }} value={tid} onChange={(e) => setTid(e.target.value)}>
                <option value="">— Chọn giáo viên —</option>
                {list.map((t: any) => <option key={t.id} value={t.id}>{t.full_name} · {t.periods} tiết/tuần</option>)}
            </select>
            {err && <div className="as-err">{err}</div>}
        </Modal>
    );
}