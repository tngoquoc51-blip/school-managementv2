'use client';
import React, { useState } from 'react';
import { api, vnd } from '../_lib/cs';
import { Field, Modal } from '../../periods/_components/ui';

/** Khóa sổ: hiện tóm tắt, buộc xác nhận từng cảnh báo + ghi lý do chấp nhận. */
export function CloseModal({ data, onClose, onDone, onErr }: { data: any; onClose: () => void; onDone: (msg: string) => void; onErr: (m: string) => void }) {
    const p = data.period, s = data.summary, warns = data.checks.filter((c: any) => c.status === 'fail' && c.severity === 'warn');
    const [ack, setAck] = useState<string[]>([]); const [note, setNote] = useState(''); const [ackNote, setAckNote] = useState(''); const [busy, setBusy] = useState(false); const [typed, setTyped] = useState('');
    const allAck = warns.every((w: any) => ack.includes(w.key)); const needNote = warns.length > 0 && ackNote.trim().length < 10;
    const ready = allAck && !needNote && typed.trim() === p.code;
    const submit = async () => {
        setBusy(true);
        try { const r: any = await api(`closing/periods/${p.code}/close`, { method: 'POST', body: { note, ack, ack_note: ackNote } }); onDone(r.message || 'Đã khóa sổ'); }
        catch (e: any) { onErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal title={`Khóa sổ ${p.name}`} onClose={onClose} foot={<><button className="pd-btn ghost" onClick={onClose}>Hủy</button><button className="pd-btn" disabled={!ready || busy} onClick={submit}>{busy ? 'Đang khóa…' : 'Khóa sổ'}</button></>}>
            <div className="cs-sum">
                <div><small>Đã thu</small><b>{vnd(s.collected.amount)}</b><em>{s.collected.count} phiếu</em></div>
                <div><small>Phát sinh phải thu</small><b>{vnd(s.receivable.issued)}</b><em>{s.receivable.issued_count} hóa đơn</em></div>
                <div><small>Công nợ cuối kỳ</small><b>{vnd(s.receivable.closing)}</b></div>
            </div>
            <p className="pd-note">Sau khi khóa, phiếu thu trong kỳ không thể thêm, sửa, xóa. Muốn sửa sai phải mở lại kỳ (Ban giám hiệu) hoặc tạo bút toán điều chỉnh. Hệ thống lưu <b>dấu vân tay SHA-256</b> của toàn bộ số liệu để phát hiện thay đổi về sau.</p>
            {warns.length > 0 && (
                <div className="cs-warns"><b>Còn {warns.length} cảnh báo, hãy tích xác nhận đã biết:</b>
                    {warns.map((w: any) => <label key={w.key}><input type="checkbox" checked={ack.includes(w.key)} onChange={() => setAck((a) => (a.includes(w.key) ? a.filter((x) => x !== w.key) : [...a, w.key]))} /> <span><b>{w.label}</b><small>{w.detail}</small></span></label>)}
                    <Field label="Lý do chấp nhận cảnh báo" hint="Ít nhất 10 ký tự, lưu vào biên bản"><textarea className="pd-in" rows={2} value={ackNote} onChange={(e) => setAckNote(e.target.value)} maxLength={300} /></Field></div>
            )}
            <Field label="Ghi chú khóa sổ (không bắt buộc)"><input className="pd-in" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
            <Field label={`Gõ mã kỳ "${p.code}" để xác nhận`}><input className="pd-in" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={p.code} autoComplete="off" /></Field>
        </Modal>
    );
}

export function ReopenModal({ data, onClose, onDone, onErr }: { data: any; onClose: () => void; onDone: (msg: string) => void; onErr: (m: string) => void }) {
    const p = data.period; const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
    const submit = async () => { setBusy(true); try { const r: any = await api(`closing/periods/${p.code}/reopen`, { method: 'POST', body: { reason } }); onDone(r.message || 'Đã mở lại'); } catch (e: any) { onErr(e.message); } finally { setBusy(false); } };
    return (
        <Modal title={`Mở lại ${p.name}`} onClose={onClose} foot={<><button className="pd-btn ghost" onClick={onClose}>Hủy</button><button className="pd-btn danger" disabled={reason.trim().length < 10 || busy} onClick={submit}>{busy ? 'Đang xử lý…' : 'Mở lại kỳ'}</button></>}>
            <p className="pd-note">Mở lại kỳ đã khóa là thao tác nhạy cảm: được ghi vào nhật ký kèm tên người mở và lý do. Sau khi sửa xong, hãy khóa sổ lại để cập nhật dấu vân tay mới.</p>
            <Field label="Lý do mở lại" hint="Ít nhất 10 ký tự"><textarea className="pd-in" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus /></Field>
        </Modal>
    );
}