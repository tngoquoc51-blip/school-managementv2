'use client';
import { useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { METHOD, money } from './format';
import { Field, Icon, Modal, Seg, useUI } from './ui';
import { printReceipt } from './receipt';

export interface CollectTarget { enrollment_id: number; full_name: string; student_code?: string; class_name: string | null; premium: number; due: number }

export default function CollectModal({ target, onClose, onDone }: { target: CollectTarget; onClose: () => void; onDone: () => void }) {
    const { campaign, meta } = useBh();
    const { toast } = useUI();
    const [amount, setAmount] = useState(String(target.due));
    const [method, setMethod] = useState('cash');
    const [reference, setReference] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<{ code: string; dueAfter: number; amount: number } | null>(null);

    const amt = Number(amount.replace(/\D/g, '')) || 0;
    const bad = amt < 1000 || amt > target.due || (method === 'bank_transfer' && !reference.trim());

    const submit = async () => {
        setBusy(true);
        try {
            const r = await bApi.collect({ enrollment_id: target.enrollment_id, amount: amt, method, reference: reference.trim() || null, payer_note: note.trim() || null });
            setDone({ code: r.receipt_code, dueAfter: r.due_after, amount: amt });
            toast('success', `Đã thu ${money(amt)}`, `Phiếu ${r.receipt_code} · ${r.student}`);
            onDone();
        } catch (e) { toast('error', 'Chưa lập được phiếu thu', errMsg(e)); } finally { setBusy(false); }
    };

    const print = () => done && printReceipt({
        code: done.code, student: target.full_name, studentCode: target.student_code, className: target.class_name, amount: done.amount, method,
        reference, campaign: campaign?.name || 'Bảo hiểm y tế học sinh', by: meta.me, dueAfter: done.dueAfter,
    }) || toast('warning', 'Trình duyệt đang chặn cửa sổ in', 'Hãy cho phép cửa sổ bật lên cho trang này rồi thử lại.');

    if (done) {
        return (
            <Modal title="Đã lập phiếu thu" onClose={onClose} size="sm" footer={<><button className="bh-btn" onClick={print}><Icon n="print" /> In biên lai</button><button className="bh-btn pri" onClick={onClose}>Xong</button></>}>
                <div className="bh-callout ok"><Icon n="check" /><div><b>{target.full_name}</b> đã nộp <b>{money(done.amount)}</b>.<br />Số phiếu <span className="bh-code">{done.code}</span>. {done.dueAfter > 0 ? <>Còn phải đóng {money(done.dueAfter)}.</> : <>Học sinh đã đóng đủ BHYT.</>}</div></div>
            </Modal>
        );
    }

    return (
        <Modal title={`Thu BHYT · ${target.full_name}`} onClose={onClose}
               footer={<><button className="bh-btn" onClick={onClose}>Hủy bỏ</button><button className="bh-btn pri" disabled={busy || bad} onClick={submit}>{busy ? 'Đang lưu…' : `Lập phiếu thu ${money(amt)}`}</button></>}>
            <p className="bh-msg">Lớp {target.class_name || '—'} · Phải đóng {money(target.premium)} · <b>Còn thiếu {money(target.due)}</b></p>
            <div className="bh-form">
                <Field label="Số tiền thu *" hint={amt > target.due ? 'Vượt quá số còn phải đóng.' : amt < 1000 ? 'Tối thiểu 1.000 ₫.' : undefined}>
                    <input className="bh-input" inputMode="numeric" value={amount ? Number(amount.replace(/\D/g, '')).toLocaleString('vi-VN') : ''} onChange={(e) => setAmount(e.target.value)} autoFocus />
                </Field>
                <Field label="Hình thức thanh toán *"><Seg value={method} label="Hình thức" options={Object.entries(METHOD).map(([v, label]) => ({ v, label }))} onChange={setMethod} /></Field>
                <Field label={method === 'bank_transfer' ? 'Mã giao dịch *' : 'Mã giao dịch (nếu có)'}><input className="bh-input" value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} /></Field>
                <Field label="Ghi chú"><input className="bh-input" value={note} maxLength={255} placeholder="Ví dụ: phụ huynh nộp thay" onChange={(e) => setNote(e.target.value)} /></Field>
            </div>
        </Modal>
    );
}