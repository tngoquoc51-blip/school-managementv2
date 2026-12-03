'use client';

import { useState } from 'react';
import { sd } from './api';
import { ATT, LEAVE_STATUS, LEAVE_TYPE, dm, pct, rateColor, todayStr } from './format';
import { AttStrip, Ring } from './charts';
import type { SectionProps } from './types';
import { Badge, Field, Icon, Modal, Select, useUi } from './ui';

export function AttendanceCard({ d, onLeave }: SectionProps) {
    const t = d.attendance;
    return (
        <div className="sd-card">
            <h2><span>Chuyên cần</span><button className="sd-btn sd-btn-sm sd-btn-primary" onClick={onLeave}><Icon name="calendar" size={14} />Xin nghỉ học</button></h2>
            {t.total === 0 ? <p className="sd-muted" style={{ margin: 0 }}>Chưa có dữ liệu điểm danh của em.</p> : (
                <>
                    <div style={{ display: 'flex', gap: '1.2em', alignItems: 'center', flexWrap: 'wrap' }}>
                        <Ring value={t.rate} color={rateColor(t.rate)} label="Tỷ lệ chuyên cần" />
                        <div style={{ flex: 1, minWidth: '11em' }}>
                            <div className="sd-chip-row">
                                <span className="sd-chip">Có mặt <b>{t.counts.present}</b></span><span className="sd-chip">Đi muộn <b>{t.counts.late}</b></span>
                                <span className="sd-chip">Vắng có phép <b>{t.counts.excused}</b></span><span className="sd-chip">Vắng không phép <b>{t.counts.unexcused}</b></span>
                            </div>
                            <p className="sd-muted" style={{ margin: '.6em 0 0' }}>Lớp trung bình {pct(t.class_rate)} · chuỗi đi học liên tiếp <b style={{ color: 'var(--sd-ok)' }}>{t.streak} buổi</b></p>
                        </div>
                    </div>
                    <h3 className="sd-sec-title" style={{ marginTop: '1em' }}>30 buổi học gần nhất</h3>
                    <AttStrip strip={t.strip} />
                    <div className="sd-legend" style={{ marginTop: '.6em' }}>{Object.entries(ATT).map(([k, v]) => <span key={k}><i style={{ background: { present: '#86efac', late: '#fcd34d', excused: '#93c5fd', unexcused: '#fca5a5' }[k] }} />{v.label}</span>)}</div>
                </>
            )}
            <h3 className="sd-sec-title" style={{ marginTop: '1em' }}>Đơn xin nghỉ của em</h3>
            {t.leaves.length === 0 ? <p className="sd-muted" style={{ margin: 0 }}>Em chưa gửi đơn xin nghỉ nào.</p> : (
                <div className="sd-stack">{t.leaves.map((l: any) => (
                    <div key={l.id} className="sd-row"><div><b>{LEAVE_TYPE[l.leave_type]} · {dm(l.from_date)}{l.to_date !== l.from_date ? `–${dm(l.to_date)}` : ''}</b><small>{l.reason}{l.reviewer_note ? ` · Phản hồi: ${l.reviewer_note}` : ''}</small></div><Badge tone={LEAVE_STATUS[l.status]?.tone} dot>{LEAVE_STATUS[l.status]?.label}</Badge></div>
                ))}</div>
            )}
        </div>
    );
}

/** Gửi đơn xin nghỉ bằng API có sẵn của hệ thống: giáo viên chủ nhiệm sẽ thấy ở Dashboard lớp để duyệt. */
export function LeaveModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [f, setF] = useState<any>({ leave_type: 'sick', from_date: todayStr(), to_date: todayStr(), reason: '' });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        if (f.reason.trim().length < 10) return toast('warn', 'Lý do quá ngắn', 'Em hãy ghi rõ lý do (ít nhất 10 ký tự).');
        setBusy(true);
        try { const r: any = await sd.sendLeave(f); toast('ok', 'Đã gửi đơn xin nghỉ', r.message); onSaved(); } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal title="Xin nghỉ học" sub="Đơn được gửi tới giáo viên chủ nhiệm để duyệt." onClose={onClose}
               footer={<><button className="sd-btn sd-btn-ghost" onClick={onClose}>Hủy</button><button className="sd-btn sd-btn-primary" disabled={busy} onClick={save}><Icon name="send" size={16} />Gửi đơn</button></>}>
            <div className="sd-form">
                <Field label="Loại nghỉ"><Select value={f.leave_type} onChange={(v) => set('leave_type', v)} options={Object.entries(LEAVE_TYPE).map(([v, l]) => ({ value: v, label: l }))} /></Field>
                <span />
                <Field label="Từ ngày" hint="Chỉ xin được trong 7 ngày trở lại và các ngày sắp tới."><input type="date" className="sd-input" value={f.from_date} onChange={(e) => { set('from_date', e.target.value); if (e.target.value > f.to_date) set('to_date', e.target.value); }} /></Field>
                <Field label="Đến ngày" hint="Tối đa 30 ngày mỗi đơn."><input type="date" className="sd-input" min={f.from_date} value={f.to_date} onChange={(e) => set('to_date', e.target.value)} /></Field>
                <Field label="Lý do" req wide><textarea className="sd-input" rows={3} maxLength={500} value={f.reason} onChange={(e) => set('reason', e.target.value)} placeholder="VD: Em bị sốt, bác sĩ cho nghỉ 2 ngày." /></Field>
            </div>
        </Modal>
    );
}