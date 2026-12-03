'use client';
import React, { useState } from 'react';
import { get, post, qs } from './api';
import { Badge, Confirm, Empty, ErrorBox, FIELD_LABEL, Modal, SEM_LABEL, Skeleton, dt, useLoad, useToast } from './ui';

const ST: Record<string, [string, string]> = { pending: ['Chờ xử lý', '#c98a00'], reviewing: ['Đang xem xét', '#0b6fc2'], resolved: ['Đã giải quyết', '#0e9f8e'], rejected: ['Không chấp nhận', '#d6403a'], cancelled: ['Đã huỷ', '#8aa0b8'] };

export function InquiryModal({ ctx, subjects, init, onClose, onSaved }: any) {
    const toast = useToast();
    const [sem, setSem] = useState<number>(init?.semester || (ctx.sem === 2 ? 2 : 1));
    const [sub, setSub] = useState<string>(init?.subject_id ? String(init.subject_id) : '');
    const [field, setField] = useState<string>(init?.field || 'tbm');
    const [kind, setKind] = useState<string>('inquiry');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const send = async () => {
        if (!sub) return toast('Hãy chọn môn học', 'err');
        setBusy(true);
        try {
            const r = await post('/inquiries', { year_id: ctx.yearId, semester: sem, subject_id: Number(sub), field, kind, reason });
            toast(r.message || 'Đã gửi', 'ok'); onSaved && onSaved(); onClose();
        } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
    };
    return (
        <Modal title="✉️ Gửi thắc mắc về điểm" sub="Giáo vụ / giáo viên sẽ phản hồi, bạn nhận thông báo trong hệ thống" onClose={onClose}
               footer={<><button className="sg-btn ghost" onClick={onClose}>Huỷ</button><button className="sg-btn primary" disabled={busy} onClick={send}>{busy ? 'Đang gửi…' : 'Gửi thắc mắc'}</button></>}>
            <div className="sg-field"><label>Loại</label>
                <div className="sg-seg"><button className={kind === 'inquiry' ? 'on' : ''} onClick={() => setKind('inquiry')}>Thắc mắc</button><button className={kind === 'recheck' ? 'on' : ''} onClick={() => setKind('recheck')}>Phúc khảo</button></div></div>
            <div className="sg-grid sg-g2">
                <div className="sg-field"><label>Học kỳ</label><select className="sg-select" value={sem} onChange={(e) => setSem(Number(e.target.value))}><option value={1}>Học kỳ 1</option><option value={2}>Học kỳ 2</option></select></div>
                <div className="sg-field"><label>Cột điểm</label><select className="sg-select" value={field} onChange={(e) => setField(e.target.value)}>{Object.entries(FIELD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            </div>
            <div className="sg-field"><label>Môn học</label><select className="sg-select" style={{ width: '100%' }} value={sub} onChange={(e) => setSub(e.target.value)}>
                <option value="">— Chọn môn —</option>{(subjects || []).map((s: any) => <option key={s.subject_id} value={s.subject_id}>{s.name}</option>)}</select></div>
            <div className="sg-field"><label>Nội dung (tối thiểu 10 ký tự)</label><textarea className="sg-area" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="VD: Em thấy điểm giữa kỳ môn Toán chưa khớp với bài đã làm, mong thầy/cô kiểm tra lại." /><div className="sg-muted" style={{ fontSize: 12.5, textAlign: 'right' }}>{reason.length}/500</div></div>
        </Modal>
    );
}

export default function Inquiries({ ctx }: { ctx: any }) {
    const toast = useToast();
    const { data, loading, error, reload } = useLoad(() => get('/inquiries'), []);
    const subs = useLoad(() => get('/grades' + qs({ year_id: ctx.yearId, semester: 1 })), [ctx.yearId]);
    const [open, setOpen] = useState<any>(null);
    const [cancel, setCancel] = useState<any>(null);
    const list: any[] = data?.data || [];
    const doCancel = async () => {
        try { const r = await post(`/inquiries/${cancel.id}/cancel`); toast(r.message, 'ok'); setCancel(null); reload(); ctx.reloadMeta(); } catch (e: any) { toast(e.message, 'err'); }
    };
    return (
        <div className="sg-grid">
            <div className="sg-card sg-row" style={{ justifyContent: 'space-between' }}>
                <div><h3 style={{ margin: 0 }}>✉️ Thắc mắc & phúc khảo điểm</h3><div className="sg-muted">Gửi trực tiếp tới Giáo vụ; kết quả hiện ở tab Thông báo.</div></div>
                <button className="sg-btn primary" onClick={() => setOpen({})}>＋ Gửi thắc mắc mới</button>
            </div>
            {loading ? <Skeleton h={220} /> : error ? <ErrorBox msg={error} onRetry={reload} /> : !list.length ? (
                <div className="sg-card"><Empty icon="✉️" title="Bạn chưa gửi thắc mắc nào" text="Thấy điểm chưa đúng? Hãy gửi thắc mắc để được kiểm tra." /></div>
            ) : list.map((q) => {
                const [lab, col] = ST[q.status] || [q.status, '#5b7189'];
                return (
                    <div key={q.id} className="sg-card sg-goal" style={{ ['--c' as any]: col }}>
                        <div className="sg-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                            <div><b>{q.subject}</b> · {SEM_LABEL[q.semester]} · {FIELD_LABEL[q.field] || q.field}{q.current_value ? <> (điểm hiện tại <b>{q.current_value}</b>)</> : null}
                                <div className="sg-muted" style={{ fontSize: 13 }}>{q.kind === 'recheck' ? 'Phúc khảo' : 'Thắc mắc'} · gửi {dt(q.created_at)}</div></div>
                            <Badge text={lab} color={col} />
                        </div>
                        <div style={{ margin: '10px 0' }}>{q.reason}</div>
                        {q.response ? <div className="sg-ins info" style={{ cursor: 'default' }}><i>↩</i><div><b>{q.responder || 'Nhà trường'}</b> phản hồi: {q.response}</div></div> : null}
                        {['pending', 'reviewing'].includes(q.status) ? <button className="sg-btn sm danger" style={{ marginTop: 10 }} onClick={() => setCancel(q)}>Huỷ thắc mắc</button> : null}
                    </div>
                );
            })}
            {open ? <InquiryModal ctx={ctx} subjects={subs.data?.data?.rows} init={open} onClose={() => setOpen(null)} onSaved={() => { reload(); ctx.reloadMeta(); }} /> : null}
            {cancel ? <Confirm title="Huỷ thắc mắc?" danger okText="Huỷ thắc mắc" text="Thắc mắc sẽ bị đóng, bạn có thể gửi lại sau." onOk={doCancel} onCancel={() => setCancel(null)} /> : null}
        </div>
    );
}