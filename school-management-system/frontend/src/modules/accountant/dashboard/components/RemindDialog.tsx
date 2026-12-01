'use client';

import { useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { CHANNEL } from '../format';
import { Field, Modal, useToast } from '../ui';

/** Gửi nhắc nợ (ghi nhận vào lịch sử nhắc của từng học sinh). */
export default function RemindDialog({ ids, onClose, onDone }: { ids: number[]; onClose: () => void; onDone: () => void }) {
    const acc = useAcc(); const toast = useToast();
    const [channel, setChannel] = useState('app'); const [msg, setMsg] = useState(acc.lk.settings.remind_template);
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => {
        if (msg.trim().length < 10) { setErr('Nội dung tối thiểu 10 ký tự'); return; }
        setBusy(true); setErr('');
        try { const r = await accApi.remind(acc.yearId, { student_ids: ids, channel, message: msg.trim() }); toast('ok', r.message + (r.data.skipped ? ` (bỏ qua ${r.data.skipped} HS đã hết nợ)` : '')); onDone(); }
        catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    return (
        <Modal title={`Nhắc nợ ${ids.length} học sinh`} sub="Mỗi học sinh nhận nội dung đã điền sẵn tên, lớp, số tiền, hạn nộp" onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang gửi…' : 'Gửi nhắc nợ'}</button></>}>
            <Field label="Kênh nhắc"><select className={s.input} value={channel} onChange={(e) => setChannel(e.target.value)}>{Object.entries(CHANNEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Nội dung" hint="Biến có sẵn: {ten} {lop} {hoadon} {sotien} {han}"><textarea className={s.input} rows={5} value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={500} /></Field>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}