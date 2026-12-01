'use client';
// Ngăn chi tiết một công văn: thông tin, luồng xử lý, phân công, người nhận & theo dõi đã xem, tệp đính kèm, nhật ký; kèm các hộp thoại thao tác.
import React, { useMemo, useRef, useState } from 'react';
import { AS_L, Btn, Drawer, Empty, ErrorBox, EV_L, Field, Ico, Loading, Meter, Modal, Pill, ROLE_L, StatusPill, UrgPill, STAT_C, bytes, dc, dcDownload, dcUpload, deadlineText, fmtD, fmtDT, regNo, useDc, useLoad, type Assign, type Detail, type Doc } from './lib';

/* ---------- một dòng văn bản dùng chung ---------- */
export function DocRow({ d, onOpen, extra }: { d: Doc; onOpen: (id: number) => void; extra?: React.ReactNode }) {
    const dl = d.direction === 'in' && ['received', 'assigned', 'processing'].includes(d.status) ? deadlineText(d) : null;
    return (
        <button type="button" className="dc-doc" onClick={() => onOpen(d.id)} style={{ ['--c' as any]: d.cat_color || '#1e88d9' }}>
            <span className="bar" />
            <div style={{ minWidth: 0 }}>
                <div className="t">{d.starred && <span className="stars">★</span>}<span className="no">{d.symbol || regNo(d)}</span><span>{d.title}</span></div>
                <div className="m">
                    {d.cat_name && <span>{d.cat_name}</span>}
                    <span><Ico n={d.direction === 'in' ? 'inbox' : 'send'} s={12} />{d.agency_name || (d.direction === 'internal' ? 'Nội bộ trường' : '—')}</span>
                    <span><Ico n="cal" s={12} />{fmtD(d.direction === 'in' ? d.received_date : d.issued_date || d.doc_date)}</span>
                    {d.n_files > 0 && <span><Ico n="clip" s={12} />{d.n_files}</span>}
                    {d.n_as > 0 && <span><Ico n="users" s={12} />{d.n_as_done}/{d.n_as} xử lý</span>}
                    {d.n_rc > 0 && <span><Ico n="check" s={12} />{d.n_rc_ack}/{d.n_rc} xác nhận</span>}
                </div>
                {extra}
            </div>
            <div className="rt">
                <StatusPill s={d.status} label={d.status_label} />
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <UrgPill u={d.urgency} />{d.security === 'confidential' && <Pill c="bad">Mật</Pill>}{dl && <Pill c={dl.c}>{dl.t}</Pill>}
                </div>
            </div>
        </button>
    );
}

/* ---------- luồng trạng thái ---------- */
const FLOW_IN = [['received', 'Vào sổ'], ['assigned', 'Phân công'], ['processing', 'Xử lý'], ['done', 'Hoàn thành'], ['archived', 'Lưu trữ']];
const FLOW_OUT = [['draft', 'Soạn thảo'], ['pending', 'Trình ký'], ['approved', 'Đã duyệt'], ['issued', 'Phát hành'], ['archived', 'Lưu trữ']];
function Flow({ d }: { d: Doc }) {
    const steps = d.direction === 'in' ? FLOW_IN : FLOW_OUT; const idx = steps.findIndex((s) => s[0] === d.status);
    if (['rejected', 'cancelled', 'recalled'].includes(d.status)) return <div className="dc-warnbox"><Ico n="warn" s={16} /><span>Văn bản đang ở trạng thái <b>{d.status_label}</b>.</span></div>;
    return (
        <div className="dc-flow">{steps.map((s, i) => (
            <React.Fragment key={s[0]}>{i > 0 && <span className={`ln ${i <= idx ? 'done' : ''}`} />}<div className={`s ${i < idx ? 'done' : i === idx ? 'cur' : ''}`}><i>{i < idx ? '✓' : i + 1}</i>{s[1]}</div></React.Fragment>))}</div>
    );
}

