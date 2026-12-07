'use client';

import { useState } from 'react';
import { scheduleApi } from './api';
import { useToast } from './Toast';

export default function NoticeModal({
                                        classId, className, weekLabel, studentCount, onClose,
                                    }: {
    classId: number; className: string; weekLabel: string; studentCount: number; onClose: () => void;
}) {
    const toast = useToast();
    const [title, setTitle] = useState(`Thông báo thời khóa biểu lớp ${className} (${weekLabel})`);
    const [body, setBody] = useState('');
    const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
    const [ack, setAck] = useState(false);
    const [deadline, setDeadline] = useState('');
    const [sending, setSending] = useState(false);

    async function send() {
        setSending(true);
        try {
            const r = await scheduleApi.notify({
                class_id: classId, title, body, priority, require_ack: ack, deadline: deadline || null,
            });
            toast.success('Đã gửi thông báo', `${r.recipients} học sinh lớp ${className} sẽ nhận được thông báo.`);
            onClose();
        } catch (e: any) {
            toast.error('Không gửi được thông báo', e.message);
        } finally {
            setSending(false);
        }
    }

    return (
        <div className="hrs-modal-bg" onClick={onClose}>
            <div className="hrs-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <h3>Gửi thông báo cho lớp {className}</h3>
                <p className="hrs-muted">Gửi tới {studentCount} học sinh (và phụ huynh) của lớp.</p>
                <div className="hrs-form">
                    <label>Tiêu đề<input className="hrs-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} /></label>
                    <label>Nội dung<textarea className="hrs-input" rows={5} value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} placeholder="VD: Tuần này tiết 3 thứ Tư môn Toán chuyển sang thứ Năm tiết 2…" /></label>
                    <div className="hrs-form__2">
                        <label>Mức ưu tiên
                            <select className="hrs-input" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
                                <option value="normal">Bình thường</option><option value="high">Quan trọng</option><option value="urgent">Khẩn</option>
                            </select>
                        </label>
                        <label>Hạn phản hồi<input type="date" className="hrs-input" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></label>
                    </div>
                    <label className="hrs-check"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> Yêu cầu học sinh/phụ huynh xác nhận đã đọc</label>
                </div>
                <div className="hrs-modal__foot">
                    <button className="hrs-btn" onClick={onClose} disabled={sending}>Hủy</button>
                    <button className="hrs-btn hrs-btn--primary" onClick={send} disabled={sending || !title.trim() || !body.trim()}>{sending ? 'Đang gửi…' : 'Gửi thông báo'}</button>
                </div>
            </div>
        </div>
    );
}