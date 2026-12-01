'use client';
// Đặt tại: frontend/src/modules/accountant/invoices/Dialogs.tsx
import { useState } from 'react';
import { Field, Modal } from '../studentFinance/ui';
import { fmtDate, fmtMoney } from '../studentFinance/types';
import { InvDetail, SEND_CHANNELS } from './types';

/** Trả lời khiếu nại hóa đơn */
export function ReplyDialog({ busy, onClose, onSubmit, context }: { busy: boolean; onClose: () => void; onSubmit: (t: string) => void; context?: string }) {
    const [t, setT] = useState('');
    return (
        <Modal title="Trả lời khiếu nại" onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Hủy</button><button className="sf-btn" disabled={busy || t.trim().length < 3} onClick={() => onSubmit(t.trim())}>Gửi trả lời</button></>}>
            {context && <div className="sf-sec"><small style={{ color: '#64748b' }}>Nội dung khiếu nại</small><div>{context}</div></div>}
            <Field label="Nội dung trả lời"><textarea className="sf-ta" maxLength={1000} autoFocus value={t} onChange={(e) => setT(e.target.value)} /></Field>
        </Modal>
    );
}

/** Soạn thông báo hóa đơn điện tử gửi phụ huynh + ghi nhận đã gửi */
export function SendDialog({ d, origin, busy, onClose, onSubmit }: { d: InvDetail; origin: string; busy: boolean; onClose: () => void; onSubmit: (channel: string, note: string) => void }) {
    const i = d.invoice;
    const link = `${origin}${d.verify.path}`;
    const text = `Kính gửi Quý phụ huynh em ${d.student.full_name} (${d.student.code}, lớp ${d.class?.name ?? ''}).\n` +
        `Nhà trường gửi hóa đơn ${i.code}: ${i.title}.\nTổng phải thu: ${fmtMoney(i.total)} – còn lại: ${fmtMoney(i.balance)}. Hạn nộp: ${fmtDate(i.due_date)}.\n` +
        `Tra cứu hóa đơn: ${link}\nMã xác thực: ${d.verify.sig}\nTrân trọng.`;
    const [channel, setChannel] = useState('zalo');
    const [note, setNote] = useState('');
    const [copied, setCopied] = useState(false);
    const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* bỏ qua */ } };
    return (
        <Modal title={`Gửi hóa đơn điện tử ${i.code}`} onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Đóng</button><button className="sf-btn" disabled={busy} onClick={() => onSubmit(channel, note)}>Ghi nhận đã gửi</button></>}>
            <Field label="Nội dung gửi phụ huynh"><textarea className="sf-ta" style={{ minHeight: 170 }} readOnly value={text} /></Field>
            <button className="sf-btn ghost" onClick={copy}>{copied ? '✓ Đã sao chép' : '📋 Sao chép nội dung'}</button>
            <div className="sf-2c">
                <Field label="Đã gửi qua kênh"><select className="sf-sel" value={channel} onChange={(e) => setChannel(e.target.value)}>{Object.entries(SEND_CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label="Ghi chú (tùy chọn)"><input className="sf-in" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            </div>
            <small style={{ color: '#64748b' }}>Sao chép nội dung và gửi qua kênh bạn dùng, sau đó bấm “Ghi nhận đã gửi” để lưu vào lịch sử hóa đơn.</small>
        </Modal>
    );
}