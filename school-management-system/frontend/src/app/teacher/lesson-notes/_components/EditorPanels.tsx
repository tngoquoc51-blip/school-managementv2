'use client';

import { useRef, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Printable } from '../_lib/export';
import { ACTION_LABEL, AgendaSlot, Draft, Meta, NoteClass, NoteDetail, reviewerLabel, VersionRow, Visibility } from '../_lib/types';
import { useFeedback } from './feedback';
import FileLink from './FileLink';
import NotePreview from './NotePreview';
import { Btn, cx, Empty, fmtDate, fmtDateTime, ago, Icon, Modal, Spinner, StatusBadge, todayStr } from './ui';

interface Common { note: NoteDetail; patchNote: (p: Partial<NoteDetail>) => void; replaceNote: (n: NoteDetail) => void }
const errText = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi không xác định. Vui lòng thử lại.');

/* ===================== TRẠNG THÁI & CHIA SẺ ===================== */
export function InfoPanel({ note, patchNote, replaceNote, onClone }: Common & { onClone: () => void }) {
    const { toast, confirm } = useFeedback();
    const [busy, setBusy] = useState('');
    const [date, setDate] = useState(note.taught_at ?? todayStr());
    const owner = note.access === 'owner';

    const run = async (key: string, fn: () => Promise<void>) => {
        setBusy(key);
        try { await fn(); } catch (e) { toast({ tone: 'error', title: 'Chưa thực hiện được', text: errText(e) }); } finally { setBusy(''); }
    };

    const vis: { v: Visibility; t: string; d: string; icon: 'lock' | 'users' | 'globe' }[] = [
        { v: 'private', t: 'Riêng tư', d: 'Chỉ mình bạn và tổ trưởng duyệt xem được.', icon: 'lock' },
        { v: 'group', t: 'Tổ chuyên môn', d: 'Đồng nghiệp cùng tổ xem và nhân bản được.', icon: 'users' },
        { v: 'school', t: 'Toàn trường', d: 'Mọi giáo viên trong trường xem và nhân bản được.', icon: 'globe' },
    ];

    return (
        <div className="gn-pn">
            <section className="gn-pn-card">
                <div className="gn-pn-row"><StatusBadge s={note.status} /><span className="gn-mu">Phiên bản {note.version}</span></div>
                <dl className="gn-kv">
                    <div><dt>Mã giáo án</dt><dd>{note.code}</dd></div>
                    <div><dt>Cập nhật</dt><dd>{ago(note.updated_at)}</dd></div>
                    {note.submitted_at && <div><dt>Đã nộp</dt><dd>{fmtDateTime(note.submitted_at)}</dd></div>}
                    {note.reviewed_at && <div><dt>{note.status === 'returned' ? 'Trả lại' : 'Duyệt'} lúc</dt><dd>{fmtDateTime(note.reviewed_at)}</dd></div>}
                    {note.reviewer_name && <div><dt>Người duyệt</dt><dd>{reviewerLabel(note.reviewer_role, note.reviewer_name)}</dd></div>}
                </dl>
                {note.review_note && (
                    <div className={cx('gn-callout', note.status === 'returned' ? 'warn' : 'ok')}>
                        <Icon n={note.status === 'returned' ? 'alert' : 'check'} s={16} /><p>{note.review_note}</p>
                    </div>
                )}
            </section>

            {owner && (
                <section className="gn-pn-card">
                    <h4>Phạm vi chia sẻ</h4>
                    <div className="gn-radios">
                        {vis.map((o) => (
                            <button key={o.v} type="button" className={cx('gn-radio', note.visibility === o.v && 'on')} disabled={busy !== ''}
                                    onClick={() => note.visibility !== o.v && run('vis', async () => { const r = await api.visibility(note.id, o.v); replaceNote(r.data); toast({ tone: 'success', title: r.message ?? 'Đã cập nhật' }); })}>
                                <Icon n={o.icon} s={18} /><span><b>{o.t}</b><em>{o.d}</em></span>
                            </button>
                        ))}
                    </div>
                    {note.visibility !== 'private' && note.status !== 'approved' && (
                        <div className="gn-callout info"><Icon n="info" s={16} /><p>Giáo án chỉ hiện trong Thư viện chung sau khi được tổ trưởng duyệt.</p></div>
                    )}
                </section>
            )}

            {owner && (
                <section className="gn-pn-card">
                    <h4>Tiến độ dạy</h4>
                    <label className="gn-check">
                        <input type="checkbox" checked={note.is_taught} disabled={busy !== ''}
                               onChange={(e) => run('taught', async () => { const r = await api.taught(note.id, e.target.checked, e.target.checked ? date : undefined); replaceNote(r.data); toast({ tone: 'success', title: r.message ?? 'Đã cập nhật' }); })} />
                        <span>Đã dạy xong bài này</span>
                    </label>
                    <div className="gn-inline">
                        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Ngày đã dạy" />
                        {note.is_taught && <Btn size="sm" busy={busy === 'date'} onClick={() => run('date', async () => { const r = await api.taught(note.id, true, date); replaceNote(r.data); toast({ tone: 'success', title: 'Đã lưu ngày dạy' }); })}>Lưu ngày</Btn>}
                    </div>
                    {note.taught_at && <p className="gn-mu">Đã dạy ngày {fmtDate(note.taught_at)}</p>}
                </section>
            )}

            <section className="gn-pn-card">
                <h4>Thao tác nhanh</h4>
                <div className="gn-pn-btns">
                    {owner && <Btn icon="star" onClick={() => run('star', async () => { const r = await api.star(note.id); patchNote({ is_starred: r.data.is_starred }); toast({ tone: 'success', title: r.message ?? '' }); })}>{note.is_starred ? 'Bỏ gắn sao' : 'Gắn sao'}</Btn>}
                    <Btn icon="copy" onClick={onClone}>Nhân bản</Btn>
                    {owner && <Btn icon="template" onClick={async () => {
                        const c = await confirm({ title: 'Lưu thành mẫu giáo án', text: 'Cấu trúc các hoạt động và nội dung hiện có sẽ trở thành mẫu để soạn nhanh các bài sau.', confirmLabel: 'Lưu mẫu', tone: 'primary', input: { label: 'Tên mẫu', placeholder: 'Ví dụ: Mẫu bài luyện tập Toán 11', required: true, initial: note.title } });
                        if (c.ok) run('tpl', async () => { const r = await api.saveTemplate(note.id, c.value); toast({ tone: 'success', title: r.message ?? 'Đã lưu mẫu' }); });
                    }}>Lưu thành mẫu</Btn>}
                </div>
            </section>
        </div>
    );
}

