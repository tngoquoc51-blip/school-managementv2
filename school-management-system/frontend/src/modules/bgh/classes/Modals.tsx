'use client';
import { useEffect, useMemo, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { FLAG_LEVEL, NOTE_KIND, PRIORITY } from './format';
import { Field, Icon, Modal, Seg, useUI } from './ui';
import type { ClassRow, StudentRow, Teacher } from './types';

/* ------------------------------------------------------------------ Tạo / sửa lớp */
export function ClassFormModal({ cls, onClose, onDone }: { cls?: ClassRow | null; onClose: () => void; onDone: (id?: number) => void }) {
    const { meta, scope } = useBc();
    const { toast } = useUI();
    const [f, setF] = useState({ name: cls?.name || '', grade: String(cls?.grade || 10), capacity: String(cls?.capacity || 45), room: cls?.room || '', note: cls?.note || '', homeroom_teacher_id: '' });
    const [teachers, setTeachers] = useState<Teacher[]>([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (!cls) cApi.teachers(scope.year_id).then((r) => setTeachers(r.data.filter((t) => !t.homeroom_classes))).catch(() => setTeachers([])); }, [cls, scope.year_id]);
    const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
    const ok = f.name.trim().length >= 2 && Number(f.capacity) >= 20 && Number(f.capacity) <= 60;

    const save = async () => {
        setBusy(true);
        try {
            if (cls) {
                await cApi.updateClass(cls.id, { name: f.name, grade: Number(f.grade), capacity: Number(f.capacity), room: f.room, note: f.note });
                toast('success', 'Đã lưu thông tin lớp', f.name.toUpperCase()); onDone(cls.id);
            } else {
                const r = await cApi.createClass({ school_year_id: scope.year_id, name: f.name, grade: Number(f.grade), capacity: Number(f.capacity), room: f.room || null, note: f.note || null, homeroom_teacher_id: f.homeroom_teacher_id ? Number(f.homeroom_teacher_id) : null });
                toast('success', `Đã tạo lớp ${r.name}`, `Cần phân công giáo viên cho ${r.subjects_to_assign} môn học trong mục Giảng dạy.`); onDone(r.id);
            }
            onClose();
        } catch (e) { toast('error', 'Chưa lưu được lớp', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Modal title={cls ? `Sửa lớp ${cls.name}` : 'Thêm lớp mới'} onClose={onClose}
               footer={<><button className="bc-btn" onClick={onClose}>Hủy bỏ</button><button className="bc-btn pri" disabled={!ok || busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu lớp'}</button></>}>
            <div className="bc-form">
                <Field label="Tên lớp *" hint="Ví dụ: 10A7. Tự viết hoa."><input className="bc-input" value={f.name} maxLength={10} autoFocus onChange={(e) => set('name', e.target.value)} /></Field>
                <Field label="Khối *"><Seg value={f.grade} label="Khối" options={['10', '11', '12'].map((v) => ({ v, label: `Khối ${v}` }))} onChange={(v) => set('grade', v)} /></Field>
                <Field label="Sĩ số tối đa *" hint={cls ? `Hiện có ${cls.size} học sinh.` : '20 đến 60 học sinh.'}><input className="bc-input" inputMode="numeric" value={f.capacity} onChange={(e) => set('capacity', e.target.value.replace(/\D/g, ''))} /></Field>
                <Field label="Phòng học"><input className="bc-input" value={f.room} maxLength={30} placeholder="Ví dụ: P.301" onChange={(e) => set('room', e.target.value)} /></Field>
                {!cls && (
                    <Field label="Giáo viên chủ nhiệm" full hint="Chỉ hiện giáo viên chưa chủ nhiệm lớp nào. Có thể phân công sau.">
                        <select className="bc-sel" value={f.homeroom_teacher_id} onChange={(e) => set('homeroom_teacher_id', e.target.value)}><option value="">— Chưa phân công —</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name} ({t.main_subject || 'chưa rõ môn'})</option>)}</select>
                    </Field>
                )}
                <Field label="Ghi chú" full><input className="bc-input" value={f.note} maxLength={255} onChange={(e) => set('note', e.target.value)} /></Field>
            </div>
            <p className="bc-sub" style={{ marginTop: 12 }}>Năm học: {meta.years.find((y) => y.id === scope.year_id)?.label}</p>
        </Modal>
    );
}

/* ------------------------------------------------------------------ Phân công chủ nhiệm */
export function HomeroomModal({ cls, onClose, onDone }: { cls: { id: number; name: string; hr_name: string | null; homeroom_teacher_id: number | null }; onClose: () => void; onDone: () => void }) {
    const { scope } = useBc();
    const { toast, confirm } = useUI();
    const [teachers, setTeachers] = useState<Teacher[]>([]);
    const [sel, setSel] = useState('');
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => { cApi.teachers(scope.year_id).then((r) => setTeachers(r.data)).catch((e) => toast('error', 'Không tải được giáo viên', errMsg(e))); }, [scope.year_id, toast]);

    const list = useMemo(() => teachers.filter((t) => t.full_name.toLowerCase().includes(q.toLowerCase()) || (t.main_subject || '').toLowerCase().includes(q.toLowerCase())), [teachers, q]);
    const picked = teachers.find((t) => String(t.id) === sel);
    const conflict = picked?.homeroom_classes && picked.homeroom_class_id !== cls.id ? picked.homeroom_classes : null;

    const run = async (teacherId: number | null) => {
        let swap = false;
        if (conflict) {
            const c = await confirm({ title: 'Hoán đổi giáo viên chủ nhiệm?', message: `${picked!.full_name} đang chủ nhiệm lớp ${conflict}. Hoán đổi sẽ chuyển ${cls.hr_name || 'vị trí chưa có chủ nhiệm'} sang lớp ${conflict}.`, okText: 'Hoán đổi' });
            if (!c.ok) return; swap = true;
        }
        setBusy(true);
        try {
            const r = await cApi.setHomeroom(cls.id, teacherId, swap);
            toast('success', teacherId ? 'Đã phân công chủ nhiệm' : 'Đã bỏ chủ nhiệm', r.swapped_with ? `Đã hoán đổi với lớp ${r.swapped_with}.` : cls.name);
            onDone(); onClose();
        } catch (e) { toast('error', 'Chưa phân công được', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Modal title={`Chủ nhiệm lớp ${cls.name}`} onClose={onClose}
               footer={<>{cls.homeroom_teacher_id && <button className="bc-btn bad" disabled={busy} onClick={() => run(null)}>Bỏ chủ nhiệm</button>}<span style={{ flex: 1 }} /><button className="bc-btn" onClick={onClose}>Hủy bỏ</button><button className="bc-btn pri" disabled={!sel || busy} onClick={() => run(Number(sel))}>{conflict ? 'Hoán đổi chủ nhiệm' : 'Phân công'}</button></>}>
            <p className="bc-msg">Hiện tại: <b>{cls.hr_name || 'chưa có giáo viên chủ nhiệm'}</b></p>
            <input className="bc-input" placeholder="Tìm theo tên hoặc môn chính…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm giáo viên" style={{ marginBottom: 10 }} />
            <div className="bc-checklist" role="radiogroup" aria-label="Chọn giáo viên">
                {list.map((t) => (
                    <label key={t.id}>
                        <input type="radio" name="hr" checked={sel === String(t.id)} onChange={() => setSel(String(t.id))} />
                        <span style={{ flex: 1 }}><b>{t.full_name}</b><span className="bc-sub"> · {t.main_subject || '—'} · {t.teaching_classes} lớp, {t.periods} tiết/tuần</span></span>
                        {t.homeroom_classes ? <span className="bc-chip warn">CN {t.homeroom_classes}</span> : <span className="bc-chip okc">Chưa chủ nhiệm</span>}
                    </label>
                ))}
            </div>
        </Modal>
    );
}

/* ------------------------------------------------------------------ Chuyển lớp */
export function TransferModal({ from, students, onClose, onDone }: { from: ClassRow; students: StudentRow[]; onClose: () => void; onDone: () => void }) {
    const { classes } = useBc();
    const { toast } = useUI();
    const [to, setTo] = useState('');
    const [reason, setReason] = useState('');
    const [cross, setCross] = useState(false);
    const [force, setForce] = useState(false);
    const [busy, setBusy] = useState(false);
    const [errs, setErrs] = useState<string[]>([]);
    const targets = classes.filter((c) => c.id !== from.id && c.status === 'active' && (cross || c.grade === from.grade));
    const t = classes.find((c) => String(c.id) === to);
    const free = t ? t.capacity - t.size : 0;
    const over = t ? students.length > free : false;

    const run = async () => {
        setBusy(true); setErrs([]);
        try {
            const r = await cApi.transfer({ student_ids: students.map((s) => s.id), to_class_id: Number(to), reason: reason.trim(), allow_cross_grade: cross, force });
            toast('success', `Đã chuyển ${r.moved} học sinh`, `Mã ${r.batch} · lớp mới ${r.size_after}/${r.capacity}`);
            setErrs(r.errors); onDone(); if (!r.errors.length) onClose();
        } catch (e) { toast('error', 'Chưa chuyển được', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Modal title={`Chuyển ${students.length} học sinh khỏi lớp ${from.name}`} onClose={onClose}
               footer={<><button className="bc-btn" onClick={onClose}>Hủy bỏ</button><button className="bc-btn pri" disabled={!to || reason.trim().length < 3 || busy || (over && !force)} onClick={run}><Icon n="swap" /> {busy ? 'Đang chuyển…' : 'Chuyển lớp'}</button></>}>
            <p className="bc-msg">{students.slice(0, 6).map((s) => s.full_name).join(', ')}{students.length > 6 ? ` và ${students.length - 6} học sinh khác` : ''}.</p>
            <div className="bc-form">
                <Field label="Lớp chuyển đến *">
                    <select className="bc-sel" value={to} onChange={(e) => setTo(e.target.value)}><option value="">— Chọn lớp —</option>{targets.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.size}/{c.capacity} (còn {Math.max(0, c.capacity - c.size)} chỗ)</option>)}</select>
                </Field>
                <Field label="Lý do chuyển lớp *"><input className="bc-input" value={reason} maxLength={255} placeholder="Ví dụ: cân bằng sĩ số, nguyện vọng phụ huynh" onChange={(e) => setReason(e.target.value)} /></Field>
            </div>
            {over && <div className="bc-callout warn"><Icon n="alert" /><div>Lớp {t?.name} chỉ còn {Math.max(0, free)} chỗ, không đủ nhận {students.length} học sinh. <label style={{ display: 'inline-flex', gap: 6, marginLeft: 6 }}><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> Vẫn chuyển (vượt sĩ số)</label></div></div>}
            <label style={{ display: 'flex', gap: 8, marginTop: 10 }}><input type="checkbox" checked={cross} onChange={(e) => { setCross(e.target.checked); setTo(''); }} /><span>Cho phép chuyển sang khối khác</span></label>
            <p className="bc-sub" style={{ marginTop: 10 }}>Học sinh sẽ rời chức vụ và tổ của lớp cũ. Điểm và điểm danh đã ghi giữ nguyên theo lớp lúc ghi.</p>
            {errs.length > 0 && <ul className="bc-errs">{errs.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </Modal>
    );
}

/* ------------------------------------------------------------------ Chỉ đạo / ghi chú */
export function NoteModal({ cls, onClose, onDone }: { cls: { id: number; name: string }; onClose: () => void; onDone: () => void }) {
    const { toast } = useUI();
    const [f, setF] = useState({ kind: 'directive', title: '', content: '', priority: 'normal', due_date: '' });
    const [busy, setBusy] = useState(false);
    const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
    const run = async () => {
        setBusy(true);
        try { await cApi.addNote(cls.id, { ...f, due_date: f.due_date || null, content: f.content || null }); toast('success', f.kind === 'directive' ? 'Đã giao chỉ đạo' : 'Đã lưu', `Lớp ${cls.name}${f.kind === 'directive' ? ' · đã gửi thông báo cho nhân sự' : ''}`); onDone(); onClose(); }
        catch (e) { toast('error', 'Chưa lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title={`Chỉ đạo / ghi chú · lớp ${cls.name}`} onClose={onClose}
               footer={<><button className="bc-btn" onClick={onClose}>Hủy bỏ</button><button className="bc-btn pri" disabled={busy || f.title.trim().length < 3} onClick={run}>Lưu</button></>}>
            <div className="bc-form">
                <Field label="Loại" full><Seg value={f.kind} label="Loại" options={Object.entries(NOTE_KIND).map(([v, label]) => ({ v, label }))} onChange={(v) => set('kind', v)} /></Field>
                <Field label="Tiêu đề *" full><input className="bc-input" value={f.title} maxLength={160} autoFocus onChange={(e) => set('title', e.target.value)} /></Field>
                <Field label="Nội dung" full><textarea className="bc-area" rows={4} value={f.content} maxLength={3000} onChange={(e) => set('content', e.target.value)} /></Field>
                <Field label="Mức ưu tiên"><select className="bc-sel" value={f.priority} onChange={(e) => set('priority', e.target.value)}>{Object.entries(PRIORITY).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
                <Field label="Hạn hoàn thành"><input type="date" className="bc-input" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

/* ------------------------------------------------------------------ Cờ theo dõi */
export function FlagModal({ cls, onClose, onDone }: { cls: ClassRow; onClose: () => void; onDone: () => void }) {
    const { toast } = useUI();
    const [level, setLevel] = useState(String(cls.flag?.level || 2));
    const [reason, setReason] = useState(cls.flag?.reason || '');
    const [review, setReview] = useState(cls.flag?.review_date || '');
    const [busy, setBusy] = useState(false);
    const run = async () => {
        setBusy(true);
        try { await cApi.setFlag(cls.id, { level: Number(level), reason: reason.trim(), review_date: review || null }); toast('success', 'Đã đặt cờ theo dõi', `Lớp ${cls.name} · ${FLAG_LEVEL[Number(level)]}`); onDone(); onClose(); }
        catch (e) { toast('error', 'Chưa đặt được cờ', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal size="sm" title={`Theo dõi đặc biệt · lớp ${cls.name}`} onClose={onClose}
               footer={<><button className="bc-btn" onClick={onClose}>Hủy bỏ</button><button className="bc-btn pri" disabled={busy || reason.trim().length < 3} onClick={run}>Lưu cờ</button></>}>
            <div className="bc-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Mức theo dõi"><Seg value={level} label="Mức" options={Object.entries(FLAG_LEVEL).map(([v, l]) => ({ v, label: l }))} onChange={setLevel} /></Field>
                <Field label="Lý do *"><input className="bc-input" value={reason} maxLength={255} placeholder="Ví dụ: chuyên cần giảm 3 tuần liên tiếp" onChange={(e) => setReason(e.target.value)} /></Field>
                <Field label="Ngày xem xét lại"><input type="date" className="bc-input" value={review} onChange={(e) => setReview(e.target.value)} /></Field>
            </div>
        </Modal>
    );
}