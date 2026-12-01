'use client';

import { useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Field, Modal } from '@/modules/accountant/dashboard/ui';
import { errorMessage } from '../api';
import { METHOD } from '../format';

/** Chọn hình thức chi + mã tham chiếu (lô chuyển khoản / số chứng từ) trước khi ghi nhận chi lương. */
export default function PayDialog({ title, sub, cta, onClose, onSubmit }: { title: string; sub: string; cta: string; onClose: () => void; onSubmit: (method: string, ref: string) => Promise<void> }) {
    const [method, setMethod] = useState('bank_transfer'); const [ref, setRef] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { await onSubmit(method, ref.trim()); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title={title} sub={sub} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang ghi nhận…' : cta}</button></>}>
            <Field label="Hình thức chi"><select className={s.input} value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Mã tham chiếu (số lô chuyển khoản / số chứng từ)" hint="Không bắt buộc"><input className={s.input} value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} placeholder="VD: LUONG-11-2026" /></Field>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}