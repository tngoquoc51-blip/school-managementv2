'use client';
import { useState } from 'react';
import { fmtMoney, METHOD } from './constants';
import { errMsg, sch } from './scholarshipService';
import type { Method, Settings } from './types';
import { Field, Icon, Modal, useUI } from './ui';

/** Chi trả một hoặc nhiều khoản: cộng vào ví học sinh (tự động), chuyển khoản hoặc tiền mặt. */
export default function PayModal({ ids, total, student, settings, onClose, onDone }: {
    ids: number[]; total: number; student?: string; settings: Settings; onClose: () => void; onDone: () => void;
}) {
    const { toast } = useUI();
    const [method, setMethod] = useState<Method>(settings.default_method);
    const [ref, setRef] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const bulk = ids.length > 1;
    const need = method === 'bank' && ref.trim().length < 3;

    const submit = async () => {
        setBusy(true);
        try {
            const r = bulk ? await sch.bulkPay({ ids, method, ref }) : await sch.pay(ids[0], { method, ref, note });
            toast(bulk && r.failed?.length ? 'warn' : 'success', r.message, bulk && r.failed?.length ? r.failed[0].message : undefined);
            onDone(); onClose();
        } catch (e) { toast('error', 'Không chi trả được', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Modal title={bulk ? `Chi hàng loạt ${ids.length} khoản` : 'Xác nhận chi trả'} onClose={onClose}
               footer={<><button className="sc-btn" onClick={onClose}>Hủy</button><button className="sc-btn primary" disabled={busy || need} onClick={submit}><Icon n="send" />{busy ? 'Đang chi…' : 'Xác nhận chi'}</button></>}>
            <div className="sc-hint-box">{student ? <>Học sinh <b>{student}</b> · </> : null}Tổng số tiền: <b className="sc-money">{fmtMoney(total)}</b></div>
            <Field label="Hình thức chi">
                <div className="sc-chips">{(Object.keys(METHOD) as Method[]).map((m) => <button key={m} type="button" className={`sc-chip ${method === m ? 'on' : ''}`} onClick={() => setMethod(m)}>{METHOD[m]}</button>)}</div>
            </Field>
            {method === 'wallet' && <div className="sc-note info">Tiền được cộng ngay vào ví học sinh và ghi vào lịch sử giao dịch ví; phụ huynh dùng số dư này để nộp học phí.</div>}
            {method === 'bank' && <Field label={bulk ? 'Mã lô chuyển khoản (UNC) *' : 'Mã giao dịch chuyển khoản *'} hint="Dùng để đối chiếu sao kê ngân hàng."><input className="sc-input" value={ref} onChange={(e) => setRef(e.target.value)} maxLength={120} /></Field>}
            {method === 'cash' && <div className="sc-note">Chi tiền mặt: học sinh hoặc phụ huynh ký nhận vào bảng kê. Hệ thống ghi lại người chi và thời điểm chi.</div>}
            {!bulk && <Field label="Ghi chú"><input className="sc-input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} /></Field>}
        </Modal>
    );
}