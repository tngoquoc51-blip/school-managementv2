'use client';

import { useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { downloadWord, printNote } from '../_lib/export';
import { ApiError } from '../_lib/http';
import { ACTION_LABEL, Meta, NoteDetail, reviewerLabel } from '../_lib/types';
import { useFeedback } from './feedback';
import FileLink from './FileLink';
import NotePreview from './NotePreview';
import { Btn, Drawer, Empty, Icon, ago, Skeleton, StatusBadge } from './ui';

/** Xem giáo án của đồng nghiệp (Thư viện chung) hoặc giáo án chờ duyệt (Tổ trưởng). */
export default function NoteDrawer({ id, meta, onClose, onDone, onOpenMine }: { id: number; meta: Meta; onClose: () => void; onDone: () => void; onOpenMine: (id: number) => void }) {
    const { toast, confirm } = useFeedback();
    const [n, setN] = useState<NoteDetail | null>(null);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState('');
    useEffect(() => { api.detail(id).then(setN).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không mở được giáo án.')); }, [id]);
    const fail = (e: unknown, t: string) => toast({ tone: 'error', title: t, text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' });
    const teach = meta.subjects.some((s) => s.id === n?.subject_id);

    const clone = async () => {
        if (!n) return;
        setBusy('clone');
        try { const r = await api.clone(n.id); toast({ tone: 'success', title: 'Đã nhân bản về kho của bạn', text: 'Mở bản sao để chỉnh cho lớp của bạn.' }); onDone(); onOpenMine(r.data.id); }
        catch (e) { fail(e, 'Chưa nhân bản được'); } finally { setBusy(''); }
    };
    const decide = async (decision: 'approve' | 'return') => {
        if (!n) return;
        const c = await confirm(decision === 'approve'
            ? { title: 'Duyệt giáo án này?', text: `Giáo án “${n.title}” của ${n.owner_name} sẽ chuyển sang Đã duyệt.`, confirmLabel: 'Duyệt giáo án', tone: 'primary', input: { label: 'Nhận xét (không bắt buộc)', placeholder: 'Ví dụ: Đạt yêu cầu, hoạt động phù hợp.' } }
            : { title: 'Trả lại để chỉnh sửa', text: 'Giáo viên sẽ nhận được góp ý của bạn và sửa lại trước khi nộp lần nữa.', confirmLabel: 'Trả lại giáo án', tone: 'danger', input: { label: 'Nội dung cần chỉnh sửa', placeholder: 'Nêu cụ thể mục cần sửa…', required: true } });
        if (!c.ok) return;
        setBusy(decision);
        try { const r = await api.decide(n.id, decision, c.value || undefined); setN(r.data); toast({ tone: 'success', title: r.message ?? 'Đã xử lý' }); onDone(); }
        catch (e) { fail(e, 'Chưa xử lý được'); } finally { setBusy(''); }
    };

    return (
        <Drawer title={n?.title ?? 'Giáo án'} sub={n ? <>{n.subject} · Khối {n.grade} · Tuần {n.week_no} · GV {n.owner_name}</> : undefined} onClose={onClose}
                actions={n && <><Btn size="sm" icon="download" onClick={() => downloadWord(n)}>Word</Btn><Btn size="sm" icon="print" onClick={() => { if (!printNote(n)) toast({ tone: 'warn', title: 'Trình duyệt chặn cửa sổ in' }); }}>In</Btn></>}
                foot={n && (n.can_review
                    ? <><Btn kind="danger" icon="undo" busy={busy === 'return'} onClick={() => decide('return')}>Trả lại</Btn><Btn kind="primary" icon="check" busy={busy === 'approve'} onClick={() => decide('approve')}>Duyệt giáo án</Btn></>
                    : n.access === 'viewer' ? (teach ? <Btn kind="primary" icon="copy" busy={busy === 'clone'} onClick={clone}>Nhân bản về kho của tôi</Btn> : <span className="gn-mu">Bạn không giảng dạy môn này nên chỉ xem được.</span>) : undefined)}>
            {err ? <Empty icon="alert" title="Không mở được giáo án" text={err} /> : !n ? <Skeleton rows={4} h={80} /> : (
                <>
                    <div className="gn-drawer-meta"><StatusBadge s={n.status} /><span className="gn-mu">Hoàn thiện {n.completeness}% · {n.act_count} hoạt động{n.file_count ? ` · ${n.file_count} tệp` : ''}</span></div>
                    {n.review_note && <div className={`gn-callout ${n.status === 'returned' ? 'warn' : 'ok'}`}><Icon n={n.status === 'returned' ? 'alert' : 'check'} s={16} /><p><b>{reviewerLabel(n.reviewer_role, n.reviewer_name)}:</b> {n.review_note}</p></div>}
                    <NotePreview n={n} />
                    {n.attachments.length > 0 && (
                        <section className="gn-pv-files"><h4>Tệp đính kèm</h4><ul className="gn-files">{n.attachments.map((a) => (
                            <li key={a.id}><span className="gn-file-ic"><Icon n={a.kind === 'link' ? 'link' : 'file'} s={18} /></span><FileLink a={a} /></li>))}</ul></section>
                    )}
                    {n.events.length > 0 && <section className="gn-pv-files"><h4>Nhật ký</h4><ol className="gn-tl compact">{n.events.slice(0, 8).map((e) => (
                        <li key={e.id} className={`ac-${e.action}`}><i /><div><p><b>{e.actor_name}</b> {ACTION_LABEL[e.action] ?? e.action}</p>{e.note && <em>{e.note}</em>}<time>{ago(e.created_at)}</time></div></li>))}</ol></section>}
                </>
            )}
        </Drawer>
    );
}