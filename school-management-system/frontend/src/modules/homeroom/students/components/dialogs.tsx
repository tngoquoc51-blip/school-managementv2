'use client';

import { FormEvent, useState } from 'react';
import s from '../students.module.css';
import { CHANNELS, CONTACT_WITH, LEVEL_META, NOTE_CATS, OUTCOMES } from '../format';
import { errText, hrApi } from '../api';
import { useNotify } from '../notify';
import type { Contact, Flag, Level, NoteRow } from '../types';
import { Field, Icon, Modal } from '../ui';

interface BaseProps {
    studentId: number;
    studentName: string;
    onClose: () => void;
    onSaved: () => void;
}

/* ================= Gắn cờ theo dõi ================= */
export function FlagDialog({ studentId, studentName, flag, hints, onClose, onSaved }: BaseProps & { flag: Flag | null; hints: string[] }) {
    const nt = useNotify();
    const [level, setLevel] = useState<Level>(flag?.level ?? 'watch');
    const [reason, setReason] = useState(flag?.reason ?? hints.join('; ').slice(0, 250));
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (reason.trim().length < 3) { setErr('Vui lòng nhập lý do theo dõi (ít nhất 3 ký tự).'); return; }
        setBusy(true); setErr('');
        try {
            const r = await hrApi.setFlag(studentId, { level, reason: reason.trim() });
            nt.success(r.message || 'Đã gắn cờ theo dõi.');
            onSaved(); onClose();
        } catch (ex) { setErr(errText(ex)); } finally { setBusy(false); }
    };

    return (
        <Modal title={flag ? 'Cập nhật theo dõi' : 'Gắn cờ theo dõi'} subtitle={studentName} onClose={onClose} width={540}
               footer={<>
                   <button type="button" className={s.btnGhost} onClick={onClose}>Hủy</button>
                   <button type="submit" form="hr-flag" className={s.btnPrimary} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
               </>}>
            <form id="hr-flag" onSubmit={submit} className={s.form}>
                <div className={s.levels} role="radiogroup" aria-label="Mức độ">
                    {(Object.keys(LEVEL_META) as Level[]).map((k) => (
                        <button type="button" key={k} role="radio" aria-checked={level === k} className={`${s.level} ${s['l_' + k]} ${level === k ? s.levelOn : ''}`} onClick={() => setLevel(k)}>
                            <Icon name="flag" size={18} />
                            <b>{LEVEL_META[k].label}</b>
                            <small>{LEVEL_META[k].hint}</small>
                        </button>
                    ))}
                </div>
                <Field label="Lý do theo dõi *" hint={hints.length ? 'Đã gợi ý sẵn theo số liệu chuyên cần và học lực, bạn có thể sửa lại.' : undefined}>
                    <textarea className={s.input} rows={3} maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
                </Field>
                {err && <p className={s.formErr} role="alert">{err}</p>}
            </form>
        </Modal>
    );
}

/* ================= Ghi chú ================= */
export function NoteDialog({ studentId, studentName, note, onClose, onSaved }: BaseProps & { note: NoteRow | null }) {
    const nt = useNotify();
    const [category, setCategory] = useState(note?.category ?? 'academic');
    const [content, setContent] = useState(note?.content ?? '');
    const [pinned, setPinned] = useState(note?.pinned ?? false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (content.trim().length < 2) { setErr('Vui lòng nhập nội dung ghi chú.'); return; }
        setBusy(true); setErr('');
        try {
            const r = note
                ? await hrApi.updateNote(note.id, { category, content: content.trim(), pinned })
                : await hrApi.addNote(studentId, { category, content: content.trim(), pinned });
            nt.success(r.message || 'Đã lưu ghi chú.');
            onSaved(); onClose();
        } catch (ex) { setErr(errText(ex)); } finally { setBusy(false); }
    };

    return (
        <Modal title={note ? 'Sửa ghi chú' : 'Thêm ghi chú'} subtitle={studentName} onClose={onClose} width={560}
               footer={<>
                   <button type="button" className={s.btnGhost} onClick={onClose}>Hủy</button>
                   <button type="submit" form="hr-note" className={s.btnPrimary} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu ghi chú'}</button>
               </>}>
            <form id="hr-note" onSubmit={submit} className={s.form}>
                <Field label="Phân loại">
                    <div className={s.pills}>
                        {Object.entries(NOTE_CATS).map(([k, v]) => (
                            <button type="button" key={k} className={`${s.pill} ${category === k ? s.pillOn : ''}`} onClick={() => setCategory(k)} aria-pressed={category === k}>{v.label}</button>
                        ))}
                    </div>
                </Field>
                <Field label="Nội dung *">
                    <textarea className={s.input} rows={5} maxLength={2000} value={content} onChange={(e) => setContent(e.target.value)} placeholder="Ví dụ: Em hay nghỉ buổi sáng thứ Hai, đã trao đổi với phụ huynh…" autoFocus />
                </Field>
                <label className={s.check}>
                    <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
                    <span>Ghim lên đầu danh sách ghi chú</span>
                </label>
                {err && <p className={s.formErr} role="alert">{err}</p>}
            </form>
        </Modal>
    );
}

