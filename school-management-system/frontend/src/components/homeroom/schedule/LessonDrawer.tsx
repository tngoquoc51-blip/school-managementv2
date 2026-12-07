'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { scheduleApi } from './api';
import { ConfirmModal, useToast } from './Toast';
import type { AttStatus, Lesson, Note } from './types';
import { ATT_LABEL, KIND_LABEL, OFFICER_LABEL, STATUS_LABEL, colorVars, dm, dmy, initials } from './util';

type Props = {
    classId: number;
    date: string;
    period: number;
    locked: boolean;
    onClose: () => void;
    onChanged: () => void;
    onRequest: (lesson: Lesson) => void;
};

type Tab = 'overview' | 'students' | 'notes' | 'requests';
type Filter = 'all' | AttStatus | 'none';

const NOTE_COLORS = ['sky', 'blue', 'violet', 'emerald', 'amber', 'rose', 'slate'];

export default function LessonDrawer({ classId, date, period, locked, onClose, onChanged, onRequest }: Props) {
    const toast = useToast();
    const [lesson, setLesson] = useState<Lesson | null>(null);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<Tab>('overview');
    const [filter, setFilter] = useState<Filter>('all');
    const [q, setQ] = useState('');
    const [editing, setEditing] = useState<Note | 'new' | null>(null);
    const [delNote, setDelNote] = useState<Note | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setLesson(await scheduleApi.lesson(classId, date, period));
        } catch (e: any) {
            toast.error('Không tải được chi tiết tiết học', e.message);
            onClose();
        } finally {
            setLoading(false);
        }
    }, [classId, date, period]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        const h = (e: KeyboardEvent) => e.key === 'Escape' && !editing && !delNote && onClose();
        window.addEventListener('keydown', h);
        return () => window.removeEventListener('keydown', h);
    }, [editing, delNote, onClose]);

    const students = useMemo(() => {
        if (!lesson) return [];
        const term = q.trim().toLowerCase();
        return lesson.students.filter((s) => {
            if (filter === 'none' && s.status !== null) return false;
            if (filter !== 'all' && filter !== 'none' && s.status !== filter) return false;
            return !term || s.name.toLowerCase().includes(term) || s.code.toLowerCase().includes(term);
        });
    }, [lesson, filter, q]);

    async function removeNote() {
        if (!delNote) return;
        setBusy(true);
        try {
            await scheduleApi.deleteNote(delNote.id);
            toast.success('Đã xóa ghi chú');
            setDelNote(null);
            await load();
            onChanged();
        } catch (e: any) {
            toast.error('Không xóa được', e.message);
        } finally {
            setBusy(false);
        }
    }

    const att = lesson?.attendance;

    return (
        <>
            <div className="hrs-drawer-bg" onClick={onClose} />
            <aside className="hrs-drawer" role="dialog" aria-modal="true" aria-label="Chi tiết tiết học">
                {loading || !lesson ? (
                    <div className="hrs-loading"><span className="hrs-spinner" /> Đang tải chi tiết tiết học…</div>
                ) : (
                    <>
                        <header className="hrs-drawer__head" style={colorVars(lesson.subject.color)}>
                            <button className="hrs-drawer__close" onClick={onClose} aria-label="Đóng">×</button>
                            <small>{lesson.day_label} · {dmy(lesson.date)} · Tiết {lesson.period} ({lesson.time})</small>
                            <h2>{lesson.subject.name}</h2>
                            <p>
                                {lesson.substitute ? <>Dạy thay: <b>{lesson.substitute.name}</b> <s>{lesson.teacher.name}</s></> : <>GV bộ môn: <b>{lesson.teacher.name}</b></>}
                            </p>
                        </header>

                        <nav className="hrs-tabs">
                            {([
                                ['overview', 'Tổng quan'],
                                ['students', `Học sinh (${lesson.students.length})`],
                                ['notes', `Ghi chú (${lesson.notes.length})`],
                                ['requests', `Yêu cầu (${lesson.requests.length})`],
                            ] as [Tab, string][]).map(([k, label]) => (
                                <button key={k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{label}</button>
                            ))}
                        </nav>

                        <div className="hrs-drawer__body">
                            {tab === 'overview' && (
                                <div className="hrs-stack">
                                    <div className="hrs-kpis">
                                        <div className="hrs-kpi hrs-kpi--ok"><b>{att!.present}</b><span>Có mặt</span></div>
                                        <div className="hrs-kpi hrs-kpi--warn"><b>{att!.late}</b><span>Đi muộn</span></div>
                                        <div className="hrs-kpi hrs-kpi--info"><b>{att!.excused}</b><span>Vắng có phép</span></div>
                                        <div className="hrs-kpi hrs-kpi--bad"><b>{att!.unexcused}</b><span>Vắng không phép</span></div>
                                    </div>
                                    {!att!.taken && <div className="hrs-alert hrs-alert--warn">Tiết này chưa có dữ liệu điểm danh.</div>}

                                    <section className="hrs-card">
                                        <h4>Giáo viên bộ môn</h4>
                                        <p><b>{lesson.teacher.name}</b></p>
                                        <p className="hrs-muted">{lesson.teacher.phone || 'Chưa có số điện thoại'} · {lesson.teacher.email || 'Chưa có email'}</p>
                                        {lesson.substitute && <p className="hrs-muted">Dạy thay: {lesson.substitute.name} {lesson.substitute.phone ? `· ${lesson.substitute.phone}` : ''}</p>}
                                    </section>

                                    <section className="hrs-card">
                                        <h4>Nhật ký bài giảng</h4>
                                        {lesson.log ? (
                                            <>
                                                <p><b>{lesson.log.lesson_no ? `Tiết PPCT ${lesson.log.lesson_no}: ` : ''}{lesson.log.title || 'Chưa có tên bài'}</b></p>
                                                {lesson.log.content && <p>{lesson.log.content}</p>}
                                                {lesson.log.homework && <p className="hrs-muted">Bài tập về nhà: {lesson.log.homework}</p>}
                                                {lesson.log.equipment && <p className="hrs-muted">Thiết bị: {lesson.log.equipment}</p>}
                                            </>
                                        ) : <p className="hrs-muted">Giáo viên chưa ghi nhật ký cho tiết này.</p>}
                                    </section>

                                    <div className="hrs-actions">
                                        <button className="hrs-btn hrs-btn--primary" disabled={locked} onClick={() => onRequest(lesson)}>Gửi yêu cầu đổi tiết / dạy bù / phòng</button>
                                        <button className="hrs-btn" onClick={() => { setTab('notes'); setEditing('new'); }}>+ Thêm ghi chú</button>
                                    </div>
                                    {locked && <div className="hrs-alert hrs-alert--warn">Thời khóa biểu đang bị khóa, không gửi được yêu cầu mới.</div>}
                                </div>
                            )}

                            {tab === 'students' && (
                                <div className="hrs-stack">
                                    <div className="hrs-filters">
                                        <input className="hrs-input" placeholder="Tìm theo tên hoặc mã học sinh…" value={q} onChange={(e) => setQ(e.target.value)} />
                                        <div className="hrs-pills">
                                            {([['all', 'Tất cả'], ['present', 'Có mặt'], ['late', 'Muộn'], ['excused', 'Có phép'], ['unexcused', 'Không phép'], ['none', 'Chưa ĐD']] as [Filter, string][]).map(([k, l]) => (
                                                <button key={k} className={filter === k ? 'is-active' : ''} onClick={() => setFilter(k)}>{l}</button>
                                            ))}
                                        </div>
                                    </div>
                                    <ul className="hrs-students">
                                        {students.map((s) => (
                                            <li key={s.id}>
                                                <span className="hrs-avatar">{initials(s.name)}</span>
                                                <div className="hrs-students__main">
                                                    <b>{s.name}</b>
                                                    <small>{s.code} · {s.gender}{s.officer ? ` · ${OFFICER_LABEL[s.officer] || s.officer}` : ''}</small>
                                                </div>
                                                <div className="hrs-students__totals" title="Lũy kế môn này trong năm học">
                                                    <i>M {s.totals.late}</i><i>P {s.totals.excused}</i><i>K {s.totals.unexcused}</i>
                                                </div>
                                                <span className={`hrs-pill hrs-pill--${s.status || 'none'}`}>{s.status ? ATT_LABEL[s.status] : 'Chưa ĐD'}</span>
                                            </li>
                                        ))}
                                        {students.length === 0 && <li className="hrs-empty">Không có học sinh phù hợp.</li>}
                                    </ul>
                                    <p className="hrs-muted hrs-small">M = đi muộn, P = vắng có phép, K = vắng không phép (lũy kế môn này trong năm học, riêng từng học sinh).</p>
                                </div>
                            )}

                            {tab === 'notes' && (
                                <div className="hrs-stack">
                                    <button className="hrs-btn hrs-btn--primary" onClick={() => setEditing('new')}>+ Thêm ghi chú</button>
                                    {lesson.notes.length === 0 && <div className="hrs-empty">Chưa có ghi chú nào cho tiết này.</div>}
                                    {lesson.notes.map((n) => (
                                        <article key={n.id} className="hrs-note" style={colorVars(n.color)}>
                                            <header>
                                                <b>{n.pinned ? '📌 ' : ''}{n.title || KIND_LABEL_NOTE[n.kind]}</b>
                                                <span className="hrs-chip">{KIND_LABEL_NOTE[n.kind]}{n.kind === 'room' && n.room ? `: ${n.room}` : ''}</span>
                                            </header>
                                            {n.content && <p>{n.content}</p>}
                                            <footer>
                                                <small>{n.att_date ? `Chỉ ngày ${dm(n.att_date)}` : 'Lặp lại mọi tuần'}</small>
                                                <span>
                          <button className="hrs-link" onClick={() => setEditing(n)}>Sửa</button>
                          <button className="hrs-link hrs-link--danger" onClick={() => setDelNote(n)}>Xóa</button>
                        </span>
                                            </footer>
                                        </article>
                                    ))}
                                </div>
                            )}

                            {tab === 'requests' && (
                                <div className="hrs-stack">
                                    {lesson.requests.length === 0 && <div className="hrs-empty">Chưa có yêu cầu nào liên quan tới tiết này.</div>}
                                    {lesson.requests.map((r) => (
                                        <article key={r.id} className="hrs-card">
                                            <header className="hrs-row">
                                                <b>{KIND_LABEL[r.kind]}</b>
                                                <span className={`hrs-pill hrs-pill--req-${r.status}`}>{STATUS_LABEL[r.status]}</span>
                                            </header>
                                            <p className="hrs-muted">
                                                Từ {dm(r.att_date)} tiết {r.period}
                                                {r.to_date ? ` → ${dm(r.to_date)} tiết ${r.to_period}` : ''}{r.to_room ? ` → phòng ${r.to_room}` : ''}
                                            </p>
                                            <p>{r.reason}</p>
                                            {r.review_note && <p className="hrs-muted">Giáo vụ: {r.review_note}</p>}
                                        </article>
                                    ))}
                                </div>
                            )}
                        </div>
                    </>
                )}
            </aside>

            {editing && lesson && (
                <NoteModal
                    lesson={lesson}
                    classId={classId}
                    note={editing === 'new' ? null : editing}
                    onClose={() => setEditing(null)}
                    onSaved={async () => { setEditing(null); await load(); onChanged(); }}
                />
            )}
            {delNote && (
                <ConfirmModal title="Xóa ghi chú?" text={`Ghi chú “${delNote.title || KIND_LABEL_NOTE[delNote.kind]}” sẽ bị xóa vĩnh viễn.`} confirmLabel="Xóa" danger busy={busy} onConfirm={removeNote} onCancel={() => setDelNote(null)} />
            )}
        </>
    );
}

