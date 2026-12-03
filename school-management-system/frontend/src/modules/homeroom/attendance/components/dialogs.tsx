'use client';

import { useState } from 'react';
import a from '../attendance.module.css';
import { Field, Modal } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { CASE_STATUS, CHANNELS, CONTACT_WITH, OUTCOMES, REASONS } from '../format';
import type { CaseRow, StudentStat } from '../types';

/* ===== Hồ sơ theo dõi: tạo mới / sửa ===== */
export function CaseDialog({ students, initial, studentId, suggest, onClose, onSaved }: {
    students: { id: number; name: string; code: string }[];
    initial?: CaseRow | null; studentId?: number; suggest?: { title: string; reason_type: string };
    onClose: () => void; onSaved: () => void;
}) {
    const n = useNotify();
    const [f, setF] = useState({
        student_id: initial?.student_id ?? studentId ?? (students[0]?.id ?? 0),
        reason_type: initial?.reason_type ?? suggest?.reason_type ?? 'absent',
        title: initial?.title ?? suggest?.title ?? '',
        detail: initial?.detail ?? '',
        action_plan: initial?.action_plan ?? '',
        priority: initial?.priority ?? 'normal',
        due_date: initial?.due_date ?? '',
        status: initial?.status ?? 'open',
        resolved_note: initial?.resolved_note ?? '',
    });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setF((p) => ({ ...p, [k]: v }));

    const save = async () => {
        if (!f.title.trim()) return n.warn('Hãy nhập tiêu đề hồ sơ.');
        setBusy(true);
        try {
            const base = { reason_type: f.reason_type, title: f.title.trim(), detail: f.detail, action_plan: f.action_plan, priority: f.priority, due_date: f.due_date || null };
            if (initial) {
                await attApi.caseUpdate(initial.id, { ...base, status: f.status, resolved_note: f.resolved_note });
                n.success('Đã cập nhật hồ sơ theo dõi.');
            } else {
                await attApi.caseCreate({ ...base, student_id: Number(f.student_id) });
                n.success('Đã mở hồ sơ theo dõi.');
            }
            onSaved();
            onClose();
        } catch (e) {
            n.error(errText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal title={initial ? 'Cập nhật hồ sơ theo dõi' : 'Mở hồ sơ theo dõi chuyên cần'} subtitle="Ghi lại nguyên nhân, kế hoạch hỗ trợ và thời hạn xử lý" onClose={onClose} width={600}
               footer={<>
                   <button type="button" className={a.btnGhost} onClick={onClose}>Hủy</button>
                   <button type="button" className={a.btnPrimary} onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>
               </>}>
            <div className={a.formBox}>
                {!initial && (
                    <Field label="Học sinh">
                        <select className={a.select} value={f.student_id} onChange={(e) => set('student_id', Number(e.target.value))}>
                            {students.map((s) => <option key={s.id} value={s.id}>{s.name} — {s.code}</option>)}
                        </select>
                    </Field>
                )}
                <div className={a.row2}>
                    <Field label="Loại vấn đề">
                        <select className={a.select} value={f.reason_type} onChange={(e) => set('reason_type', e.target.value)}>
                            {Object.entries(REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </Field>
                    <Field label="Mức ưu tiên">
                        <select className={a.select} value={f.priority} onChange={(e) => set('priority', e.target.value)}>
                            <option value="normal">Thường</option><option value="high">Cao</option><option value="urgent">Khẩn</option>
                        </select>
                    </Field>
                </div>
                <Field label="Tiêu đề"><input className={a.input} value={f.title} maxLength={150} onChange={(e) => set('title', e.target.value)} placeholder="VD: Vắng 3 buổi liên tiếp, chưa liên hệ được gia đình" /></Field>
                <Field label="Mô tả tình hình"><textarea className={a.textarea} value={f.detail} onChange={(e) => set('detail', e.target.value)} /></Field>
                <Field label="Kế hoạch hỗ trợ / việc cần làm"><input className={a.input} value={f.action_plan} maxLength={500} onChange={(e) => set('action_plan', e.target.value)} placeholder="VD: Gọi phụ huynh, thăm gia đình, báo Ban giám hiệu" /></Field>
                <div className={a.row2}>
                    <Field label="Hạn xử lý"><input type="date" className={a.input} value={f.due_date || ''} onChange={(e) => set('due_date', e.target.value)} /></Field>
                    {initial && (
                        <Field label="Trạng thái">
                            <select className={a.select} value={f.status} onChange={(e) => set('status', e.target.value)}>
                                {Object.entries(CASE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                            </select>
                        </Field>
                    )}
                </div>
                {initial && f.status === 'resolved' && (
                    <Field label="Kết quả xử lý"><input className={a.input} value={f.resolved_note || ''} maxLength={255} onChange={(e) => set('resolved_note', e.target.value)} /></Field>
                )}
            </div>
        </Modal>
    );
}

/* ===== Ghi nhận liên hệ phụ huynh ===== */
export function ContactDialog({ student, contacts, onClose, onSaved }: {
    student: { id: number; name: string };
    contacts?: { key: string; label: string; name: string | null; phone: string | null }[];
    onClose: () => void; onSaved: () => void;
}) {
    const n = useNotify();
    const [f, setF] = useState({ contact_with: contacts?.[0]?.key || 'father', channel: 'call', outcome: 'reached', content: '', follow_up_date: '' });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
    const phone = contacts?.find((c) => c.key === f.contact_with)?.phone;

    const save = async () => {
        setBusy(true);
        try {
            await attApi.notify({ student_id: student.id, ...f, follow_up_date: f.follow_up_date || null });
            n.success('Đã ghi nhận lần liên hệ phụ huynh.');
            onSaved();
            onClose();
        } catch (e) {
            n.error(errText(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal title="Liên hệ phụ huynh" subtitle={`Học sinh ${student.name}`} onClose={onClose} width={560}
               footer={<>
                   <button type="button" className={a.btnGhost} onClick={onClose}>Hủy</button>
                   <button type="button" className={a.btnPrimary} onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Ghi nhận'}</button>
               </>}>
            <div className={a.formBox}>
                <div className={a.row2}>
                    <Field label="Liên hệ với">
                        <select className={a.select} value={f.contact_with} onChange={(e) => set('contact_with', e.target.value)}>
                            {Object.entries(CONTACT_WITH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </Field>
                    <Field label="Hình thức">
                        <select className={a.select} value={f.channel} onChange={(e) => set('channel', e.target.value)}>
                            {Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </Field>
                </div>
                {phone && <div className={`${a.banner} ${a.bn_info}`}>Số điện thoại: <b style={{ display: 'inline' }}>{phone}</b></div>}
                <Field label="Kết quả">
                    <select className={a.select} value={f.outcome} onChange={(e) => set('outcome', e.target.value)}>
                        {Object.entries(OUTCOMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                </Field>
                <Field label="Nội dung trao đổi"><textarea className={a.textarea} value={f.content} onChange={(e) => set('content', e.target.value)} placeholder="Lý do nghỉ, cam kết của phụ huynh…" /></Field>
                <Field label="Hẹn liên hệ lại"><input type="date" className={a.input} value={f.follow_up_date} onChange={(e) => set('follow_up_date', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

/* ===== Chốt sổ / mở khóa ===== */
export function LockDialog({ mode, date, onClose, onDone }: { mode: 'lock' | 'reopen'; date: string; onClose: () => void; onDone: () => void }) {
    const n = useNotify();
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const go = async () => {
        if (mode === 'reopen' && text.trim().length < 5) return n.warn('Hãy nhập lý do mở khóa (ít nhất 5 ký tự).');
        setBusy(true);
        try {
            const r = mode === 'lock' ? await attApi.lock(date, text.trim() || undefined) : await attApi.reopen(date, text.trim());
            n.success(r.message);
            onDone();
            onClose();
        } catch (e) {
            n.error(errText(e));
        } finally {
            setBusy(false);
        }
    };
    return (
        <Modal title={mode === 'lock' ? 'Chốt sổ điểm danh' : 'Mở khóa điểm danh'} onClose={onClose} width={480}
               subtitle={mode === 'lock' ? 'Sau khi chốt, dữ liệu ngày này không sửa được nữa trừ khi mở khóa' : 'Việc mở khóa được ghi vào nhật ký'}
               footer={<>
                   <button type="button" className={a.btnGhost} onClick={onClose}>Hủy</button>
                   <button type="button" className={`${a.btnPrimary} ${mode === 'lock' ? a.btnOk : ''}`} onClick={go} disabled={busy}>{busy ? 'Đang xử lý…' : mode === 'lock' ? 'Chốt sổ' : 'Mở khóa'}</button>
               </>}>
            <Field label={mode === 'lock' ? 'Ghi chú (không bắt buộc)' : 'Lý do mở khóa'}>
                <textarea className={a.textarea} value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'lock' ? 'VD: Đã đối chiếu với giáo viên bộ môn' : 'VD: Phụ huynh nộp đơn xin nghỉ bổ sung'} />
            </Field>
        </Modal>
    );
}

export type { StudentStat };