/* ================= Nhật ký liên hệ phụ huynh ================= */
export function ContactLogDialog({ studentId, studentName, contacts, topicHint, onClose, onSaved }: BaseProps & { contacts: Contact[]; topicHint: string }) {
    const nt = useNotify();
    const first = contacts.find((c) => c.key !== 'student')?.key ?? 'father';
    const [who, setWho] = useState<string>(first);
    const [channel, setChannel] = useState('call');
    const [outcome, setOutcome] = useState('reached');
    const [topic, setTopic] = useState(topicHint);
    const [content, setContent] = useState('');
    const [follow, setFollow] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setBusy(true); setErr('');
        try {
            const r = await hrApi.addLog(studentId, {
                contact_with: who, channel, outcome, topic: topic.trim() || undefined,
                content: content.trim() || undefined, follow_up_date: follow || null,
            });
            nt.success(r.message || 'Đã ghi nhật ký liên hệ.');
            onSaved(); onClose();
        } catch (ex) { setErr(errText(ex)); } finally { setBusy(false); }
    };

    return (
        <Modal title="Ghi nhật ký liên hệ phụ huynh" subtitle={studentName} onClose={onClose} width={580}
               footer={<>
                   <button type="button" className={s.btnGhost} onClick={onClose}>Hủy</button>
                   <button type="submit" form="hr-log" className={s.btnPrimary} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu nhật ký'}</button>
               </>}>
            <form id="hr-log" onSubmit={submit} className={s.form}>
                <div className={s.grid2}>
                    <Field label="Liên hệ với">
                        <select className={s.input} value={who} onChange={(e) => setWho(e.target.value)}>
                            {Object.entries(CONTACT_WITH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </Field>
                    <Field label="Hình thức">
                        <select className={s.input} value={channel} onChange={(e) => setChannel(e.target.value)}>
                            {Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </Field>
                </div>
                <Field label="Kết quả">
                    <div className={s.pills}>
                        {Object.entries(OUTCOMES).map(([k, v]) => (
                            <button type="button" key={k} className={`${s.pill} ${outcome === k ? s.pillOn : ''}`} onClick={() => setOutcome(k)} aria-pressed={outcome === k}>{v.label}</button>
                        ))}
                    </div>
                </Field>
                <Field label="Chủ đề">
                    <input className={s.input} maxLength={80} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ví dụ: Vắng học không phép, kết quả học tập…" />
                </Field>
                <Field label="Nội dung trao đổi">
                    <textarea className={s.input} rows={4} maxLength={2000} value={content} onChange={(e) => setContent(e.target.value)} />
                </Field>
                <Field label="Hẹn liên hệ lại (nếu có)">
                    <input className={s.input} type="date" value={follow} onChange={(e) => setFollow(e.target.value)} />
                </Field>
                {err && <p className={s.formErr} role="alert">{err}</p>}
            </form>
        </Modal>
    );
}

/* ================= Từ chối đơn nghỉ (bắt buộc lý do) ================= */
export function RejectDialog({ studentName, busy, onClose, onSubmit }: { studentName: string; busy: boolean; onClose: () => void; onSubmit: (note: string) => void }) {
    const [note, setNote] = useState('');
    const [err, setErr] = useState('');
    const go = (e: FormEvent) => {
        e.preventDefault();
        if (note.trim().length < 3) { setErr('Vui lòng nhập lý do từ chối.'); return; }
        onSubmit(note.trim());
    };
    return (
        <Modal title="Từ chối đơn xin nghỉ" subtitle={studentName} onClose={onClose} width={480}
               footer={<>
                   <button type="button" className={s.btnGhost} onClick={onClose}>Hủy</button>
                   <button type="submit" form="hr-reject" className={s.btnDanger} disabled={busy}>{busy ? 'Đang xử lý…' : 'Từ chối đơn'}</button>
               </>}>
            <form id="hr-reject" onSubmit={go} className={s.form}>
                <Field label="Lý do từ chối *" hint="Lý do sẽ được gửi lại cho học sinh và phụ huynh.">
                    <textarea className={s.input} rows={4} maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
                </Field>
                {err && <p className={s.formErr} role="alert">{err}</p>}
            </form>
        </Modal>
    );
}