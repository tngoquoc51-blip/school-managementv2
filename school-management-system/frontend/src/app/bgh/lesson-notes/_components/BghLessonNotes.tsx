'use client';

import { useCallback, useEffect, useState } from 'react';
import { bghApi } from '@/app/teacher/lesson-notes/_lib/api';
import { downloadWord, printNote } from '@/app/teacher/lesson-notes/_lib/export';
import { ApiError } from '@/app/teacher/lesson-notes/_lib/http';
import { ACTION_LABEL, BghMeta, BghOverview, ListMeta, NoteDetail, NoteRow, reviewerLabel } from '@/app/teacher/lesson-notes/_lib/types';
import { FeedbackProvider, useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import FileLink from '@/app/teacher/lesson-notes/_components/FileLink';
import NoteCard from '@/app/teacher/lesson-notes/_components/NoteCard';
import NotePreview from '@/app/teacher/lesson-notes/_components/NotePreview';
import { ago, Btn, Drawer, Empty, Icon, Skeleton, StatusBadge, useDebounced } from '@/app/teacher/lesson-notes/_components/ui';

const errMsg = (e: unknown, fb: string) => (e instanceof ApiError ? e.message : fb);

function Drawer2({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
    const { toast, confirm } = useFeedback();
    const [n, setN] = useState<NoteDetail | null>(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState('');
    const [text, setText] = useState('');
    useEffect(() => { bghApi.detail(id).then(setN).catch((e) => setErr(errMsg(e, 'Không mở được giáo án.'))); }, [id]);

    const decide = async (decision: 'approve' | 'return') => {
        if (!n) return;
        const c = await confirm(decision === 'approve'
            ? { title: 'Duyệt giáo án này?', text: `Giáo án “${n.title}” của ${n.owner_name} sẽ chuyển sang Đã duyệt và giáo viên nhận được thông báo.`, confirmLabel: 'Duyệt giáo án', tone: 'primary', input: { label: 'Nhận xét (không bắt buộc)', placeholder: 'Ví dụ: Đạt yêu cầu.' } }
            : { title: 'Trả lại giáo án để chỉnh sửa', text: 'Giáo viên sẽ nhận được góp ý của Ban giám hiệu và sửa lại trước khi nộp lần nữa.', confirmLabel: 'Trả lại giáo án', tone: 'danger', input: { label: 'Nội dung cần chỉnh sửa', placeholder: 'Nêu cụ thể mục cần sửa…', required: true } });
        if (!c.ok) return;
        setBusy(decision);
        try { const r = await bghApi.decide(n.id, decision, c.value || undefined); setN(r.data); toast({ tone: 'success', title: r.message ?? 'Đã xử lý' }); onDone(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa xử lý được', text: errMsg(e, 'Vui lòng thử lại.') }); } finally { setBusy(''); }
    };
    const send = async () => {
        if (!n || !text.trim()) return;
        setBusy('cmt');
        try { const r = await bghApi.comment(n.id, text.trim()); setN(r.data); setText(''); toast({ tone: 'success', title: 'Đã gửi góp ý cho giáo viên' }); }
        catch (e) { toast({ tone: 'error', title: 'Chưa gửi được', text: errMsg(e, 'Vui lòng thử lại.') }); } finally { setBusy(''); }
    };

    return (
        <Drawer title={n?.title ?? 'Giáo án'} sub={n ? <>{n.subject} · Khối {n.grade} · Tuần {n.week_no} · GV {n.owner_name}</> : undefined} onClose={onClose}
                actions={n && <><Btn size="sm" icon="download" onClick={() => downloadWord(n)}>Word</Btn><Btn size="sm" icon="print" onClick={() => { if (!printNote(n)) toast({ tone: 'warn', title: 'Trình duyệt chặn cửa sổ in' }); }}>In</Btn></>}
                foot={n?.can_review ? <>
                    <Btn kind="danger" icon="undo" busy={busy === 'return'} onClick={() => decide('return')}>Trả lại</Btn>
                    {n.status === 'submitted' && <Btn kind="primary" icon="check" busy={busy === 'approve'} onClick={() => decide('approve')}>Duyệt giáo án</Btn>}
                </> : undefined}>
            {err ? <Empty icon="alert" title="Không mở được giáo án" text={err} /> : !n ? <Skeleton rows={4} h={80} /> : (
                <>
                    <div className="gn-drawer-meta"><StatusBadge s={n.status} /><span className="gn-mu">Hoàn thiện {n.completeness}% · {n.act_count} hoạt động{n.file_count ? ` · ${n.file_count} tệp` : ''}</span></div>
                    {n.review_note && <div className={`gn-callout ${n.status === 'returned' ? 'warn' : 'ok'}`}><Icon n={n.status === 'returned' ? 'alert' : 'check'} s={16} /><p><b>{reviewerLabel(n.reviewer_role, n.reviewer_name)}:</b> {n.review_note}</p></div>}
                    <NotePreview n={n} />
                    {n.attachments.length > 0 && <section className="gn-pv-files"><h4>Tệp đính kèm</h4><ul className="gn-files">{n.attachments.map((a) => (
                        <li key={a.id}><span className="gn-file-ic"><Icon n={a.kind === 'link' ? 'link' : 'file'} s={18} /></span><FileLink a={a} scope="bgh" /></li>))}</ul></section>}
                    <section className="gn-pv-files"><h4>Góp ý cho giáo viên</h4>
                        <div className="gn-cmt"><textarea rows={2} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} placeholder="Góp ý gửi thẳng tới giáo viên (kèm thông báo)…" />
                            <Btn kind="primary" size="sm" icon="send" busy={busy === 'cmt'} disabled={!text.trim()} onClick={send}>Gửi góp ý</Btn></div></section>
                    <section className="gn-pv-files"><h4>Nhật ký</h4><ol className="gn-tl compact">{n.events.slice(0, 12).map((e) => (
                        <li key={e.id} className={`ac-${e.action}`}><i /><div><p><b>{e.actor_name}</b> {ACTION_LABEL[e.action] ?? e.action}</p>{e.note && <em>{e.note}</em>}<time>{ago(e.created_at)}</time></div></li>))}</ol></section>
                </>
            )}
        </Drawer>
    );
}

function Inner() {
    const [meta, setMeta] = useState<BghMeta | null>(null);
    const [ov, setOv] = useState<BghOverview | null>(null);
    const [err, setErr] = useState('');
    const [q, setQ] = useState(''); const [status, setStatus] = useState('submitted'); const [subject, setSubject] = useState(''); const [group, setGroup] = useState(''); const [grade, setGrade] = useState(''); const [page, setPage] = useState(1);
    const [rows, setRows] = useState<NoteRow[] | null>(null);
    const [pm, setPm] = useState<ListMeta>({ total: 0, page: 1, per_page: 15, last_page: 1 });
    const [view, setView] = useState<number | null>(null);
    const dq = useDebounced(q);

    const loadTop = useCallback(() => {
        setErr('');
        Promise.all([bghApi.meta(), bghApi.overview()]).then(([m, o]) => { setMeta(m); setOv(o); }).catch((e) => setErr(errMsg(e, 'Không tải được dữ liệu.')));
    }, []);
    const loadList = useCallback(() => {
        bghApi.list({ q: dq, status, subject_id: subject, group_id: group, grade, page, per_page: 15 })
            .then((r) => { setRows(r.rows); setPm(r.meta); }).catch((e) => { setRows([]); setErr(errMsg(e, 'Không tải được danh sách.')); });
    }, [dq, status, subject, group, grade, page]);
    useEffect(() => { loadTop(); }, [loadTop]);
    useEffect(() => { loadList(); }, [loadList]);
    const refresh = () => { loadTop(); loadList(); };

    if (err && !meta) return (
        <div className="gn-wrap"><div className="gn-fail"><span className="gn-empty-ic"><Icon n="alert" s={28} /></span><h2>Không tải được Duyệt giáo án</h2><p>{err}</p>
            <p className="gn-mu">Kiểm tra đã dán route <code>gv/ln</code> vào <code>routes/api.php</code> và đã import <code>lesson_notes_module.sql</code> (xem README_GIAO_AN.md).</p>
            <Btn kind="primary" icon="refresh" onClick={loadTop}>Thử lại</Btn></div></div>
    );
    if (!meta || !ov) return <div className="gn-wrap"><Skeleton rows={4} h={90} /></div>;

    const pct = ov.teachers_total ? Math.round((ov.teachers_with_notes / ov.teachers_total) * 100) : 0;
    return (
        <div className="gn-wrap">
            <header className="gn-hero"><div className="gn-hero-t"><small>{meta.year.label ? `Năm học ${meta.year.label} · ` : ''}Ban giám hiệu</small><h1>Duyệt giáo án</h1>
                <p>Theo dõi và duyệt giáo án toàn trường. Giáo viên nhận thông báo ngay khi giáo án được duyệt hoặc trả lại. Bản nháp là riêng tư của giáo viên nên không hiển thị.</p></div></header>

            <section className="gn-stats" style={{ marginTop: 18 }}>
                <button className="gn-stat link" onClick={() => { setStatus('submitted'); setPage(1); }}><span>Chờ duyệt</span><b>{ov.by_status.submitted}</b><em>{ov.waiting_3d > 0 ? `${ov.waiting_3d} giáo án chờ quá 3 ngày` : 'Không có giáo án chờ lâu'}</em></button>
                <div className="gn-stat"><span>Đã duyệt</span><b>{ov.by_status.approved}</b><em>{ov.taught} đã dạy</em></div>
                <div className={`gn-stat ${ov.by_status.returned ? 'warn' : ''}`}><span>Đang cần chỉnh sửa</span><b>{ov.by_status.returned}</b><em>Đã trả lại giáo viên</em></div>
                <div className="gn-stat"><span>Giáo viên đã nộp giáo án</span><b>{ov.teachers_with_notes}<small>/{ov.teachers_total}</small></b><div className="gn-bar"><i style={{ width: `${pct}%` }} /></div></div>
                <div className="gn-stat"><span>Hoàn thiện trung bình</span><b>{ov.avg_completeness}%</b><em>Trên giáo án đã nộp</em></div>
            </section>

            {ov.by_subject.length > 0 && (
                <section className="gn-panel" style={{ marginTop: 18 }}><header><h3><Icon n="chart" s={18} />Theo môn học</h3></header>
                    <ul className="gn-stlist">{ov.by_subject.map((s) => (
                        <li key={s.subject}><span className="gn-chip" style={{ minWidth: 150 }}>{s.subject}</span><div className="gn-bar"><i style={{ width: `${s.total ? (s.approved / s.total) * 100 : 0}%` }} /></div><b>{s.approved}/{s.total}</b>{s.pending > 0 && <span className="gn-badge st-submitted"><i />{s.pending} chờ</span>}</li>))}</ul></section>
            )}

            <div className="gn-list" style={{ marginTop: 18 }}>
                <div className="gn-toolbar">
                    <label className="gn-search"><Icon n="search" s={17} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Tìm theo tên bài, mã, tên giáo viên…" aria-label="Tìm giáo án" /></label>
                    <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Trạng thái"><option value="">Mọi trạng thái</option><option value="submitted">Chờ duyệt</option><option value="returned">Cần chỉnh sửa</option><option value="approved">Đã duyệt</option></select>
                    <select value={group} onChange={(e) => { setGroup(e.target.value); setPage(1); }} aria-label="Tổ chuyên môn"><option value="">Mọi tổ</option>{meta.groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
                    <select value={subject} onChange={(e) => { setSubject(e.target.value); setPage(1); }} aria-label="Môn học"><option value="">Mọi môn</option>{meta.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                    <select value={grade} onChange={(e) => { setGrade(e.target.value); setPage(1); }} aria-label="Khối"><option value="">Mọi khối</option>{meta.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                </div>
                {rows === null ? <Skeleton rows={3} h={150} /> : rows.length === 0 ? <Empty icon="check" title="Không có giáo án phù hợp" text={status === 'submitted' ? 'Hiện không có giáo án nào đang chờ duyệt.' : 'Thử đổi bộ lọc.'} />
                    : <div className="gn-cards">{rows.map((n) => <NoteCard key={n.id} n={n} showOwner onOpen={() => setView(n.id)} />)}</div>}
                {pm.last_page > 1 && <div className="gn-pager"><Btn size="sm" icon="chevL" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Trước</Btn><span>Trang {pm.page}/{pm.last_page} · {pm.total} giáo án</span><Btn size="sm" disabled={page >= pm.last_page} onClick={() => setPage((p) => p + 1)}>Sau<Icon n="chevR" s={15} /></Btn></div>}
            </div>
            {view && <Drawer2 id={view} onClose={() => setView(null)} onDone={refresh} />}
        </div>
    );
}

export default function BghLessonNotes() {
    return <FeedbackProvider><Inner /></FeedbackProvider>;
}