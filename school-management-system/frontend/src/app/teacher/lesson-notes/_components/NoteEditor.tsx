'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, payload } from '../_lib/api';
import { blankActivity, completeness, fromDetail, totalMinutes } from '../_lib/draft';
import { downloadWord, printNote, Printable } from '../_lib/export';
import { ApiError } from '../_lib/http';
import { Activity, ActKind, Draft, KIND_LABEL, Meta, NoteDetail, reviewerLabel } from '../_lib/types';
import ActivityCard, { AutoTA } from './ActivityCard';
import { ClassesPanel, FilesPanel, InfoPanel, TimelinePanel, VersionsPanel } from './EditorPanels';
import { useFeedback } from './feedback';
import NotePreview from './NotePreview';
import { Btn, cx, Field, Icon, IconName, Portal, Ring, Skeleton, Spinner, StatusBadge, ago } from './ui';

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';
type Tab = 'info' | 'classes' | 'files' | 'versions' | 'timeline';

const errText = (e: unknown) => (e instanceof ApiError ? e.message : 'Có lỗi không xác định. Vui lòng thử lại.');
const SECTIONS: { id: string; label: string; icon: IconName }[] = [
    { id: 'sec-info', label: 'Thông tin chung', icon: 'book' },
    { id: 'sec-obj', label: 'Mục tiêu bài học', icon: 'target' },
    { id: 'sec-equip', label: 'Thiết bị & học liệu', icon: 'layers' },
    { id: 'sec-acts', label: 'Tiến trình dạy học', icon: 'list' },
    { id: 'sec-assess', label: 'Kiểm tra, đánh giá', icon: 'check' },
    { id: 'sec-home', label: 'Hướng dẫn về nhà', icon: 'home' },
    { id: 'sec-reflect', label: 'Rút kinh nghiệm', icon: 'comment' },
];

interface Props { id: number; meta: Meta; onExit: (changed: boolean) => void; onSwitch: (id: number) => void }

