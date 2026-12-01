'use client';
// Đặt tại: frontend/src/modules/accountant/studentFinance/ActionDialogs.tsx
// Hộp thoại: thu tiền, nhập lý do (từ chối/hủy phiếu/hủy hóa đơn), điều chỉnh hóa đơn.
import { useMemo, useState } from 'react';
import { Field, Modal } from './ui';
import { fmtMoney, Invoice, METHOD_LABEL } from './types';

type Common = { busy: boolean; onClose: () => void };

/* ------------------------------- Thu tiền ------------------------------- */
export function CollectDialog({ invoices, walletBalance, presetInvoiceId, busy, onClose, onSubmit }:
                                  Common & { invoices: Invoice[]; walletBalance: number; presetInvoiceId?: number; onSubmit: (b: Record<string, any>) => void }) {
    const open = useMemo(() => invoices.filter((i) => i.status === 'issued' && i.balance > 0), [invoices]);
    const [invId, setInvId] = useState<number>(presetInvoiceId && open.some((i) => i.id === presetInvoiceId) ? presetInvoiceId : open[0]?.id ?? 0);
    const inv = open.find((i) => i.id === invId);
    const [amount, setAmount] = useState<string>(String(inv?.balance ?? ''));
    const [method, setMethod] = useState('cash');
    const [fromWallet, setFromWallet] = useState(false);
    const [reference, setReference] = useState('');
    const [note, setNote] = useState('');

    const pick = (id: number) => { setInvId(id); const x = open.find((i) => i.id === id); if (x) setAmount(String(x.balance)); };
    const amt = Number(amount);
    const walletShort = fromWallet && walletBalance < amt;
    const bad = !inv || !(amt >= 1000) || amt > (inv?.balance ?? 0) || walletShort || (!fromWallet && method === 'bank_transfer' && !reference.trim());

    return (
        <Modal title="Thu tiền học sinh" onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Hủy</button>
                   <button className="sf-btn" disabled={busy || bad} onClick={() => onSubmit({ invoice_id: invId, amount: amt, method, from_wallet: fromWallet, reference: reference || null, payer_note: note || null })}>
                       Ghi nhận thu {amt >= 1000 ? fmtMoney(amt) : ''}</button></>}>
            {open.length === 0 ? <div className="sf-empty">Học sinh không còn hóa đơn nào cần thu.</div> : <>
                <Field label="Hóa đơn"><select className="sf-sel" value={invId} onChange={(e) => pick(Number(e.target.value))}>
                    {open.map((i) => <option key={i.id} value={i.id}>{i.code} – còn {fmtMoney(i.balance)}</option>)}</select></Field>
                <Field label="Số tiền thu (đ)">
                    <input type="number" className="sf-in" min={1000} step={1000} max={inv?.balance} value={amount} onChange={(e) => setAmount(e.target.value)} />
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        <button type="button" className="sf-chip" onClick={() => setAmount(String(inv?.balance ?? ''))}>Thu đủ {fmtMoney(inv?.balance)}</button>
                        <button type="button" className="sf-chip" onClick={() => setAmount(String(Math.floor((inv?.balance ?? 0) / 2 / 1000) * 1000))}>Thu một nửa</button>
                    </div>
                </Field>
                {walletBalance > 0 && (
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input type="checkbox" checked={fromWallet} onChange={(e) => setFromWallet(e.target.checked)} />
                        Trừ từ ví học sinh (số dư {fmtMoney(walletBalance)})
                    </label>)}
                {walletShort && <small style={{ color: '#dc2626' }}>Số dư ví không đủ cho số tiền này.</small>}
                {!fromWallet && <>
                    <Field label="Hình thức"><select className="sf-sel" value={method} onChange={(e) => setMethod(e.target.value)}>
                        {['cash', 'bank_transfer', 'card', 'ewallet'].map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select></Field>
                    {method !== 'cash' && <Field label={method === 'bank_transfer' ? 'Mã giao dịch ngân hàng (bắt buộc)' : 'Mã tham chiếu'}>
                        <input className="sf-in" maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>}
                </>}
                <Field label="Ghi chú người nộp"><input className="sf-in" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: Phụ huynh nộp trực tiếp tại phòng Kế toán" /></Field>
            </>}
        </Modal>
    );
}

/* -------------------- Nhập lý do (từ chối / hủy phiếu / hủy hóa đơn) -------------------- */
export function ReasonDialog({ title, hint, confirmLabel, danger, busy, onClose, onSubmit }:
                                 Common & { title: string; hint?: string; confirmLabel: string; danger?: boolean; onSubmit: (reason: string) => void }) {
    const [t, setT] = useState('');
    return (
        <Modal title={title} onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Quay lại</button>
                   <button className={`sf-btn ${danger ? 'danger' : ''}`} disabled={busy || t.trim().length < 3} onClick={() => onSubmit(t.trim())}>{confirmLabel}</button></>}>
            {hint && <div className="sf-badge warn" style={{ borderRadius: 10, padding: '8px 12px', whiteSpace: 'normal' }}>{hint}</div>}
            <Field label="Lý do (bắt buộc)"><textarea className="sf-ta" maxLength={200} autoFocus value={t} onChange={(e) => setT(e.target.value)} /></Field>
        </Modal>
    );
}

/* ------------------------------ Điều chỉnh hóa đơn ------------------------------ */
export function AdjustInvoiceDialog({ invoice, busy, onClose, onSubmit }:
                                        Common & { invoice: Invoice; onSubmit: (b: { discount: number; due_date: string; note: string }) => void }) {
    const [discount, setDiscount] = useState(String(invoice.discount));
    const [due, setDue] = useState(invoice.due_date.slice(0, 10));
    const [note, setNote] = useState('');
    const disc = Number(discount);
    const total = invoice.subtotal - (isNaN(disc) ? 0 : disc);
    const bad = isNaN(disc) || disc < 0 || disc > invoice.subtotal || total < invoice.paid || !due || note.trim().length < 3;
    return (
        <Modal title={`Điều chỉnh hóa đơn ${invoice.code}`} onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Hủy</button>
                   <button className="sf-btn" disabled={busy || bad} onClick={() => onSubmit({ discount: disc, due_date: due, note: note.trim() })}>Lưu điều chỉnh</button></>}>
            <div className="sf-sec">
                <div className="sf-row"><span>Tổng tiền hàng</span><b>{fmtMoney(invoice.subtotal)}</b></div>
                <div className="sf-row"><span>Đã thu</span><b>{fmtMoney(invoice.paid)}</b></div>
                <div className="sf-row"><span>Tổng sau điều chỉnh</span><b style={{ color: total < invoice.paid ? '#dc2626' : '#12327a' }}>{fmtMoney(total)}</b></div>
            </div>
            <Field label="Giảm giá toàn hóa đơn (đ)"><input type="number" className="sf-in" min={0} max={invoice.subtotal} step={1000} value={discount} onChange={(e) => setDiscount(e.target.value)} /></Field>
            <Field label="Hạn nộp mới"><input type="date" className="sf-in" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
            <Field label="Lý do điều chỉnh (bắt buộc)"><textarea className="sf-ta" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <small style={{ color: '#64748b' }}>Điều chỉnh áp dụng ở mức hóa đơn; các dòng khoản thu bên trong giữ nguyên. Mọi thay đổi được ghi vào nhật ký kiểm toán.</small>
        </Modal>
    );
}