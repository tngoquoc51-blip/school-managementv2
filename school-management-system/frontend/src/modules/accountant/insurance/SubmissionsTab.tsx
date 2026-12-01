'use client';
import { useCallback, useEffect, useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { MISSING, fmtDateTime, money } from './format';
import { Drawer, Empty, Field, Icon, Modal, Skeleton, SubBadge, useUI } from './ui';
import type { Eligible, Enrollment, Submission } from './types';

export default function SubmissionsTab() {
    const { campaign, tick, refresh, canWrite, go } = useBh();
    const { toast, confirm } = useUI();
    const [el, setEl] = useState<Eligible | null>(null);
    const [list, setList] = useState<Submission[] | null>(null);
    const [creating, setCreating] = useState(false);
    const [open, setOpen] = useState<number | null>(null);

    const load = useCallback(async () => {
        if (!campaign) return;
        try { const [e, l] = await Promise.all([bApi.eligible(campaign.id), bApi.submissions(campaign.id)]); setEl(e); setList(l); }
        catch (e) { toast('error', 'Không tải được bảng kê', errMsg(e)); }
    }, [campaign, toast]);
    useEffect(() => { load(); }, [load, tick]);

    const send = async (s: Submission) => {
        const c = await confirm({
            title: `Nộp danh sách ${s.code} cho BHXH`, okText: 'Đã nộp BHXH',
            message: `${s.student_count} học sinh, tổng thu ${money(s.total_amount)}${s.retained_amount ? `, trích lại ${money(s.retained_amount)}` : ''}. Số tiền chuyển BHXH: ${money(s.remit_amount)}. Sau khi nộp, các hồ sơ chuyển sang “Chờ BHXH cấp thẻ” và không thể sửa nhóm đối tượng.`,
            reason: { label: 'Số biên nhận / công văn (nếu có)' },
        });
        if (!c.ok) return;
        try { await bApi.sendSubmission(s.id, c.text || undefined); toast('success', 'Đã ghi nhận nộp BHXH', s.code); refresh(); }
        catch (e) { toast('error', 'Chưa nộp được', errMsg(e)); }
    };
    const confirmIt = async (s: Submission) => {
        const c = await confirm({ title: `BHXH xác nhận ${s.code}`, message: 'Ghi nhận cơ quan BHXH đã tiếp nhận danh sách và tiền.', okText: 'Ghi nhận', reason: { label: 'Số biên nhận / công văn của BHXH', required: true } });
        if (!c.ok) return;
        try { await bApi.confirmSubmission(s.id, c.text); toast('success', 'BHXH đã xác nhận', s.code); refresh(); }
        catch (e) { toast('error', 'Chưa ghi nhận được', errMsg(e)); }
    };
    const del = async (s: Submission) => {
        const c = await confirm({ title: `Xóa bảng kê ${s.code}`, message: 'Các hồ sơ trong bảng kê được trả về trạng thái “sẵn sàng nộp”.', okText: 'Xóa bảng kê', danger: true });
        if (!c.ok) return;
        try { await bApi.deleteSubmission(s.id); toast('success', 'Đã xóa bảng kê'); refresh(); }
        catch (e) { toast('error', 'Chưa xóa được', errMsg(e)); }
    };

    if (!el || !list) return <div className="bh-card"><Skeleton rows={6} /></div>;

    return (
        <div className="bh-stack">
            <section className="bh-card">
                <div className="hd"><h3>Hồ sơ sẵn sàng nộp BHXH</h3>{canWrite && <button className="bh-btn pri" disabled={el.ready === 0} onClick={() => setCreating(true)}><Icon n="plus" /> Lập bảng kê</button>}</div>
                <div className="bh-subhead">
                    <div><span>Đủ điều kiện (đã đóng, chưa vào bảng kê)</span><b>{el.ready}</b></div>
                    <div><span>Đủ thông tin</span><b style={{ color: 'var(--ok)' }}>{el.complete}</b></div>
                    <div><span>Còn thiếu thông tin</span><b style={{ color: el.incomplete ? 'var(--bad)' : undefined }}>{el.incomplete}</b></div>
                    <div><span>Số tiền (đủ thông tin)</span><b>{money(el.amount_complete)}</b></div>
                </div>
                {el.incomplete > 0 && (
                    <div className="bh-callout warn"><Icon n="alert" /><div><b>{el.incomplete} hồ sơ</b> đã đóng đủ nhưng thiếu số định danh hoặc nơi khám chữa bệnh nên chưa được đưa vào bảng kê.
                        {' '}<button className="bh-btn link" onClick={() => go('enrollments', { ready: true, missing: true })}>Xem và bổ sung</button></div></div>
                )}
                {el.ready === 0 && <p className="bh-sub" style={{ margin: 0 }}>Chưa có hồ sơ nào đủ điều kiện. Hồ sơ cần: tham gia qua trường, đã đóng đủ (hoặc ngân sách đóng) và chưa nằm trong bảng kê khác.</p>}
            </section>

            <section>
                <h3 style={{ margin: '4px 0 12px', fontSize: 15 }}>Các bảng kê đã lập</h3>
                {list.length === 0 ? <div className="bh-card"><Empty icon="send" title="Chưa có bảng kê nào" hint="Lập bảng kê để gom các hồ sơ đủ điều kiện và nộp cho cơ quan BHXH." /></div> : (
                    <div className="bh-camps">
                        {list.map((s) => (
                            <article key={s.id} className="bh-card bh-camp">
                                <header><div><h3>{s.name}</h3><span className="bh-sub"><span className="bh-code">{s.code}</span> · lập {fmtDateTime(s.created_at)} bởi {s.created_by}</span></div><SubBadge s={s.status} /></header>
                                <div className="meta">
                                    <div><span>Học sinh</span><b>{s.student_count}</b></div>
                                    <div><span>Tổng thu</span><b>{money(s.total_amount)}</b></div>
                                    <div><span>Nộp BHXH</span><b>{money(s.remit_amount)}</b></div>
                                </div>
                                {s.bhxh_ref && <p className="bh-sub" style={{ margin: 0 }}>Biên nhận: <b>{s.bhxh_ref}</b>{s.submitted_at && <> · nộp {fmtDateTime(s.submitted_at)}</>}</p>}
                                <div className="acts">
                                    <button className="bh-btn sm" onClick={() => setOpen(s.id)}><Icon n="list" /> Xem danh sách</button>
                                    <button className="bh-btn sm" onClick={() => campaign && bApi.exportCsv('submission', campaign.id, s.id).catch((e) => toast('error', 'Chưa xuất được file', errMsg(e)))}><Icon n="download" /> Xuất file</button>
                                    {canWrite && s.status === 'draft' && <button className="bh-btn sm pri" onClick={() => send(s)}><Icon n="send" /> Nộp BHXH</button>}
                                    {canWrite && s.status === 'submitted' && <button className="bh-btn sm ok" onClick={() => confirmIt(s)}><Icon n="check" /> BHXH xác nhận</button>}
                                    {canWrite && s.status === 'draft' && <button className="bh-btn sm bad" onClick={() => del(s)}><Icon n="trash" /> Xóa</button>}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            {creating && <CreateModal el={el} onClose={() => setCreating(false)} onDone={() => { setCreating(false); refresh(); }} />}
            {open && <SubmissionDrawer id={open} onClose={() => setOpen(null)} onChanged={refresh} canEdit={canWrite} />}
        </div>
    );
}

function CreateModal({ el, onClose, onDone }: { el: Eligible; onClose: () => void; onDone: () => void }) {
    const { campaign } = useBh();
    const { toast } = useUI();
    const [name, setName] = useState('');
    const [note, setNote] = useState('');
    const [incl, setIncl] = useState(false);
    const [busy, setBusy] = useState(false);
    const n = incl ? el.ready : el.complete;
    const run = async () => {
        if (!campaign) return;
        setBusy(true);
        try { const r = await bApi.createSubmission({ campaign_id: campaign.id, name: name.trim() || undefined, note: note.trim() || undefined, include_incomplete: incl }); toast('success', `Đã lập bảng kê ${r.code}`, `${r.count} học sinh · ${money(r.total)}`); onDone(); }
        catch (e) { toast('error', 'Chưa lập được bảng kê', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal title="Lập bảng kê nộp BHXH" size="sm" onClose={onClose} footer={<><button className="bh-btn" onClick={onClose}>Hủy bỏ</button><button className="bh-btn pri" disabled={busy || n === 0} onClick={run}>{busy ? 'Đang lập…' : `Lập bảng kê ${n} học sinh`}</button></>}>
            <div className="bh-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Tên bảng kê" hint="Để trống: hệ thống tự đặt tên theo mã."><input className="bh-input" value={name} maxLength={160} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Danh sách nộp BHXH đợt 1" /></Field>
                <Field label="Ghi chú"><input className="bh-input" value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} /></Field>
                <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><input type="checkbox" checked={incl} onChange={(e) => setIncl(e.target.checked)} /><span>Cho phép đưa cả {el.incomplete} hồ sơ còn thiếu thông tin (BHXH có thể trả lại các hồ sơ này)</span></label>
            </div>
        </Modal>
    );
}

function SubmissionDrawer({ id, onClose, onChanged, canEdit }: { id: number; onClose: () => void; onChanged: () => void; canEdit: boolean }) {
    const { toast } = useUI();
    const [d, setD] = useState<{ submission: Submission; items: Enrollment[] } | null>(null);
    const load = useCallback(() => bApi.submission(id).then(setD).catch((e) => toast('error', 'Không tải được bảng kê', errMsg(e))), [id, toast]);
    useEffect(() => { load(); }, [load]);
    const remove = async (eid: number) => { try { await bApi.removeItem(id, eid); toast('success', 'Đã gỡ khỏi bảng kê'); await load(); onChanged(); } catch (e) { toast('error', 'Chưa gỡ được', errMsg(e)); } };

    if (!d) return <Drawer title="Bảng kê" onClose={onClose}><Skeleton rows={8} /></Drawer>;
    const s = d.submission;
    return (
        <Drawer wide title={s.name} sub={<><span className="bh-code">{s.code}</span> · <SubBadge s={s.status} /></>} onClose={onClose}>
            <div className="bh-subhead">
                <div><span>Học sinh</span><b>{s.student_count}</b></div><div><span>Tổng thu</span><b>{money(s.total_amount)}</b></div>
                <div><span>Trích lại</span><b>{money(s.retained_amount)}</b></div><div><span>Nộp BHXH</span><b>{money(s.remit_amount)}</b></div>
            </div>
            <div className="bh-tablewrap"><table className="bh-table" style={{ minWidth: 640 }}>
                <thead><tr><th>Học sinh</th><th>Lớp</th><th>Số định danh</th><th>Nơi KCB</th><th className="bh-num">Số tiền</th>{canEdit && s.status === 'draft' && <th />}</tr></thead>
                <tbody>{d.items.map((r) => (
                    <tr key={r.id}>
                        <td><b>{r.full_name}</b><div className="bh-sub">{r.student_code}</div></td><td>{r.class_name}</td>
                        <td>{r.citizen_id || <span className="bh-chip miss">{MISSING.citizen_id}</span>}</td>
                        <td>{r.hospital_code ? <>{r.hospital_code}<div className="bh-sub">{r.hospital_name}</div></> : <span className="bh-chip miss">Thiếu</span>}</td>
                        <td className="bh-num">{money(r.premium)}</td>
                        {canEdit && s.status === 'draft' && <td className="bh-num"><button className="bh-btn sm bad" onClick={() => remove(r.id)}>Gỡ</button></td>}
                    </tr>
                ))}</tbody>
            </table></div>
        </Drawer>
    );
}