'use client';

import { useState } from 'react';
import { sd } from './api';
import { PRIORITY, daysUntil, dm, dmy, todayStr } from './format';
import { WeekBars } from './charts';
import type { SectionProps } from './types';
import { Badge, Empty, Field, Icon, Modal, Select, useFetch, useUi } from './ui';

export function PlannerCard({ d, reload, onTodo }: SectionProps) {
    const { toast, error, confirm } = useUi();
    const todos: any[] = d.planner.todos;
    const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast('ok', ok); reload(); } catch (e) { error(e); } };
    const remove = async (t: any) => { const c = await confirm({ title: 'Xóa việc này?', message: t.title, danger: true, confirmText: 'Xóa' }); if (c.ok) act(() => sd.deleteTodo(t.id), 'Đã xóa'); };
    return (
        <div className="sd-card">
            <h2><span>Kế hoạch của em</span><button className="sd-btn sd-btn-sm sd-btn-primary" onClick={() => onTodo?.()}><Icon name="plus" size={14} />Thêm việc</button></h2>
            {todos.length === 0 ? <Empty icon="clipboard" title="Chưa có việc nào trong kế hoạch">Ghi lại bài cần ôn, bài tập cần làm để không bỏ sót. Em cũng có thể thêm nhanh từ danh sách bài tập.</Empty> : (
                <div className="sd-stack">{todos.map((t) => {
                    const n = daysUntil(t.due_date);
                    return (
                        <div key={t.id} className="sd-row">
                            <button className="sd-check" aria-label="Đánh dấu hoàn thành" title="Hoàn thành" onClick={() => act(() => sd.doneTodo(t.id), 'Đã hoàn thành. Giỏi lắm!')}><span style={{ width: 14 }} /></button>
                            <div><b>{t.title}</b><small>{t.subject ? `${t.subject} · ` : ''}{t.due_date ? `Hạn ${dmy(t.due_date)}` : 'Không có hạn'}{t.note ? ` · ${t.note}` : ''}</small></div>
                            <Badge tone={PRIORITY[t.priority]?.tone}>{PRIORITY[t.priority]?.label}</Badge>
                            {t.due_date && n !== null && <Badge tone={n < 0 ? 'bad' : n <= 1 ? 'warn' : 'info'}>{n < 0 ? `Quá ${-n} ngày` : n === 0 ? 'Hôm nay' : `${n} ngày`}</Badge>}
                            <button className="sd-icon-btn" aria-label="Sửa" onClick={() => onTodo?.(t)}><Icon name="edit" size={16} /></button>
                            <button className="sd-icon-btn danger" aria-label="Xóa" onClick={() => remove(t)}><Icon name="trash" size={16} /></button>
                        </div>
                    );
                })}</div>
            )}
        </div>
    );
}

export function StudyCard({ d, reload, onStudy }: SectionProps) {
    const { toast, error, confirm } = useUi();
    const s = d.planner.study;
    const remove = async (x: any) => { const c = await confirm({ title: 'Xóa bản ghi tự học?', message: `${x.minutes} phút · ${dmy(x.studied_on)}`, danger: true, confirmText: 'Xóa' }); if (c.ok) { try { await sd.deleteStudy(x.id); toast('ok', 'Đã xóa bản ghi'); reload(); } catch (e) { error(e); } } };
    return (
        <div className="sd-card">
            <h2><span>Giờ tự học</span><button className="sd-btn sd-btn-sm sd-btn-primary" onClick={onStudy}><Icon name="plus" size={14} />Ghi giờ tự học</button></h2>
            <div style={{ display: 'flex', gap: '1.4em', flexWrap: 'wrap', marginBottom: '.8em' }}>
                <div><small className="sd-muted">7 ngày qua</small><div className="sd-big">{Math.floor(s.week_minutes / 60)}<small style={{ fontSize: '.45em' }}> giờ </small>{s.week_minutes % 60}<small style={{ fontSize: '.45em' }}> phút</small></div></div>
                <div><small className="sd-muted">Chuỗi ngày tự học</small><div className="sd-big" style={{ color: s.streak >= 3 ? 'var(--sd-ok)' : undefined }}>{s.streak}<small style={{ fontSize: '.45em' }}> ngày</small></div></div>
            </div>
            <WeekBars week={s.week} />
            {s.recent.length > 0 && (
                <div className="sd-stack" style={{ marginTop: '.9em' }}>{s.recent.map((x: any) => (
                    <div key={x.id} className="sd-row"><div><b>{x.minutes} phút{x.subject ? ` · ${x.subject}` : ''}</b><small>{dm(x.studied_on)}{x.note ? ` · ${x.note}` : ''}</small></div><button className="sd-icon-btn danger" aria-label="Xóa" onClick={() => remove(x)}><Icon name="trash" size={16} /></button></div>
                ))}</div>
            )}
        </div>
    );
}