const KIND_LABEL_NOTE: Record<Note['kind'], string> = { note: 'Ghi chú', plan: 'Kế hoạch', room: 'Phòng học' };

function NoteModal({
                       lesson, classId, note, onClose, onSaved,
                   }: {
    lesson: Lesson; classId: number; note: Note | null; onClose: () => void; onSaved: () => void;
}) {
    const toast = useToast();
    const [kind, setKind] = useState<Note['kind']>(note?.kind || 'note');
    const [title, setTitle] = useState(note?.title || '');
    const [content, setContent] = useState(note?.content || '');
    const [room, setRoom] = useState(note?.room || '');
    const [color, setColor] = useState(note?.color || 'sky');
    const [pinned, setPinned] = useState(!!note?.pinned);
    const [once, setOnce] = useState(note ? !!note.att_date : true);
    const [saving, setSaving] = useState(false);

    async function save() {
        setSaving(true);
        const body = {
            class_id: classId, class_subject_id: lesson.cs_id, weekday: lesson.weekday, period: lesson.period,
            att_date: once ? lesson.date : null, kind, room: kind === 'room' ? room : null,
            title: title || null, content: content || null, color, pinned,
        };
        try {
            if (note) await scheduleApi.updateNote(note.id, body);
            else await scheduleApi.createNote(body);
            toast.success(note ? 'Đã cập nhật ghi chú' : 'Đã thêm ghi chú');
            onSaved();
        } catch (e: any) {
            toast.error('Không lưu được ghi chú', e.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="hrs-modal-bg" onClick={onClose}>
            <div className="hrs-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <h3>{note ? 'Sửa ghi chú' : 'Thêm ghi chú'} · {lesson.subject.name} · Tiết {lesson.period}</h3>
                <div className="hrs-form">
                    <label>Loại
                        <select className="hrs-input" value={kind} onChange={(e) => setKind(e.target.value as Note['kind'])}>
                            <option value="note">Ghi chú</option><option value="plan">Kế hoạch</option><option value="room">Phòng học</option>
                        </select>
                    </label>
                    {kind === 'room' && <label>Phòng<input className="hrs-input" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="VD: 102, Phòng Lab Tin" maxLength={40} /></label>}
                    <label>Tiêu đề<input className="hrs-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} /></label>
                    <label>Nội dung<textarea className="hrs-input" rows={4} value={content} onChange={(e) => setContent(e.target.value)} maxLength={5000} /></label>
                    <div className="hrs-colors">
                        {NOTE_COLORS.map((c) => (
                            <button key={c} type="button" style={colorVars(c)} className={`hrs-swatch ${color === c ? 'is-active' : ''}`} onClick={() => setColor(c)} aria-label={c} />
                        ))}
                    </div>
                    <label className="hrs-check"><input type="checkbox" checked={once} onChange={(e) => setOnce(e.target.checked)} /> Chỉ áp dụng cho ngày {dm(lesson.date)} (bỏ chọn = lặp lại mọi tuần)</label>
                    <label className="hrs-check"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Ghim lên đầu</label>
                </div>
                <div className="hrs-modal__foot">
                    <button className="hrs-btn" onClick={onClose} disabled={saving}>Hủy</button>
                    <button className="hrs-btn hrs-btn--primary" onClick={save} disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu ghi chú'}</button>
                </div>
            </div>
        </div>
    );
}