export default function NoteEditor({ id, meta, onExit, onSwitch }: Props) {
    const { toast, confirm } = useFeedback();
    const [note, setNote] = useState<NoteDetail | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [loadErr, setLoadErr] = useState('');
    const [save, setSave] = useState<SaveState>('idle');
    const [savedAt, setSavedAt] = useState<string>('');
    const [tab, setTab] = useState<Tab>('info');
    const [preview, setPreview] = useState(false);
    const [openActs, setOpenActs] = useState<Set<string>>(new Set());
    const [busy, setBusy] = useState('');
    const [menu, setMenu] = useState<'' | 'export' | 'add'>('');
    const [panelOpen, setPanelOpen] = useState(false);
    const [active, setActive] = useState('sec-info');

    const draftRef = useRef<Draft | null>(null);
    const noteRef = useRef<NoteDetail | null>(null);
    const dirtyRef = useRef(false);
    const savingRef = useRef(false);
    const queuedRef = useRef<{ manual: boolean; note?: string } | null>(null);
    const changedRef = useRef(false);
    const mainRef = useRef<HTMLDivElement>(null);
    draftRef.current = draft;
    noteRef.current = note;

    const ro = !note?.can_edit;

    /* ---------- tải dữ liệu ---------- */
    const hydrate = useCallback((n: NoteDetail) => {
        const d = fromDetail(n);
        setNote(n);
        setDraft(d);
        draftRef.current = d;
        dirtyRef.current = false;
        setSave('idle');
        setOpenActs(new Set(d.activities.slice(0, 1).map((a) => a.uid)));
    }, []);

    useEffect(() => {
        let alive = true;
        api.detail(id).then((n) => { if (alive) hydrate(n); }).catch((e) => alive && setLoadErr(errText(e)));
        return () => { alive = false; };
    }, [id, hydrate]);

    /* ---------- chỉnh sửa & lưu ---------- */
    const markDirty = () => { dirtyRef.current = true; setSave((s) => (s === 'saving' ? s : 'dirty')); };
    const set = (p: Partial<Draft>) => { setDraft((d) => (d ? { ...d, ...p } : d)); markDirty(); };
    const setActs = (fn: (a: Activity[]) => Activity[]) => { setDraft((d) => (d ? { ...d, activities: fn(d.activities) } : d)); markDirty(); };

    const doSave = useCallback(async (manual: boolean, changeNote?: string): Promise<boolean> => {
        const d = draftRef.current;
        const n = noteRef.current;
        if (!d || !n || !n.can_edit) return true;
        if (savingRef.current) { queuedRef.current = { manual: manual || !!queuedRef.current?.manual, note: changeNote }; return false; }
        if (d.title.trim().length === 0) {
            if (manual) toast({ tone: 'warn', title: 'Chưa có tên bài dạy', text: 'Hãy nhập tên bài dạy trước khi lưu.' });
            return false;
        }
        savingRef.current = true;
        dirtyRef.current = false;
        setSave('saving');
        try {
            const r = await api.save(n.id, payload(d), !manual, changeNote);
            changedRef.current = true;
            setNote((cur) => (cur ? { ...cur, version: r.data.version, completeness: r.data.completeness, updated_at: r.data.updated_at } : cur));
            setSavedAt(new Date().toTimeString().slice(0, 5));
            setSave(dirtyRef.current ? 'dirty' : 'saved');
            if (manual) toast({ tone: 'success', title: 'Đã lưu giáo án', text: `Phiên bản ${r.data.version} · hoàn thiện ${r.data.completeness}%` });
            return true;
        } catch (e) {
            dirtyRef.current = true;
            setSave('error');
            toast({ tone: 'error', title: manual ? 'Chưa lưu được giáo án' : 'Tự động lưu thất bại', text: errText(e) });
            return false;
        } finally {
            savingRef.current = false;
            const q = queuedRef.current;
            queuedRef.current = null;
            if (q) void doSave(q.manual, q.note);
        }
    }, [toast]);

    // Tự động lưu nháp 1,6 giây sau lần gõ cuối.
    useEffect(() => {
        if (save !== 'dirty' || ro) return;
        const t = setTimeout(() => { void doSave(false); }, 1600);
        return () => clearTimeout(t);
    }, [draft, save, ro, doSave]);

    // Ctrl/Cmd + S và cảnh báo khi đóng tab lúc chưa lưu.
    useEffect(() => {
        const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void doSave(true); } };
        const unload = (e: BeforeUnloadEvent) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ''; } };
        window.addEventListener('keydown', key);
        window.addEventListener('beforeunload', unload);
        return () => { window.removeEventListener('keydown', key); window.removeEventListener('beforeunload', unload); };
    }, [doSave]);

    // Khóa cuộn trang nền khi đang ở chế độ toàn màn hình.
    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = prev; };
    }, []);

    // Đánh dấu mục đang xem ở thanh bên trái.
    useEffect(() => {
        const root = mainRef.current;
        if (!root || !draft || preview) return;
        const els = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean) as HTMLElement[];
        const io = new IntersectionObserver((es) => {
            const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (vis) setActive(vis.target.id);
        }, { root, rootMargin: '-10% 0px -70% 0px' });
        els.forEach((el) => io.observe(el));
        return () => io.disconnect();
    }, [draft === null, preview]); // eslint-disable-line react-hooks/exhaustive-deps

    const exit = async () => {
        if (dirtyRef.current && !ro) {
            const ok = await doSave(false);
            if (!ok) {
                const c = await confirm({ title: 'Còn thay đổi chưa lưu', text: 'Không lưu được các thay đổi gần nhất. Thoát bây giờ sẽ mất phần chưa lưu.', confirmLabel: 'Thoát, bỏ thay đổi', tone: 'danger' });
                if (!c.ok) return;
            }
        }
        onExit(changedRef.current);
    };

    const go = (sid: string) => {
        setPreview(false);
        setTimeout(() => document.getElementById(sid)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
    };

    /* ---------- thao tác quy trình ---------- */
    const replaceNote = (n: NoteDetail) => {
        changedRef.current = true;
        if (noteRef.current && n.version !== noteRef.current.version) hydrate(n); else setNote(n);
    };
    const patchNote = (p: Partial<NoteDetail>) => { changedRef.current = true; setNote((cur) => (cur ? { ...cur, ...p } : cur)); };

    const submit = async () => {
        if (!note || !draft) return;
        const sc = completeness(draft).score;
        const c = await confirm({
            title: 'Nộp giáo án để duyệt?',
            text: sc < 60
                ? `Giáo án mới hoàn thiện ${sc}%. Cần đạt tối thiểu 60% và có mục tiêu kiến thức, thiết bị, nội dung hoạt động mới nộp được.`
                : 'Sau khi nộp, bạn không sửa được cho đến khi tổ trưởng trả lại hoặc bạn chủ động mở lại giáo án.',
            confirmLabel: 'Nộp giáo án', tone: 'primary',
        });
        if (!c.ok) return;
        setBusy('submit');
        try {
            if (dirtyRef.current || savingRef.current) { const ok = await doSave(true, 'Nộp giáo án'); if (!ok) return; }
            const r = await api.submit(note.id);
            changedRef.current = true;
            setNote(r.data);
            toast({ tone: 'success', title: 'Đã nộp giáo án', text: 'Tổ trưởng chuyên môn sẽ nhận được giáo án của bạn để duyệt.' });
        } catch (e) { toast({ tone: 'error', title: 'Chưa nộp được giáo án', text: errText(e) }); } finally { setBusy(''); }
    };

    const reopen = async () => {
        if (!note) return;
        const c = await confirm({
            title: 'Mở lại giáo án để chỉnh sửa?',
            text: note.status === 'approved' ? 'Giáo án sẽ trở về bản nháp, riêng tư và cần được nộp duyệt lại.' : 'Giáo án sẽ được rút khỏi hàng chờ duyệt và trở về bản nháp.',
            confirmLabel: 'Mở lại', tone: 'primary', input: { label: 'Lý do (không bắt buộc)', placeholder: 'Ví dụ: bổ sung phiếu học tập' },
        });
        if (!c.ok) return;
        setBusy('reopen');
        try { const r = await api.reopen(note.id, c.value || undefined); changedRef.current = true; hydrate(r.data); toast({ tone: 'success', title: 'Giáo án đã mở để chỉnh sửa' }); }
        catch (e) { toast({ tone: 'error', title: 'Chưa mở lại được', text: errText(e) }); } finally { setBusy(''); }
    };

    const cloneIt = async () => {
        if (!note) return;
        if (dirtyRef.current && !ro) await doSave(false);
        setBusy('clone');
        try { const r = await api.clone(note.id); changedRef.current = true; toast({ tone: 'success', title: 'Đã nhân bản giáo án', text: 'Đang mở bản sao để bạn chỉnh sửa.' }); onSwitch(r.data.id); }
        catch (e) { toast({ tone: 'error', title: 'Chưa nhân bản được', text: errText(e) }); } finally { setBusy(''); }
    };

    const saveReflection = async () => {
        if (!note || !draft) return;
        setBusy('reflect');
        try { const r = await api.taught(note.id, note.is_taught, note.taught_at ?? undefined, draft.reflection); changedRef.current = true; setNote(r.data); toast({ tone: 'success', title: 'Đã lưu rút kinh nghiệm' }); }
        catch (e) { toast({ tone: 'error', title: 'Chưa lưu được', text: errText(e) }); } finally { setBusy(''); }
    };

    /* ---------- dữ liệu dẫn xuất ---------- */
    const comp = useMemo(() => (draft ? completeness(draft) : { score: 0, items: [] }), [draft]);
    const minutes = draft ? totalMinutes(draft) : 0;
    const budget = (draft?.periods ?? 1) * 45;
    const printable: Printable | null = useMemo(() => (draft && note ? {
        code: note.code, title: draft.title, subject: meta.subjects.find((s) => s.id === draft.subject_id)?.name ?? note.subject, grade: draft.grade, semester: draft.semester,
        week_no: draft.week_no, periods: draft.periods, owner_name: note.owner_name, unit_name: draft.unit_name, planned_date: draft.planned_date || null, lesson_no: draft.lesson_no,
        obj_knowledge: draft.obj_knowledge, obj_competence: draft.obj_competence, obj_quality: draft.obj_quality, equipment: draft.equipment, assessment: draft.assessment,
        homework: draft.homework, reflection: draft.reflection, activities: draft.activities, classes: draft.classes,
    } : null), [draft, note, meta.subjects]);

    const moveAct = (i: number, dir: -1 | 1) => setActs((a) => { const b = [...a]; const j = i + dir; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });
    const addAct = (k: ActKind) => {
        const a = blankActivity(k);
        setActs((l) => [...l, a]);
        setOpenActs((s) => new Set(s).add(a.uid));
        setMenu('');
        setTimeout(() => document.getElementById(`act-${a.uid}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    };
    const toggleAct = (u: string) => setOpenActs((s) => { const n = new Set(s); if (n.has(u)) n.delete(u); else n.add(u); return n; });
    const delAct = async (a: Activity, i: number) => {
        const filled = [a.goal, a.content, a.teacher_action, a.student_action, a.product].some((s) => s.trim());
        if (filled) { const c = await confirm({ title: 'Xóa hoạt động này?', text: `“${a.title}” đã có nội dung và sẽ bị xóa khỏi giáo án.`, confirmLabel: 'Xóa hoạt động', tone: 'danger' }); if (!c.ok) return; }
        setActs((l) => l.filter((_, k) => k !== i));
    };

    /* ---------- hiển thị ---------- */
    if (loadErr) {
        return (
            <Portal><div className="gn-ed"><div className="gn-ed-fail">
                <span className="gn-empty-ic"><Icon n="alert" s={28} /></span>
                <h3>Không mở được giáo án</h3><p>{loadErr}</p>
                <Btn kind="primary" onClick={() => onExit(false)}>Quay lại danh sách</Btn>
            </div></div></Portal>
        );
    }
    if (!note || !draft) {
        return <Portal><div className="gn-ed"><div className="gn-ed-load"><Spinner s={26} /><p>Đang mở giáo án…</p><Skeleton rows={3} h={60} /></div></div></Portal>;
    }

    const saveLabel = save === 'saving' ? 'Đang lưu…' : save === 'error' ? 'Lưu thất bại' : save === 'dirty' ? 'Chưa lưu' : save === 'saved' ? `Đã lưu ${savedAt}` : `Cập nhật ${ago(note.updated_at)}`;
    const subjectColor = meta.subjects.find((s) => s.id === draft.subject_id)?.color;

    return (
        <Portal>
            <div className="gn-ed" onClick={() => menu && setMenu('')}>
                {/* ---------- thanh trên ---------- */}
                <header className="gn-ed-top">
                    <button className="gn-ed-back" onClick={exit} aria-label="Thoát trình soạn thảo"><Icon n="chevL" s={20} /><span>Giáo án</span></button>
                    <div className="gn-ed-titlewrap">
                        <input className="gn-ed-title" value={draft.title} disabled={ro} onChange={(e) => set({ title: e.target.value })} placeholder="Tên bài dạy" aria-label="Tên bài dạy" maxLength={200} />
                        <div className="gn-ed-meta"><code>{note.code}</code><StatusBadge s={note.status} />
                            <span className={cx('gn-save', save)}>{save === 'saving' ? <Spinner s={12} /> : <i />}{saveLabel}</span></div>
                    </div>
                    <div className="gn-ed-actions">
                        <button className="gn-pnl-toggle" onClick={() => setPanelOpen((v) => !v)} aria-label="Bảng thông tin"><Icon n="layers" s={18} /></button>
                        <Btn icon={preview ? 'edit' : 'eye'} onClick={() => setPreview((v) => !v)}>{preview ? 'Quay lại soạn' : 'Xem trước'}</Btn>
                        <div className="gn-menu-wrap" onClick={(e) => e.stopPropagation()}>
                            <Btn icon="download" onClick={() => setMenu(menu === 'export' ? '' : 'export')}>Xuất</Btn>
                            {menu === 'export' && printable && (
                                <div className="gn-menu">
                                    <button onClick={() => { downloadWord(printable); setMenu(''); toast({ tone: 'success', title: 'Đang tải tệp Word (.docx)', text: 'Mở bằng Microsoft Word, WPS Office hoặc Google Docs.' }); }}><Icon n="file" s={16} />Tải về Word (.docx)</button>
                                    <button onClick={() => { setMenu(''); if (!printNote(printable)) toast({ tone: 'warn', title: 'Trình duyệt chặn cửa sổ in', text: 'Hãy cho phép cửa sổ bật lên cho trang này rồi thử lại.' }); }}><Icon n="print" s={16} />In / Lưu PDF</button>
                                </div>
                            )}
                        </div>
                        {note.can_edit && <>
                            <Btn icon="save" busy={save === 'saving'} onClick={() => doSave(true)}>Lưu</Btn>
                            <Btn kind="primary" icon="send" busy={busy === 'submit'} onClick={submit}>Nộp duyệt</Btn>
                        </>}
                        {!note.can_edit && note.access === 'owner' && ['submitted', 'approved'].includes(note.status) && <Btn kind="primary" icon="edit" busy={busy === 'reopen'} onClick={reopen}>Mở lại để sửa</Btn>}
                        {note.access !== 'owner' && <Btn kind="primary" icon="copy" busy={busy === 'clone'} onClick={cloneIt}>Nhân bản về kho của tôi</Btn>}
                    </div>
                </header>

                <div className="gn-ed-body">
                    {/* ---------- thanh trái: dàn ý & mức hoàn thiện ---------- */}
                    <nav className="gn-ed-rail" aria-label="Dàn ý giáo án">
                        <div className="gn-rail-score">
                            <Ring value={comp.score} size={64} stroke={7} />
                            <div><b>Mức hoàn thiện</b><span>{comp.score >= 60 ? 'Đủ điều kiện nộp duyệt' : 'Cần đạt tối thiểu 60% để nộp'}</span></div>
                        </div>
                        <ul className="gn-rail-nav">
                            {SECTIONS.map((s) => (
                                <li key={s.id}><button className={cx(active === s.id && !preview && 'on')} onClick={() => go(s.id)}><Icon n={s.icon} s={16} />{s.label}
                                    {s.id === 'sec-acts' && <em>{draft.activities.length}</em>}</button></li>
                            ))}
                        </ul>
                        <div className={cx('gn-rail-time', minutes > budget ? 'over' : minutes < budget ? 'under' : 'ok')}>
                            <div className="gn-rail-time-h"><Icon n="clock" s={15} /><b>{minutes}/{budget} phút</b></div>
                            <div className="gn-bar"><i style={{ width: `${Math.min(100, (minutes / budget) * 100)}%` }} /></div>
                            <span>{minutes > budget ? `Vượt ${minutes - budget} phút so với ${draft.periods} tiết` : minutes < budget ? `Còn thiếu ${budget - minutes} phút` : 'Đủ thời lượng tiết dạy'}</span>
                        </div>
                        <details className="gn-rail-check" open={comp.score < 100}>
                            <summary>Danh sách kiểm tra</summary>
                            <ul>{comp.items.map((it) => <li key={it.label} className={it.ok ? 'ok' : ''}><Icon n={it.ok ? 'check' : 'x'} s={13} />{it.label}</li>)}</ul>
                        </details>
                    </nav>

                    {/* ---------- trang soạn ---------- */}
                    <main className="gn-ed-main" ref={mainRef}>
                        {!note.can_edit && (
                            <div className={cx('gn-banner', note.status === 'returned' ? 'warn' : 'info')}>
                                <Icon n={note.access !== 'owner' ? 'eye' : 'lock'} s={18} />
                                <p>{note.access !== 'owner' ? `Bạn đang xem giáo án của ${note.owner_name}. Hãy nhân bản về kho của mình để chỉnh sửa.`
                                    : note.status === 'submitted' ? 'Giáo án đang chờ tổ trưởng duyệt nên tạm khóa chỉnh sửa. Bạn có thể mở lại để sửa.'
                                        : 'Giáo án đã được duyệt và đang khóa chỉnh sửa. Mở lại giáo án nếu cần sửa nội dung (sẽ phải nộp duyệt lại).'}</p>
                            </div>
                        )}
                        {note.can_edit && note.status === 'returned' && note.review_note && (
                            <div className="gn-banner warn"><Icon n="alert" s={18} /><p><b>{reviewerLabel(note.reviewer_role, note.reviewer_name)} yêu cầu chỉnh sửa:</b> {note.review_note}</p></div>
                        )}

                        {preview && printable ? (
                            <div className="gn-sheet"><NotePreview n={printable} /></div>
                        ) : (
                            <div className="gn-sheet gn-form">
                                <section id="sec-info" className="gn-sec">
                                    <h3><Icon n="book" s={18} />Thông tin chung</h3>
                                    <div className="gn-grid">
                                        <Field label="Môn học">
                                            <select value={draft.subject_id} disabled={ro} onChange={(e) => set({ subject_id: Number(e.target.value), classes: [] })}>
                                                {meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                            </select>
                                        </Field>
                                        <Field label="Khối">
                                            <select value={draft.grade} disabled={ro} onChange={(e) => set({ grade: Number(e.target.value) })}>{meta.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                                        </Field>
                                        <Field label="Học kỳ">
                                            <select value={draft.semester} disabled={ro} onChange={(e) => set({ semester: Number(e.target.value) })}>{meta.semesters.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
                                        </Field>
                                        <Field label="Tuần học">
                                            <input type="number" min={1} max={40} value={draft.week_no} disabled={ro} onChange={(e) => set({ week_no: Math.max(1, Math.min(40, Number(e.target.value) || 1)) })} />
                                        </Field>
                                        <Field label="Tiết theo PPCT" hint="Số thứ tự tiết trong phân phối chương trình">
                                            <input inputMode="numeric" value={draft.lesson_no} disabled={ro} onChange={(e) => set({ lesson_no: e.target.value.replace(/\D/g, '').slice(0, 3) })} placeholder="Ví dụ: 24" />
                                        </Field>
                                        <Field label="Số tiết">
                                            <select value={draft.periods} disabled={ro} onChange={(e) => set({ periods: Number(e.target.value) })}>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{p} tiết ({p * 45} phút)</option>)}</select>
                                        </Field>
                                        <Field label="Ngày dạy dự kiến">
                                            <input type="date" value={draft.planned_date} disabled={ro} onChange={(e) => set({ planned_date: e.target.value })} />
                                        </Field>
                                        <Field label="Từ khóa" hint="Cách nhau bằng dấu phẩy">
                                            <input value={draft.tags} disabled={ro} maxLength={255} onChange={(e) => set({ tags: e.target.value })} placeholder="đạo hàm, ứng dụng" />
                                        </Field>
                                        <Field label="Chủ đề / chương" wide>
                                            <input value={draft.unit_name} disabled={ro} maxLength={200} onChange={(e) => set({ unit_name: e.target.value })} placeholder="Ví dụ: Chương III – Hàm số mũ và logarit" />
                                        </Field>
                                    </div>
                                </section>

                                <section id="sec-obj" className="gn-sec">
                                    <h3><Icon n="target" s={18} />Mục tiêu bài học</h3>
                                    <Field label="1. Về kiến thức" wide><AutoTA value={draft.obj_knowledge} disabled={ro} rows={3} onChange={(v) => set({ obj_knowledge: v })} placeholder="Học sinh nêu được, trình bày được, phân biệt được…" /></Field>
                                    <Field label="2. Về năng lực" wide><AutoTA value={draft.obj_competence} disabled={ro} rows={3} onChange={(v) => set({ obj_competence: v })} placeholder="Năng lực chung và năng lực đặc thù của môn học" /></Field>
                                    <Field label="3. Về phẩm chất" wide><AutoTA value={draft.obj_quality} disabled={ro} rows={2} onChange={(v) => set({ obj_quality: v })} placeholder="Chăm chỉ, trung thực, trách nhiệm…" /></Field>
                                </section>

                                <section id="sec-equip" className="gn-sec">
                                    <h3><Icon n="layers" s={18} />Thiết bị dạy học và học liệu</h3>
                                    <Field label="Giáo viên và học sinh chuẩn bị" wide><AutoTA value={draft.equipment} disabled={ro} rows={3} onChange={(v) => set({ equipment: v })} placeholder="Máy chiếu, phiếu học tập, dụng cụ thí nghiệm, SGK…" /></Field>
                                </section>

                                <section id="sec-acts" className="gn-sec">
                                    <div className="gn-sec-h">
                                        <h3><Icon n="list" s={18} />Tiến trình dạy học <em>{draft.activities.length} hoạt động · {minutes} phút</em></h3>
                                        <div className="gn-sec-tools">
                                            <Btn size="sm" onClick={() => setOpenActs(new Set(draft.activities.map((a) => a.uid)))}>Mở tất cả</Btn>
                                            <Btn size="sm" onClick={() => setOpenActs(new Set())}>Thu gọn</Btn>
                                        </div>
                                    </div>
                                    {draft.activities.length === 0 && <p className="gn-pv-empty">Chưa có hoạt động nào. Thêm hoạt động đầu tiên bên dưới.</p>}
                                    <div className="gn-acts">
                                        {draft.activities.map((a, i) => (
                                            <ActivityCard key={a.uid} a={a} index={i} count={draft.activities.length} ro={ro} open={openActs.has(a.uid)}
                                                          onToggle={() => toggleAct(a.uid)} onChange={(p) => setActs((l) => l.map((x) => (x.uid === a.uid ? { ...x, ...p } : x)))}
                                                          onMove={(dir) => moveAct(i, dir)} onDup={() => { const c = { ...a, uid: blankActivity().uid, title: `${a.title} (bản sao)` }; setActs((l) => { const b = [...l]; b.splice(i + 1, 0, c); return b; }); setOpenActs((s) => new Set(s).add(c.uid)); }}
                                                          onDelete={() => delAct(a, i)} />
                                        ))}
                                    </div>
                                    {!ro && (
                                        <div className="gn-menu-wrap gn-addact" onClick={(e) => e.stopPropagation()}>
                                            <Btn kind="soft" icon="plus" onClick={() => setMenu(menu === 'add' ? '' : 'add')}>Thêm hoạt động</Btn>
                                            {menu === 'add' && (
                                                <div className="gn-menu up">
                                                    {(Object.keys(KIND_LABEL) as ActKind[]).map((k) => <button key={k} onClick={() => addAct(k)}><i className={`kd k-${k}`} />{KIND_LABEL[k]}</button>)}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </section>

                                <section id="sec-assess" className="gn-sec">
                                    <h3><Icon n="check" s={18} />Kiểm tra, đánh giá</h3>
                                    <Field label="Hình thức và công cụ đánh giá" wide><AutoTA value={draft.assessment} disabled={ro} rows={3} onChange={(v) => set({ assessment: v })} placeholder="Quan sát, hỏi đáp, phiếu học tập, rubric, bài kiểm tra ngắn…" /></Field>
                                </section>

                                <section id="sec-home" className="gn-sec">
                                    <h3><Icon n="home" s={18} />Hướng dẫn về nhà</h3>
                                    <Field label="Nhiệm vụ cho học sinh" wide><AutoTA value={draft.homework} disabled={ro} rows={2} onChange={(v) => set({ homework: v })} placeholder="Bài tập vận dụng, nội dung chuẩn bị cho tiết sau…" /></Field>
                                </section>

                                <section id="sec-reflect" className="gn-sec">
                                    <h3><Icon n="comment" s={18} />Rút kinh nghiệm sau tiết dạy</h3>
                                    <Field label="Điều làm tốt, điều cần điều chỉnh" wide hint={ro ? 'Mục này luôn ghi được, kể cả khi giáo án đã khóa.' : undefined}>
                                        <AutoTA value={draft.reflection} disabled={note.access !== 'owner'} rows={3} onChange={(v) => { setDraft((d) => (d ? { ...d, reflection: v } : d)); if (!ro) markDirty(); }} placeholder="Ghi lại sau khi dạy để cải tiến giáo án cho lần sau." />
                                    </Field>
                                    {ro && note.access === 'owner' && <Btn icon="save" busy={busy === 'reflect'} onClick={saveReflection}>Lưu rút kinh nghiệm</Btn>}
                                </section>
                            </div>
                        )}
                    </main>

                    {/* ---------- bảng bên phải ---------- */}
                    <aside className={cx('gn-ed-side', panelOpen && 'open')}>
                        <div className="gn-tabs" role="tablist">
                            {([['info', 'Trạng thái', 'flag'], ['classes', 'Lớp', 'school'], ['files', 'Tệp', 'file'], ['versions', 'Phiên bản', 'history'], ['timeline', 'Nhật ký', 'comment']] as [Tab, string, IconName][]).map(([k, label, ic]) => (
                                <button key={k} role="tab" aria-selected={tab === k} className={cx(tab === k && 'on')} onClick={() => setTab(k)} title={label}>
                                    <Icon n={ic} s={16} /><span>{label}</span>
                                    {k === 'files' && note.attachments.length > 0 && <em>{note.attachments.length}</em>}
                                    {k === 'classes' && draft.classes.length > 0 && <em>{draft.classes.length}</em>}
                                </button>
                            ))}
                        </div>
                        <div className="gn-side-body">
                            {tab === 'info' && <InfoPanel note={note} patchNote={patchNote} replaceNote={replaceNote} onClone={cloneIt} />}
                            {tab === 'classes' && <ClassesPanel draft={draft} set={set} meta={meta} ro={ro} noteId={note.id} />}
                            {tab === 'files' && <FilesPanel note={note} patchNote={patchNote} ro={ro || note.access !== 'owner'} maxMb={meta.limits.upload_mb} />}
                            {tab === 'versions' && <VersionsPanel note={note} patchNote={patchNote} replaceNote={replaceNote} ro={ro} beforeRestore={async () => { if (dirtyRef.current) return doSave(false); return true; }} />}
                            {tab === 'timeline' && <TimelinePanel note={note} patchNote={patchNote} replaceNote={replaceNote} />}
                        </div>
                        <button className="gn-side-close" onClick={() => setPanelOpen(false)}><Icon n="x" s={16} />Đóng bảng</button>
                    </aside>
                </div>
                {subjectColor && <style>{`.gn-ed{--subj:${/^#[0-9a-fA-F]{3,8}$/.test(subjectColor) ? subjectColor : 'var(--teal)'}}`}</style>}
            </div>
        </Portal>
    );
}