export function TodoModal({ todo, onClose, onSaved }: { todo: any | null; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const subjects = useFetch(() => sd.subjects(), []);
    const editing = !!todo && !todo._new;
    const [f, setF] = useState<any>({ title: todo?.title || '', note: todo?.note || '', subject_id: todo?.subject_id || '', priority: todo?.priority || 'normal', due_date: todo?.due_date || '', homework_id: todo?.homework_id || null });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        if (f.title.trim().length < 3) return toast('warn', 'Thiếu nội dung', 'Em hãy nhập việc cần làm (ít nhất 3 ký tự).');
        setBusy(true);
        try {
            const body = { title: f.title, note: f.note || null, subject_id: f.subject_id ? Number(f.subject_id) : null, homework_id: f.homework_id, priority: f.priority, due_date: f.due_date || null };
            const r: any = editing ? await sd.updateTodo(todo.id, body) : await sd.addTodo(body);
            toast('ok', r.message); onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal title={editing ? 'Sửa việc cần làm' : 'Thêm việc vào kế hoạch'} onClose={onClose}
               footer={<><button className="sd-btn sd-btn-ghost" onClick={onClose}>Hủy</button><button className="sd-btn sd-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Lưu</button></>}>
            <div className="sd-form">
                <Field label="Việc cần làm" req wide><input className="sd-input" value={f.title} maxLength={160} onChange={(e) => set('title', e.target.value)} placeholder="VD: Ôn tập chương 3 môn Toán" /></Field>
                <Field label="Môn học"><Select value={f.subject_id} onChange={(v) => set('subject_id', v)} placeholder="Không chọn" options={(subjects.data || []).map((s) => ({ value: s.id, label: s.name }))} /></Field>
                <Field label="Mức ưu tiên"><Select value={f.priority} onChange={(v) => set('priority', v)} options={Object.entries(PRIORITY).map(([v, o]) => ({ value: v, label: o.label }))} /></Field>
                <Field label="Hạn hoàn thành"><input type="date" className="sd-input" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></Field>
                <Field label="Ghi chú"><input className="sd-input" value={f.note} maxLength={500} onChange={(e) => set('note', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

export function StudyModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const subjects = useFetch(() => sd.subjects(), []);
    const [f, setF] = useState<any>({ minutes: 45, studied_on: todayStr(), subject_id: '', note: '' });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setF((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        setBusy(true);
        try { const r: any = await sd.addStudy({ minutes: Number(f.minutes), studied_on: f.studied_on, subject_id: f.subject_id ? Number(f.subject_id) : null, note: f.note || undefined }); toast('ok', r.message); onSaved(); } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal small title="Ghi giờ tự học" sub="Ghi lại thời gian tự học để theo dõi thói quen và giữ chuỗi ngày học." onClose={onClose}
               footer={<><button className="sd-btn sd-btn-ghost" onClick={onClose}>Hủy</button><button className="sd-btn sd-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Lưu</button></>}>
            <div className="sd-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Ngày học"><input type="date" className="sd-input" max={todayStr()} value={f.studied_on} onChange={(e) => set('studied_on', e.target.value)} /></Field>
                <Field label={`Thời gian: ${f.minutes} phút`}><input type="range" className="sd-range" min={5} max={240} step={5} value={f.minutes} onChange={(e) => set('minutes', e.target.value)} /></Field>
                <Field label="Môn học"><Select value={f.subject_id} onChange={(v) => set('subject_id', v)} placeholder="Nhiều môn / không chọn" options={(subjects.data || []).map((s) => ({ value: s.id, label: s.name }))} /></Field>
                <Field label="Ghi chú"><input className="sd-input" value={f.note} maxLength={200} onChange={(e) => set('note', e.target.value)} placeholder="VD: Giải bài tập đạo hàm" /></Field>
            </div>
        </Modal>
    );
}