/* ===================== LỚP ÁP DỤNG ===================== */
export function ClassesPanel({ draft, set, meta, ro, noteId }: { draft: Draft; set: (p: Partial<Draft>) => void; meta: Meta; ro: boolean; noteId: number }) {
    const { toast } = useFeedback();
    const [slots, setSlots] = useState<AgendaSlot[] | null>(null);
    const [loading, setLoading] = useState(false);
    const avail = meta.classes.filter((c) => c.subject_id === draft.subject_id);
    const by = new Map(draft.classes.map((c) => [c.class_id, c]));
    const toggle = (cid: number, name: string, grade: number) => {
        if (by.has(cid)) set({ classes: draft.classes.filter((c) => c.class_id !== cid) });
        else set({ classes: [...draft.classes, { class_id: cid, name, grade, taught_on: draft.planned_date || null, period: null, remark: null }] });
    };
    const upd = (cid: number, p: Partial<NoteClass>) => set({ classes: draft.classes.map((c) => (c.class_id === cid ? { ...c, ...p } : c)) });

    const loadSlots = async () => {
        setLoading(true);
        try {
            const a = await api.agenda({ semester: draft.semester, week_no: draft.week_no, subject_id: draft.subject_id });
            setSlots(a.days.flatMap((d) => d.slots));
        } catch (e) { toast({ tone: 'error', title: 'Chưa tải được thời khóa biểu', text: errText(e) }); } finally { setLoading(false); }
    };
    const pick = (s: AgendaSlot) => {
        const exist = by.get(s.class_id);
        if (exist) upd(s.class_id, { taught_on: s.date, period: s.period });
        else set({ classes: [...draft.classes, { class_id: s.class_id, name: s.class_name, grade: s.grade, taught_on: s.date, period: s.period, remark: null }] });
        if (!draft.planned_date) set({ planned_date: s.date });
    };

    if (avail.length === 0) return <Empty icon="school" title="Chưa có lớp được phân công" text="Bạn chưa được phân công dạy môn này ở lớp nào trong năm học hiện tại." />;
    return (
        <div className="gn-pn">
            <p className="gn-mu">Chọn các lớp sẽ dùng giáo án này. Mỗi lớp có ngày dạy và tiết riêng.</p>
            {!ro && (
                <section className="gn-pn-card">
                    <h4>Gợi ý theo thời khóa biểu</h4>
                    <p className="gn-mu">Các tiết môn này của bạn trong tuần {draft.week_no}, học kỳ {draft.semester}. Bấm một tiết để điền ngày và tiết cho lớp đó.</p>
                    {slots === null ? <Btn size="sm" icon="calendar" busy={loading} onClick={loadSlots}>Xem tiết dạy trong tuần</Btn> : slots.length === 0 ? <p className="gn-mu">Tuần này bạn không có tiết nào của môn này trong thời khóa biểu.</p> : (
                        <ul className="gn-slotpick">
                            {slots.map((s) => {
                                const other = s.note && s.note.id !== noteId;
                                const mine = s.note && s.note.id === noteId;
                                return (
                                    <li key={`${s.class_id}-${s.date}-${s.period}`}>
                                        <button type="button" disabled={!!other} onClick={() => pick(s)} className={cx(mine && 'on')}>
                                            <b>{s.class_name} · tiết {s.period}</b>
                                            <em>{fmtDate(s.date)}{s.start ? ` · ${s.start}` : ''}</em>
                                            {other && <small>Đã gắn: {s.note?.title}</small>}
                                            {mine && <small>Đã gắn giáo án này</small>}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {loading && <Spinner s={14} />}
                </section>
            )}
            {avail.map((c) => {
                const sel = by.get(c.class_id);
                return (
                    <div key={c.class_id} className={cx('gn-cls', sel && 'on')}>
                        <label className="gn-check">
                            <input type="checkbox" checked={!!sel} disabled={ro} onChange={() => toggle(c.class_id, c.name, c.grade)} />
                            <span><b>Lớp {c.name}</b> <em className="gn-mu">Khối {c.grade}</em></span>
                        </label>
                        {sel && (
                            <div className="gn-cls-f">
                                <input type="date" disabled={ro} value={sel.taught_on ?? ''} onChange={(e) => upd(c.class_id, { taught_on: e.target.value || null })} aria-label={`Ngày dạy lớp ${c.name}`} />
                                <select disabled={ro} value={sel.period ?? ''} onChange={(e) => upd(c.class_id, { period: e.target.value ? Number(e.target.value) : null })} aria-label={`Tiết dạy lớp ${c.name}`}>
                                    <option value="">Tiết…</option>
                                    {Array.from({ length: 10 }, (_, i) => i + 1).map((p) => <option key={p} value={p}>Tiết {p}</option>)}
                                </select>
                                <input disabled={ro} value={sel.remark ?? ''} onChange={(e) => upd(c.class_id, { remark: e.target.value || null })} placeholder="Ghi chú cho lớp này" />
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

/* ===================== TỆP ĐÍNH KÈM ===================== */
const fileIcon = (mime: string | null, kind: string) => (kind === 'link' ? 'link' : mime?.startsWith('image/') ? 'eye' : 'file') as 'link' | 'eye' | 'file';

export function FilesPanel({ note, patchNote, ro, maxMb }: { note: NoteDetail; patchNote: (p: Partial<NoteDetail>) => void; ro: boolean; maxMb: number }) {
    const { toast, confirm } = useFeedback();
    const [busy, setBusy] = useState(false);
    const [drag, setDrag] = useState(false);
    const [url, setUrl] = useState('');
    const [title, setTitle] = useState('');
    const inp = useRef<HTMLInputElement>(null);

    const upload = async (files: FileList | File[]) => {
        const list = Array.from(files);
        if (!list.length) return;
        setBusy(true);
        let cur = note.attachments;
        for (const f of list) {
            if (f.size > maxMb * 1024 * 1024) { toast({ tone: 'warn', title: `${f.name} quá lớn`, text: `Mỗi tệp tối đa ${maxMb} MB.` }); continue; }
            try {
                const r = await api.attachFile(note.id, f);
                cur = [...cur, r.data];
                patchNote({ attachments: cur, file_count: cur.length });
                toast({ tone: 'success', title: 'Đã tải lên', text: f.name });
            } catch (e) { toast({ tone: 'error', title: `Không tải được ${f.name}`, text: errText(e) }); }
        }
        setBusy(false);
        if (inp.current) inp.current.value = '';
    };

    const addLink = async () => {
        if (!url.trim()) return;
        setBusy(true);
        try {
            const r = await api.attachLink(note.id, url.trim(), title.trim() || undefined);
            const cur = [...note.attachments, r.data];
            patchNote({ attachments: cur, file_count: cur.length });
            setUrl(''); setTitle('');
            toast({ tone: 'success', title: 'Đã thêm liên kết' });
        } catch (e) { toast({ tone: 'error', title: 'Chưa thêm được liên kết', text: errText(e) }); } finally { setBusy(false); }
    };

    const del = async (id: number, name: string) => {
        const c = await confirm({ title: 'Xóa tệp đính kèm?', text: `“${name}” sẽ bị xóa khỏi giáo án.`, confirmLabel: 'Xóa tệp', tone: 'danger' });
        if (!c.ok) return;
        try {
            await api.detach(id);
            const cur = note.attachments.filter((a) => a.id !== id);
            patchNote({ attachments: cur, file_count: cur.length });
            toast({ tone: 'success', title: 'Đã xóa tệp đính kèm' });
        } catch (e) { toast({ tone: 'error', title: 'Chưa xóa được', text: errText(e) }); }
    };

    return (
        <div className="gn-pn">
            {!ro && (
                <>
                    <div className={cx('gn-drop', drag && 'on')} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                         onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}>
                        <Icon n="upload" s={22} />
                        <p><b>Kéo thả tệp vào đây</b> hoặc</p>
                        <Btn size="sm" busy={busy} onClick={() => inp.current?.click()}>Chọn tệp</Btn>
                        <small>PDF, Word, PowerPoint, Excel, ảnh, MP3/MP4, ZIP · tối đa {maxMb} MB</small>
                        <input ref={inp} type="file" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
                    </div>
                    <div className="gn-linkadd">
                        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Dán liên kết (Google Drive, YouTube…)" onKeyDown={(e) => e.key === 'Enter' && addLink()} />
                        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên hiển thị (không bắt buộc)" onKeyDown={(e) => e.key === 'Enter' && addLink()} />
                        <Btn icon="link" size="sm" onClick={addLink} disabled={!url.trim() || busy}>Thêm liên kết</Btn>
                    </div>
                </>
            )}
            {note.attachments.length === 0 ? <Empty icon="file" title="Chưa có tệp đính kèm" text="Đính kèm slide, phiếu học tập, video hoặc liên kết tài liệu cho bài dạy." /> : (
                <ul className="gn-files">
                    {note.attachments.map((a) => (
                        <li key={a.id}>
                            <span className="gn-file-ic"><Icon n={fileIcon(a.mime, a.kind)} s={18} /></span>
                            <FileLink a={a} />
                            {!ro && <button className="gn-ic-btn" onClick={() => del(a.id, a.title)} aria-label={`Xóa ${a.title}`}><Icon n="trash" s={16} /></button>}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/* ===================== PHIÊN BẢN ===================== */
const snapToPrintable = (s: Record<string, any>, note: NoteDetail): Printable => ({
    code: note.code, title: s.title ?? '', subject: note.subject, grade: Number(s.grade ?? note.grade), semester: Number(s.semester ?? note.semester), week_no: Number(s.week_no ?? note.week_no),
    periods: Number(s.periods ?? 1), owner_name: note.owner_name, unit_name: s.unit_name, planned_date: s.planned_date, lesson_no: s.lesson_no,
    obj_knowledge: s.obj_knowledge, obj_competence: s.obj_competence, obj_quality: s.obj_quality, equipment: s.equipment, assessment: s.assessment, homework: s.homework, reflection: s.reflection,
    activities: Array.isArray(s.activities) ? s.activities : [],
});

export function VersionsPanel({ note, replaceNote, ro, beforeRestore }: Common & { ro: boolean; beforeRestore: () => Promise<boolean> }) {
    const { toast, confirm } = useFeedback();
    const [view, setView] = useState<{ v: VersionRow; p: Printable } | null>(null);
    const [busy, setBusy] = useState(0);

    const open = async (v: VersionRow) => {
        setBusy(v.version_no);
        try { const r = await api.version(note.id, v.version_no); setView({ v, p: snapToPrintable(r.snapshot, note) }); }
        catch (e) { toast({ tone: 'error', title: 'Không mở được phiên bản', text: errText(e) }); } finally { setBusy(0); }
    };
    const restore = async (v: VersionRow) => {
        const c = await confirm({ title: `Khôi phục phiên bản ${v.version_no}?`, text: 'Nội dung hiện tại sẽ được lưu thành một phiên bản mới trước khi thay bằng nội dung cũ, nên bạn vẫn có thể quay lại.', confirmLabel: 'Khôi phục', tone: 'primary' });
        if (!c.ok) return;
        if (!(await beforeRestore())) return;
        setBusy(v.version_no);
        try { const r = await api.restoreVersion(note.id, v.version_no); replaceNote(r.data); setView(null); toast({ tone: 'success', title: r.message ?? 'Đã khôi phục' }); }
        catch (e) { toast({ tone: 'error', title: 'Chưa khôi phục được', text: errText(e) }); } finally { setBusy(0); }
    };

    if (note.versions.length === 0) return <Empty icon="history" title="Chưa có phiên bản" text="Mỗi lần bấm Lưu, hệ thống ghi lại một phiên bản để bạn có thể xem và khôi phục." />;
    return (
        <div className="gn-pn">
            <p className="gn-mu">Tự động lưu nháp không tạo phiên bản. Phiên bản chỉ được ghi khi bạn bấm Lưu, nộp hoặc khôi phục (giữ 30 bản gần nhất).</p>
            <ol className="gn-vers">
                {note.versions.map((v) => (
                    <li key={v.version_no} className={cx(v.version_no === note.version && 'cur')}>
                        <span className="gn-ver-no">v{v.version_no}</span>
                        <div><b>{v.change_note || 'Lưu giáo án'}</b><em>{v.created_by_name} · {fmtDateTime(v.created_at)}</em></div>
                        <span className="gn-ver-act">
                            <button className="gn-ic-btn" onClick={() => open(v)} disabled={busy === v.version_no} title="Xem phiên bản"><Icon n="eye" s={16} /></button>
                            {!ro && v.version_no !== note.version && <button className="gn-ic-btn" onClick={() => restore(v)} disabled={busy === v.version_no} title="Khôi phục"><Icon n="undo" s={16} /></button>}
                        </span>
                    </li>
                ))}
            </ol>
            {view && (
                <Modal wide title={`Phiên bản ${view.v.version_no}`} sub={`${view.v.created_by_name ?? ''} · ${fmtDateTime(view.v.created_at)}`} onClose={() => setView(null)}
                       foot={<>{!ro && view.v.version_no !== note.version && <Btn kind="primary" icon="undo" onClick={() => restore(view.v)}>Khôi phục phiên bản này</Btn>}<Btn onClick={() => setView(null)}>Đóng</Btn></>}>
                    <NotePreview n={view.p} />
                </Modal>
            )}
        </div>
    );
}

/* ===================== NHẬT KÝ & TRAO ĐỔI ===================== */
export function TimelinePanel({ note, replaceNote }: Common) {
    const { toast } = useFeedback();
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const can = note.access === 'owner' || note.access === 'reviewer';
    const send = async () => {
        if (!text.trim()) return;
        setBusy(true);
        try { const r = await api.comment(note.id, text.trim()); replaceNote({ ...r.data }); setText(''); }
        catch (e) { toast({ tone: 'error', title: 'Chưa gửi được', text: errText(e) }); } finally { setBusy(false); }
    };
    return (
        <div className="gn-pn">
            {can && (
                <div className="gn-cmt">
                    <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Trao đổi với tổ trưởng / ghi chú cho giáo án…" maxLength={500}
                              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); }} />
                    <Btn kind="primary" size="sm" icon="send" busy={busy} disabled={!text.trim()} onClick={send}>Gửi</Btn>
                </div>
            )}
            <ol className="gn-tl">
                {note.events.map((e) => (
                    <li key={e.id} className={`ac-${e.action}`}>
                        <i />
                        <div>
                            <p><b>{e.actor_name}</b> {ACTION_LABEL[e.action] ?? e.action}</p>
                            {e.note && <blockquote>{e.note}</blockquote>}
                            <time>{ago(e.created_at)} · {fmtDateTime(e.created_at)}</time>
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    );
}