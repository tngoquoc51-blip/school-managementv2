'use client';

import { useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { useCp } from '../ctx';
import { Dialog, Field, errText } from './bits';

export default function AwardDialog({ classId, onClose, onSaved }: { classId?: number; onClose: () => void; onSaved: () => void }) {
    const cp = useCp(); const toast = useToast();
    const [cid, setCid] = useState<number>(classId ?? cp.lk.classes[0]?.id ?? 0);
    const [type, setType] = useState<'special' | 'progress'>('special');
    const [title, setTitle] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

    const save = async () => {
        setBusy(true); setErr('');
        try {
            const res = await cpApi.createAward({ period_id: cp.periodId, class_id: cid, award_type: type, title, note });
            toast('ok', res.message || 'Đã trao khen thưởng');
            onSaved();
        } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
    };

    return (
        <Dialog title="Trao khen thưởng" width={560} onClose={onClose} busy={busy}
                footer={<><button className={s.btn} onClick={onClose} disabled={busy}>Huỷ</button><button className={`${s.btn} ${s.primary}`} onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Trao khen thưởng'}</button></>}>
            <div className={c.form}>
                <div className={c.note}>Kỳ: <b>{cp.period?.name}</b>. Danh hiệu Top 3, nhất khối được hệ thống tạo tự động khi công bố; dùng mục này cho khen thưởng đặc biệt.</div>
                <Field label="Lớp" required>
                    <select className={c.input} value={cid} onChange={(e) => setCid(Number(e.target.value))}>{cp.lk.classes.map((x) => <option key={x.id} value={x.id}>{x.name}{x.homeroom ? ` – GVCN ${x.homeroom}` : ''}</option>)}</select>
                </Field>
                <Field label="Loại">
                    <div className={c.chipPick}>
                        <button type="button" className={`${c.chipBtn} ${type === 'special' ? c.on : ''}`} onClick={() => setType('special')}>🎖️ Khen thưởng đặc biệt</button>
                        <button type="button" className={`${c.chipBtn} ${type === 'progress' ? c.on : ''}`} onClick={() => setType('progress')}>🚀 Lớp tiến bộ</button>
                    </div>
                </Field>
                <Field label="Tên danh hiệu" required><input className={c.input} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Lớp có phong trào văn nghệ nổi bật" /></Field>
                <Field label="Lý do / ghi chú"><input className={c.input} value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} /></Field>
                {err && <div className={c.errLine}>{err}</div>}
            </div>
        </Dialog>
    );
}