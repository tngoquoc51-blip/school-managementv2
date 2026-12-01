'use client';

import { FormEvent, useState } from 'react';
import s from '../notices.module.css';
import { errText, nApi } from '../api';
import { CATS, PRIOS, VARS } from '../format';
import { useNotify } from '../../students/notify';
import { Field, Icon, Modal } from '../../students/ui';
import type { Cat, Prio, Template } from '../types';

interface TemplateProps {
    template: Template | null;
    seed?: { title: string; body: string; category: Cat; priority: Prio; require_ack: boolean };
    onClose: () => void;
    onSaved: () => void;
}

/** Tạo / sửa mẫu thông báo riêng của giáo viên */
export function TemplateDialog({ template, seed, onClose, onSaved }: TemplateProps) {
    const nt = useNotify();
    const init = template ?? seed ?? { title: '', body: '', category: 'general' as Cat, priority: 'normal' as Prio, require_ack: false };
    const [name, setName] = useState(template?.name ?? '');
    const [title, setTitle] = useState(init.title);
    const [body, setBody] = useState(init.body);
    const [category, setCategory] = useState<Cat>(init.category);
    const [priority, setPriority] = useState<Prio>(init.priority);
    const [ack, setAck] = useState(init.require_ack);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return setErr('Vui lòng đặt tên cho mẫu.');
        if (!title.trim() || !body.trim()) return setErr('Vui lòng nhập đủ tiêu đề và nội dung mẫu.');
        setBusy(true);
        setErr('');
        const d = { name: name.trim(), title: title.trim(), body: body.trim(), category, priority, require_ack: ack };
        try {
            const r = template ? await nApi.updateTemplate(template.id, d) : await nApi.saveTemplate(d);
            nt.success(r.message);
            onSaved();
            onClose();
        } catch (ex) {
            setErr(errText(ex));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            title={template ? 'Sửa mẫu thông báo' : 'Tạo mẫu thông báo'}
            subtitle="Mẫu giúp bạn soạn nhanh những thông báo lặp lại. Có thể dùng biến như {ten_lop}, {ngay}, {gvcn}."
            onClose={onClose}
            width={620}
            footer={<>
                <button type="button" className={s.btnGhost} onClick={onClose}>Hủy</button>
                <button type="submit" form="nt-tpl" className={s.btnPrimary} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu mẫu'}</button>
            </>}
        >
            <form id="nt-tpl" onSubmit={submit} className={s.form}>
                <Field label="Tên mẫu *"><input className={s.input} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Nhắc đóng quỹ lớp" autoFocus /></Field>
                <Field label="Tiêu đề thông báo *"><input className={s.input} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
                <Field label="Nội dung *" hint={`Biến dùng được: ${VARS.map((v) => v.key).join('  ')}`}>
                    <textarea className={s.input} rows={7} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
                </Field>
                <div className={s.grid2}>
                    <Field label="Loại thông báo">
                        <select className={s.input} value={category} onChange={(e) => setCategory(e.target.value as Cat)}>
                            {(Object.keys(CATS) as Cat[]).map((k) => <option key={k} value={k}>{CATS[k].label}</option>)}
                        </select>
                    </Field>
                    <Field label="Mức độ">
                        <select className={s.input} value={priority} onChange={(e) => setPriority(e.target.value as Prio)}>
                            {(Object.keys(PRIOS) as Prio[]).map((k) => <option key={k} value={k}>{PRIOS[k].label}</option>)}
                        </select>
                    </Field>
                </div>
                <label className={s.check}><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />Yêu cầu học sinh / phụ huynh xác nhận đã nhận</label>
                {err && <p className={s.formErr} role="alert">{err}</p>}
            </form>
        </Modal>
    );
}

interface AckProps {
    studentName: string;
    busy: boolean;
    onClose: () => void;
    onSubmit: (note: string) => void;
}

/** Ghi nhận thay: phụ huynh đã xác nhận qua điện thoại / gặp trực tiếp */
export function AckDialog({ studentName, busy, onClose, onSubmit }: AckProps) {
    const [note, setNote] = useState('');
    return (
        <Modal
            title="Ghi nhận đã xác nhận"
            subtitle={`Học sinh: ${studentName}`}
            onClose={onClose}
            width={480}
            footer={<>
                <button type="button" className={s.btnGhost} onClick={onClose}>Hủy</button>
                <button type="submit" form="nt-ack" className={s.btnPrimary} disabled={busy}><Icon name="check" size={15} />{busy ? 'Đang lưu…' : 'Ghi nhận'}</button>
            </>}
        >
            <form id="nt-ack" onSubmit={(e) => { e.preventDefault(); onSubmit(note.trim()); }} className={s.form}>
                <Field label="Ghi chú (không bắt buộc)" hint="Ví dụ: Phụ huynh xác nhận qua điện thoại lúc 19h.">
                    <textarea className={s.input} rows={3} maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
                </Field>
            </form>
        </Modal>
    );
}