/* ---------- hộp ghi chú / lý do ---------- */
export function NoteModal({ open, title, label, hint, ok, danger, onClose, onSubmit }: { open: boolean; title: string; label: string; hint?: string; ok: string; danger?: boolean; onClose: () => void; onSubmit: (note: string) => Promise<void> }) {
    const [v, setV] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { if (v.trim().length < 5) { setErr('Hãy nhập ít nhất 5 ký tự.'); return; } setBusy(true); setErr(''); try { await onSubmit(v.trim()); setV(''); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
    return (
        <Modal open={open} onClose={onClose} title={title} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind={danger ? 'danger' : 'primary'} onClick={go} disabled={busy}>{busy ? 'Đang xử lý…' : ok}</Btn></>}>
            <Field label={label} hint={hint} error={err}><textarea rows={4} value={v} onChange={(e) => setV(e.target.value)} autoFocus /></Field>
        </Modal>
    );
}

/* ---------- hộp phân công xử lý ---------- */
function AssignModal({ open, doc, onClose, onDone }: { open: boolean; doc: Doc; onClose: () => void; onDone: () => void }) {
    const { meta, toast } = useDc();
    const [q, setQ] = useState(''); const [sel, setSel] = useState<Record<string, { role: string }>>({}); const [ins, setIns] = useState(''); const [due, setDue] = useState(doc.deadline || ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const list = useMemo(() => meta.teachers.filter((t) => !q || `${t.name} ${t.code} ${t.position}`.toLowerCase().includes(q.toLowerCase())), [meta, q]);
    const toggle = (k: string) => setSel((s) => { const n = { ...s }; if (n[k]) delete n[k]; else n[k] = { role: Object.keys(n).length === 0 ? 'main' : 'support' }; return n; });
    const keys = Object.keys(sel);
    const submit = async () => {
        if (!keys.length) { setErr('Hãy chọn ít nhất một người / đơn vị xử lý.'); return; }
        if (!keys.some((k) => sel[k].role === 'main')) { setErr('Cần có một người hoặc đơn vị giữ vai trò “Xử lý chính”.'); return; }
        setBusy(true); setErr('');
        try {
            const items = keys.map((k) => { const [kind, id] = k.split(':'); return { kind, ...(kind === 'teacher' ? { teacher_id: Number(id) } : { dept_id: Number(id) }), role: sel[k].role, instruction: ins || null, due_date: due || null }; });
            await dc(`${doc.id}/assign`, { method: 'POST', body: { items } }); toast('Đã phân công xử lý.'); setSel({}); onDone();
        } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
    };
    return (
        <Modal open={open} onClose={onClose} wide title="Phân công xử lý văn bản" foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" icon="users" onClick={submit} disabled={busy}>{busy ? 'Đang lưu…' : `Giao việc (${keys.length})`}</Btn></>}>
            {err && <div className="dc-warnbox" style={{ marginBottom: 10 }}><Ico n="warn" s={16} /><span>{err}</span></div>}
            <div className="dc-form">
                <Field label="Chỉ đạo / yêu cầu xử lý" span={6}><textarea rows={2} value={ins} onChange={(e) => setIns(e.target.value)} placeholder="Ví dụ: Tham mưu nội dung trả lời, báo cáo trước hạn." /></Field>
                <Field label="Hạn xử lý" span={2}><input type="date" value={due} min={doc.received_date || undefined} onChange={(e) => setDue(e.target.value)} /></Field>
                <Field label="Tìm giáo viên" span={4}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên, mã giáo viên, chức vụ…" /></Field>
            </div>
            <h4 style={{ margin: '14px 0 6px', fontSize: 13 }}>Tổ / phòng ban</h4>
            <div className="dc-pick">{meta.departments.map((p) => { const k = `dept:${p.id}`; return <label key={k} className="dc-chk"><input type="checkbox" checked={!!sel[k]} onChange={() => toggle(k)} />{p.name}</label>; })}</div>
            <h4 style={{ margin: '14px 0 6px', fontSize: 13 }}>Giáo viên ({list.length})</h4>
            <div className="dc-pick" style={{ maxHeight: 240 }}>{list.map((t) => { const k = `teacher:${t.id}`; return <label key={k} className="dc-chk"><input type="checkbox" checked={!!sel[k]} onChange={() => toggle(k)} /><span>{t.name}<small>{t.position || t.code}</small></span></label>; })}</div>
            {keys.length > 0 && (
                <>
                    <h4 style={{ margin: '14px 0 6px', fontSize: 13 }}>Vai trò</h4>
                    {keys.map((k) => { const [kind, id] = k.split(':'); const nm = kind === 'teacher' ? meta.teachers.find((t) => t.id === Number(id))?.name : meta.departments.find((p) => p.id === Number(id))?.name; return (
                        <div key={k} className="dc-rc"><b>{nm}</b><select className="dc-inp" style={{ width: 150 }} value={sel[k].role} onChange={(e) => setSel({ ...sel, [k]: { role: e.target.value } })}>{Object.entries(ROLE_L).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select><button type="button" className="dc-x" style={{ background: '#e9eff6', color: '#4b6481' }} onClick={() => toggle(k)} aria-label="Bỏ"><Ico n="x" s={14} /></button></div>); })}
                </>
            )}
        </Modal>
    );
}

/* ---------- ngăn chi tiết ---------- */
export function DocDrawer({ id, onClose }: { id: number | null; onClose: () => void }) {
    const { meta, toast, bump, tick, openForm, openDoc } = useDc();
    const L = useLoad<Detail | null>(() => (id ? dc<Detail>(`${id}`) : Promise.resolve(null)), [id, tick]);
    const [asg, setAsg] = useState(false); const [note, setNote] = useState<null | { act: string; title: string; label: string; ok: string; danger?: boolean; as?: Assign }>(null);
    const [busy, setBusy] = useState(false); const fileRef = useRef<HTMLInputElement>(null);
    const D = L.data; const d = D?.doc; const sign = meta.me.can_sign;
    const reload = () => { void L.reload(true); bump(); };
    const run = async (fn: () => Promise<any>, okMsg: string) => { setBusy(true); try { await fn(); toast(okMsg); reload(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
    const act = (a: string, okMsg: string, n?: string) => run(() => dc(`${id}/action`, { method: 'POST', body: { action: a, note: n } }), okMsg);
    const asAct = (aid: number, a: string, okMsg: string, n?: string) => run(() => dc(`assignments/${aid}/action`, { method: 'POST', body: { action: a, note: n } }), okMsg);
    const upload = async (f: File | undefined) => { if (!f || !id) return; await run(() => dcUpload(id, f), 'Đã đính kèm tệp.'); if (fileRef.current) fileRef.current.value = ''; };
    const ack = (body: object, m: string) => run(() => dc(`${id}/ack`, { method: 'POST', body }), m);

    const buttons = (() => {
        if (!d) return null; const s = d.status; const b: React.ReactNode[] = [];
        if (d.direction === 'in') {
            if (['received', 'assigned', 'processing'].includes(s)) b.push(<Btn key="as" kind="primary" icon="users" onClick={() => setAsg(true)}>{s === 'received' ? 'Phân công xử lý' : 'Giao thêm người'}</Btn>);
            if (['assigned', 'processing'].includes(s)) b.push(<Btn key="ok" kind="ok" icon="check" onClick={() => act('complete', 'Đã hoàn thành xử lý văn bản.')}>Hoàn thành</Btn>);
            if (s === 'received') b.push(<Btn key="cx" kind="danger" onClick={() => setNote({ act: 'cancel', title: 'Hủy văn bản đến', label: 'Lý do hủy', ok: 'Hủy văn bản', danger: true })}>Hủy</Btn>);
            if (s === 'done') b.push(<Btn key="ar" icon="book" onClick={() => act('archive', 'Đã chuyển vào lưu trữ.')}>Lưu trữ</Btn>);
            if (['done', 'archived'].includes(s)) b.push(<Btn key="ro" icon="undo" onClick={() => setNote({ act: 'reopen', title: 'Mở lại xử lý', label: 'Lý do mở lại', ok: 'Mở lại' })}>Mở lại</Btn>);
        } else {
            if (s === 'draft') b.push(<Btn key="sb" kind="primary" icon="send" onClick={() => act('submit', 'Đã trình Hiệu trưởng ký duyệt.')}>Trình ký</Btn>);
            if (s === 'rejected') b.push(<Btn key="ro" kind="primary" icon="undo" onClick={() => act('reopen', 'Đã mở lại để chỉnh sửa.')}>Chỉnh sửa lại</Btn>);
            if (s === 'pending' && sign) { b.push(<Btn key="ap" kind="ok" icon="stamp" onClick={() => act('approve', 'Đã ký duyệt văn bản.')}>Ký duyệt</Btn>); b.push(<Btn key="rj" kind="danger" icon="undo" onClick={() => setNote({ act: 'reject', title: 'Trả lại văn bản', label: 'Lý do trả lại / yêu cầu chỉnh sửa', ok: 'Trả lại', danger: true })}>Trả lại</Btn>); }
            if (s === 'approved') b.push(<Btn key="is" kind="primary" icon="send" onClick={() => act('issue', d.direction === 'internal' ? 'Đã phát hành và gửi tới giáo viên.' : 'Đã phát hành, cấp số văn bản.')}>Phát hành</Btn>);
            if (s === 'issued') { b.push(<Btn key="rm" icon="bell" onClick={() => run(() => dc(`${id}/remind`, { method: 'POST' }), 'Đã nhắc giáo viên chưa xác nhận.')}>Nhắc chưa xác nhận</Btn>); b.push(<Btn key="ar" icon="book" onClick={() => act('archive', 'Đã chuyển vào lưu trữ.')}>Lưu trữ</Btn>); if (sign) b.push(<Btn key="rc" kind="danger" onClick={() => setNote({ act: 'recall', title: 'Thu hồi văn bản', label: 'Lý do thu hồi', ok: 'Thu hồi', danger: true })}>Thu hồi</Btn>); }
            if (['draft', 'pending', 'approved', 'rejected'].includes(s)) b.push(<Btn key="cx" kind="danger" onClick={() => setNote({ act: 'cancel', title: 'Hủy văn bản', label: 'Lý do hủy', ok: 'Hủy văn bản', danger: true })}>Hủy</Btn>);
        }
        if (['draft', 'rejected', 'received', 'assigned', 'processing', 'pending'].includes(s) || d.direction !== 'in') b.unshift(<Btn key="ed" icon="edit" onClick={() => { onClose(); openForm(d.direction, d.id); }}>Sửa</Btn>);
        const canDel = ['draft', 'cancelled'].includes(s) || (d.direction === 'in' && s === 'received' && !D!.assignments.length);
        if (canDel) b.push(<Btn key="del" kind="danger" icon="trash" onClick={() => { if (confirm('Xóa hẳn văn bản này?')) void run(async () => { await dc(`${id}`, { method: 'DELETE' }); onClose(); }, 'Đã xóa văn bản.'); }}>Xóa</Btn>);
        return b;
    })();

    const rc = D?.recipients ?? []; const nRead = rc.filter((x) => x.read_at).length; const nAck = rc.filter((x) => x.ack_at).length;
    return (
        <>
            <Drawer open={id !== null} onClose={onClose} wide title={d ? (d.symbol || regNo(d)) : 'Chi tiết văn bản'} sub={d ? `${d.direction === 'in' ? 'Văn bản đến' : d.direction === 'out' ? 'Văn bản đi' : 'Văn bản nội bộ'} · ${d.cat_name || 'Chưa phân loại'}` : undefined} foot={buttons && buttons.length ? buttons : undefined}>
                {L.err ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !D || !d ? <Loading rows={5} /> : (
                    <div style={{ display: 'grid', gap: 14 }}>
                        <div className="dc-dhead">
                            <h3>{d.title}</h3>
                            <div className="pills"><StatusPill s={d.status} label={d.status_label} /><UrgPill u={d.urgency} />{d.security === 'confidential' && <Pill c="bad">Mật</Pill>}{d.need_reply && <Pill c="info">Cần trả lời</Pill>}{d.overdue && <Pill c="bad">Quá hạn</Pill>}</div>
                            <Flow d={d} />
                        </div>

                        <div className="dc-sec">
                            <dl className="dc-dl">
                                <div><dt>{d.direction === 'in' ? 'Cơ quan gửi' : 'Nơi nhận'}</dt><dd>{d.agency_name || '—'}</dd></div>
                                <div><dt>Số vào sổ</dt><dd>{d.number !== null ? `${d.number}${d.book ? ` · ${d.book}` : ''}` : 'Chưa cấp số'}</dd></div>
                                <div><dt>Ngày văn bản</dt><dd>{fmtD(d.doc_date)}</dd></div>
                                <div><dt>{d.direction === 'in' ? 'Ngày đến' : 'Ngày phát hành'}</dt><dd>{fmtD(d.direction === 'in' ? d.received_date : d.issued_date)}</dd></div>
                                <div><dt>Hạn xử lý</dt><dd>{d.deadline ? <>{fmtD(d.deadline)} {deadlineText(d) && ['received', 'assigned', 'processing'].includes(d.status) && <Pill c={deadlineText(d)!.c}>{deadlineText(d)!.t}</Pill>}</> : '—'}</dd></div>
                                <div><dt>Người ký</dt><dd>{d.signer_name ? `${d.signer_name}${d.signer_title ? ` – ${d.signer_title}` : ''}` : '—'}</dd></div>
                                <div><dt>Người soạn / nhập</dt><dd>{d.drafter_name || d.created_by || '—'}</dd></div>
                                <div><dt>Đơn vị soạn</dt><dd>{d.dept_name || '—'}</dd></div>
                                {d.tags && <div><dt>Từ khóa</dt><dd>{d.tags}</dd></div>}
                                {d.pages ? <div><dt>Số trang</dt><dd>{d.pages}</dd></div> : null}
                            </dl>
                            {d.note && <p className="dc-note-line">Ghi chú: {d.note}</p>}
                        </div>

                        {d.content && <div><h4 className="dc-h4">Nội dung</h4><div className="dc-content">{d.content}</div></div>}

                        {d.audience && (d.audience.all || d.audience.homeroom || d.audience.teachers?.length) ? <div className="dc-note">Đối tượng nhận: {d.audience.all ? 'toàn bộ giáo viên' : ''}{d.audience.homeroom ? 'giáo viên chủ nhiệm (18 lớp)' : ''}{d.audience.teachers?.length ? ` ${d.audience.teachers.length} giáo viên chỉ định` : ''}.</div> : null}

                        {d.direction === 'in' && (
                            <div>
                                <h4 className="dc-h4">Phân công xử lý ({D.assignments.length})</h4>
                                {D.assignments.length === 0 ? <Empty icon="users" title="Chưa phân công" hint="Bấm “Phân công xử lý” để giao cho giáo viên hoặc tổ." /> : D.assignments.map((a) => (
                                    <div key={a.id} className="dc-asg">
                                        <div className="h"><b>{a.name}</b><span style={{ display: 'flex', gap: 5 }}><Pill c="info">{ROLE_L[a.role]}</Pill><Pill c={AS_L[a.status]?.c || 'mute'}>{AS_L[a.status]?.t || a.status}</Pill>{a.late && <Pill c="bad">Trễ hạn</Pill>}</span></div>
                                        {a.instruction && <p>Chỉ đạo: {a.instruction}</p>}
                                        {a.result_note && <p>Kết quả: {a.result_note}</p>}
                                        <small>Giao {fmtDT(a.assigned_at)} bởi {a.assigned_by || '—'}{a.due_date ? ` · hạn ${fmtD(a.due_date)}` : ''}{a.done_at ? ` · xong ${fmtDT(a.done_at)}` : ''}</small>
                                        <div className="ac">
                                            {a.status === 'pending' && <Btn kind="soft" onClick={() => asAct(a.id, 'accept', 'Đã ghi nhận bắt đầu xử lý.')}>Nhận việc</Btn>}
                                            {['pending', 'accepted'].includes(a.status) && <Btn kind="soft" onClick={() => setNote({ act: 'done', title: 'Báo cáo kết quả xử lý', label: 'Kết quả xử lý', ok: 'Hoàn thành', as: a })}>Hoàn thành</Btn>}
                                            {['pending', 'accepted'].includes(a.status) && <Btn kind="soft" onClick={() => setNote({ act: 'return', title: 'Trả lại phân công', label: 'Lý do trả lại', ok: 'Trả lại', danger: true, as: a })}>Trả lại</Btn>}
                                            {['done', 'returned'].includes(a.status) && <Btn kind="soft" onClick={() => asAct(a.id, 'reopen', 'Đã mở lại phân công.')}>Mở lại</Btn>}
                                            {['pending', 'returned'].includes(a.status) && <Btn kind="soft" onClick={() => asAct(a.id, 'remove', 'Đã gỡ phân công.')}>Gỡ</Btn>}
                                        </div>
                                    </div>))}
                            </div>
                        )}

                        {d.direction !== 'in' && (
                            <div>
                                <h4 className="dc-h4">Người nhận &amp; theo dõi ({rc.length})</h4>
                                {rc.length === 0 ? <Empty icon="users" title={d.status === 'issued' ? 'Văn bản này không gửi cho giáo viên' : 'Chưa gửi cho ai'} hint={d.status === 'issued' ? undefined : 'Người nhận được xác định khi phát hành (theo đối tượng nhận đã chọn).'} /> : (
                                    <div className="dc-sec">
                                        <div style={{ display: 'grid', gap: 8, marginBottom: 10 }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}><span>Đã xem {nRead}/{rc.length}</span><span>Đã xác nhận {nAck}/{rc.length}</span></div>
                                            <Meter value={Math.round((nRead / rc.length) * 100)} tone="info" /><Meter value={Math.round((nAck / rc.length) * 100)} tone="ok" />
                                        </div>
                                        <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                                            <Btn kind="soft" onClick={() => ack({ kind: 'read', all: true }, 'Đã đánh dấu tất cả là đã xem.')}>Đánh dấu tất cả đã xem</Btn>
                                            <Btn kind="soft" onClick={() => ack({ kind: 'ack', all: true }, 'Đã ghi nhận tất cả đã xác nhận.')}>Xác nhận tất cả</Btn>
                                        </div>
                                        <div style={{ maxHeight: 300, overflow: 'auto' }}>{rc.map((x) => (
                                            <div key={x.id} className="dc-rc"><span><b>{x.name}</b><small>{x.label}</small></span><span title={x.read_at ? `Xem ${fmtDT(x.read_at)}` : 'Chưa xem'}><i className={`dc-dot ${x.read_at ? 'mid' : ''}`} /> xem</span>
                                                {x.ack_at ? <span title={`${fmtDT(x.ack_at)} · ${x.ack_by || ''}`}><i className="dc-dot on" /> đã nhận</span> : <button type="button" className="dc-btn soft" onClick={() => ack({ kind: 'ack', teacher_ids: [x.teacher_id] }, `Đã xác nhận cho ${x.name}.`)}>Xác nhận</button>}</div>))}</div>
                                    </div>)}
                            </div>
                        )}

                        <div>
                            <h4 className="dc-h4" style={{ display: 'flex', justifyContent: 'space-between' }}>Tệp đính kèm ({D.files.length})<span><input ref={fileRef} type="file" hidden onChange={(e) => void upload(e.target.files?.[0])} /><Btn kind="soft" icon="clip" disabled={busy} onClick={() => fileRef.current?.click()}>Đính kèm tệp</Btn></span></h4>
                            {D.files.length === 0 ? <Empty icon="clip" title="Chưa có tệp đính kèm" hint="PDF, Word, Excel, ảnh… tối đa theo cấu hình máy chủ." /> : D.files.map((f) => (
                                <div key={f.id} className="dc-file"><Ico n="file" /><b title={f.name}>{f.name}</b><small>{bytes(f.size)}</small>
                                    <Btn kind="soft" icon="download" onClick={() => dcDownload(f.id, f.name).catch((e) => toast(e.message, 'err'))}>Tải</Btn>
                                    <button type="button" className="dc-x" style={{ background: '#ffe4e6', color: '#be123c' }} aria-label="Xóa tệp" onClick={() => { if (confirm(`Xóa tệp “${f.name}”?`)) void run(() => dc(`files/${f.id}`, { method: 'DELETE' }), 'Đã xóa tệp.'); }}><Ico n="trash" s={14} /></button></div>))}
                        </div>

                        {D.related.length > 0 && <div><h4 className="dc-h4">Văn bản liên quan</h4>{D.related.map((r) => <button key={r.id} type="button" className="dc-note" style={{ display: 'block', width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => openDoc(r.id)}><Pill c={STAT_C[r.status] || 'mute'}>{r.status_label}</Pill> {r.symbol || `#${r.id}`} · {r.title}</button>)}</div>}

                        <div>
                            <h4 className="dc-h4">Nhật ký xử lý ({D.events.length})</h4>
                            <ul className="dc-tl">{D.events.map((e) => <li key={e.id}><i /><div><b>{EV_L[e.action] || e.action}</b><p>{e.actor || 'Hệ thống'}{e.note ? ` — ${e.note}` : ''}</p><small>{fmtDT(e.at)}</small></div></li>)}</ul>
                        </div>
                    </div>
                )}
            </Drawer>
            {d && asg && <AssignModal open doc={d} onClose={() => setAsg(false)} onDone={() => { setAsg(false); reload(); }} />}
            {note && (
                <NoteModal open title={note.title} label={note.label} ok={note.ok} danger={note.danger} onClose={() => setNote(null)}
                           onSubmit={async (n) => { if (note.as) await dc(`assignments/${note.as.id}/action`, { method: 'POST', body: { action: note.act, note: n } }); else await dc(`${id}/action`, { method: 'POST', body: { action: note.act, note: n } }); toast('Đã cập nhật.'); setNote(null); reload(); }} />
            )}
        </>
    );
}