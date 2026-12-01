'use client';
import { useState } from 'react';
import { KIND } from './constants';
import { errData, errMsg, sch } from './scholarshipService';
import StudentPicker from './StudentPicker';
import type { Meta, StudentHit } from './types';
import { Field, Icon, Modal, useUI } from './ui';

export default function ApplicationForm({ meta, yearId, programId, student, onClose, onSaved }: {
    meta: Meta; yearId: number; programId?: number; student?: StudentHit | null; onClose: () => void; onSaved: (id: number) => void;
}) {
    const { toast } = useUI();
    const open = meta.programs.filter((p) => p.status === 'open');
    const [pid, setPid] = useState<number | ''>(programId ?? '');
    const [st, setSt] = useState<StudentHit | null>(student ?? null);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [fail, setFail] = useState<{ label: string; ok: boolean; detail: string }[] | null>(null);

    const submit = async (force = false) => {
        if (!st || !pid) return;
        setBusy(true);
        try {
            const r = await sch.createApplication({ program_id: pid, student_id: st.id, reason: reason || null, source: 'accountant', force }, yearId);
            toast('success', 'Đã tiếp nhận hồ sơ', `${st.full_name} – ${open.find((p) => p.id === pid)?.name}`);
            onSaved(r.id); onClose();
        } catch (e: any) {
            const d = errData(e);
            if (d?.checks && d?.can_force) setFail(d.checks); else toast('error', 'Không tiếp nhận được hồ sơ', errMsg(e));
        } finally { setBusy(false); }
    };

    return (
        <Modal wide title="Tiếp nhận hồ sơ học bổng / hỗ trợ" onClose={onClose}
               footer={<><button className="sc-btn" onClick={onClose}>Hủy</button>
                   {fail ? <button className="sc-btn danger" disabled={busy} onClick={() => submit(true)}>Vẫn tiếp nhận (trường hợp ngoại lệ)</button>
                       : <button className="sc-btn primary" disabled={!st || !pid || busy} onClick={() => submit(false)}>{busy ? 'Đang lưu…' : 'Tiếp nhận hồ sơ'}</button>}</>}>
            <Field label="Chương trình *">
                <select className="sc-select" value={pid} onChange={(e) => { setPid(e.target.value ? Number(e.target.value) : ''); setFail(null); }}>
                    <option value="">— Chọn chương trình đang mở —</option>
                    {open.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name} ({KIND[p.kind].label})</option>)}
                </select>
            </Field>
            <Field label="Học sinh *"><StudentPicker yearId={yearId} value={st} onChange={(s) => { setSt(s); setFail(null); }} /></Field>
            <Field label="Lý do / hoàn cảnh đề nghị"><textarea className="sc-textarea" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={800} placeholder="VD: Gia đình khó khăn do bố bị tai nạn lao động, em có thành tích học tập tốt…" /></Field>
            {fail && (
                <div>
                    <div className="sc-note bad" style={{ marginBottom: 8 }}>Học sinh chưa đáp ứng đủ tiêu chí. Bạn vẫn có thể tiếp nhận như trường hợp ngoại lệ để Ban giám hiệu xem xét.</div>
                    {fail.map((c) => (
                        <div key={c.label} className={`sc-checkrow ${c.ok ? 'ok' : 'no'}`}><span className="ico"><Icon n={c.ok ? 'check' : 'x'} /></span><div><b style={{ fontWeight: 600 }}>{c.label}</b><small>{c.detail}</small></div></div>
                    ))}
                </div>)}
        </Modal>
    );
}