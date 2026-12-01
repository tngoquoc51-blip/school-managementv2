'use client';

import { useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Meta, Template } from '../_lib/types';
import { useFeedback } from './feedback';
import { Btn, cx, Field, Icon, Modal, Spinner } from './ui';

export interface Preset {
    week?: number; templateId?: number; subjectId?: number; grade?: number; semester?: number;
    plannedDate?: string; classes?: { class_id: number; taught_on: string | null; period: number | null }[]; hint?: string;
}

export default function NewNoteModal({ meta, preset, onClose, onCreated }: { meta: Meta; preset?: Preset; onClose: () => void; onCreated: (id: number) => void }) {
    const { toast } = useFeedback();
    const [tpls, setTpls] = useState<Template[] | null>(null);
    const [tid, setTid] = useState<number | null>(preset?.templateId ?? null);
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState(preset?.subjectId ?? meta.subjects[0]?.id ?? 0);
    const [grade, setGrade] = useState(preset?.grade ?? meta.classes.find((c) => c.subject_id === (preset?.subjectId ?? meta.subjects[0]?.id ?? 0))?.grade ?? 10);
    const [semester, setSemester] = useState(preset?.semester ?? meta.current.semester);
    const [week, setWeek] = useState(preset?.week ?? meta.current.week);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    useEffect(() => { api.templates().then(setTpls).catch(() => setTpls([])); }, []);

    const create = async () => {
        if (!title.trim()) { setErr('Vui lòng nhập tên bài dạy.'); return; }
        if (!subject) { setErr('Bạn chưa được phân công môn học nào để soạn giáo án.'); return; }
        setBusy(true);
        try {
            const r = await api.create({
                title: title.trim(), subject_id: subject, grade, semester, week_no: week, template_id: tid ?? undefined,
                planned_date: preset?.plannedDate || undefined, classes: preset?.classes?.length ? preset.classes : undefined,
            });
            toast({ tone: 'success', title: 'Đã tạo giáo án', text: 'Bắt đầu soạn nội dung nào.' });
            onCreated(r.data.id);
        } catch (e) { setErr(e instanceof ApiError ? e.message : 'Chưa tạo được giáo án.'); setBusy(false); }
    };

    return (
        <Modal wide title="Soạn giáo án mới" sub="Chọn khung có sẵn để soạn nhanh, hoặc bắt đầu từ trang trống." onClose={onClose}
               foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="plus" busy={busy} onClick={create}>Tạo và bắt đầu soạn</Btn></>}>
            {preset?.hint && <div className="gn-callout info"><Icon n="calendar" s={16} /><p>{preset.hint}</p></div>}
            <div className="gn-grid">
                <Field label="Tên bài dạy" wide><input autoFocus value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); setErr(''); }} onKeyDown={(e) => e.key === 'Enter' && create()} placeholder="Ví dụ: Bài 5 – Phương trình bậc hai" /></Field>
                <Field label="Môn học"><select value={subject} onChange={(e) => setSubject(Number(e.target.value))}>{meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
                <Field label="Khối"><select value={grade} onChange={(e) => setGrade(Number(e.target.value))}>{meta.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select></Field>
                <Field label="Học kỳ"><select value={semester} onChange={(e) => setSemester(Number(e.target.value))}>{meta.semesters.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></Field>
                <Field label="Tuần học"><input type="number" min={1} max={40} value={week} onChange={(e) => setWeek(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} /></Field>
            </div>
            {err && <p className="gn-err"><Icon n="alert" s={15} />{err}</p>}
            <h4 className="gn-sub-h">Khung giáo án</h4>
            {tpls === null ? <p className="gn-mu"><Spinner s={14} /> Đang tải mẫu…</p> : (
                <div className="gn-tpl-pick">
                    <button type="button" className={cx('gn-tpl-opt', tid === null && 'on')} onClick={() => setTid(null)}><Icon n="file" s={20} /><b>Trang trống</b><em>4 hoạt động cơ bản, chưa có nội dung gợi ý</em></button>
                    {tpls.map((t) => (
                        <button type="button" key={t.id} className={cx('gn-tpl-opt', tid === t.id && 'on')} onClick={() => setTid(t.id)}>
                            <Icon n="template" s={20} /><b>{t.name}</b><em>{t.activity_count} hoạt động · {t.minutes} phút{t.scope === 'mine' ? ' · của tôi' : ''}</em>
                        </button>
                    ))}
                </div>
            )}
        </Modal>
    );
}