'use client';

import { useState } from 'react';
import s from '../portal.module.css';
import { api, errorMessage, fieldErrors } from '../api';
import { useLoad } from '../hooks';
import { addDays, fmtDate, fmtDateTime, today } from '../format';
import type { Leave } from '../types';
import { Card, Empty, ErrorBox, Ico, Modal, Pill, Skeleton, useFb } from '../ui';

const TYPE = { sick: 'Con ốm', family: 'Việc gia đình', other: 'Lý do khác' } as const;
const STATUS: Record<Leave['status'], { l: string; t: 'warn' | 'good' | 'bad' | 'mute' }> = {
    pending: { l: 'Chờ GVCN duyệt', t: 'warn' }, approved: { l: 'Đã được duyệt', t: 'good' }, rejected: { l: 'Không được duyệt', t: 'bad' }, cancelled: { l: 'Đã hủy', t: 'mute' },
};

export default function LeavesView({ childId, refreshKey, onChanged }: { childId: number; refreshKey: number; onChanged: () => void }) {
    const fb = useFb();
    const { data: d, err, reload } = useLoad(() => api.leaves(childId), [childId, refreshKey]);
    const [open, setOpen] = useState(false);
    const [f, setF] = useState({ from_date: today(), to_date: today(), leave_type: 'sick', reason: '' });
    const [errs, setErrs] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={6} />;

    const submit = async () => {
        setBusy(true); setErrs({});
        try {
            await api.createLeave(childId, f);
            fb.success('Đã gửi đơn xin nghỉ', 'GVCN sẽ duyệt và phản hồi cho phụ huynh.');
            setOpen(false); setF({ from_date: today(), to_date: today(), leave_type: 'sick', reason: '' }); reload(); onChanged();
        } catch (e) { setErrs(fieldErrors(e)); fb.error('Chưa gửi được đơn', errorMessage(e)); } finally { setBusy(false); }
    };
    const cancel = async (l: Leave) => {
        if (!(await fb.confirm({ title: 'Hủy đơn xin nghỉ?', message: `Đơn nghỉ từ ${fmtDate(l.from_date)} đến ${fmtDate(l.to_date)} sẽ bị hủy.`, confirmLabel: 'Hủy đơn', danger: true }))) return;
        try { await api.cancelLeave(childId, l.id); fb.success('Đã hủy đơn'); reload(); onChanged(); } catch (e) { fb.error('Không hủy được', errorMessage(e)); }
    };

    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <div className={s.chips}>
                    <Pill tone="warn">{d.counts.pending} chờ duyệt</Pill><Pill tone="good">{d.counts.approved} đã duyệt</Pill><Pill tone="bad">{d.counts.rejected} không duyệt</Pill>
                </div>
                <span className={s.spacer} />
                <button className={s.btnPrimary} onClick={() => setOpen(true)}><Ico name="plus" size={16} /> Viết đơn xin nghỉ</button>
            </div>

            <Card title="Đơn xin nghỉ phép" icon="clipboard">
                {d.items.length === 0 ? <Empty text="Chưa có đơn xin nghỉ nào." icon="clipboard" /> : (
                    <ul className={s.leaveList}>
                        {d.items.map((l) => (
                            <li key={l.id}>
                                <div className={s.leaveMain}>
                                    <b>{fmtDate(l.from_date)}{l.to_date !== l.from_date ? ` → ${fmtDate(l.to_date)}` : ''} <small>({l.days} ngày)</small></b>
                                    <span>{TYPE[l.type]} · {l.reason}</span>
                                    <small>Gửi lúc {fmtDateTime(l.created_at)}{l.reviewed_by ? ` · ${l.reviewed_by} xử lý lúc ${fmtDateTime(l.reviewed_at)}` : ''}</small>
                                    {l.review_note && <em>“{l.review_note}”</em>}
                                </div>
                                <div className={s.leaveSide}><Pill tone={STATUS[l.status].t}>{STATUS[l.status].l}</Pill>{l.can_cancel && <button className={s.link} onClick={() => cancel(l)}>Hủy đơn</button>}</div>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>

            {open && (
                <Modal title="Đơn xin nghỉ học" onClose={() => setOpen(false)}>
                    <div className={s.form}>
                        <label>Từ ngày<input type="date" value={f.from_date} min={addDays(today(), -1)} onChange={(e) => setF({ ...f, from_date: e.target.value, to_date: e.target.value > f.to_date ? e.target.value : f.to_date })} />{errs.from_date && <em>{errs.from_date}</em>}</label>
                        <label>Đến ngày<input type="date" value={f.to_date} min={f.from_date} onChange={(e) => setF({ ...f, to_date: e.target.value })} />{errs.to_date && <em>{errs.to_date}</em>}</label>
                        <label className={s.wide}>Loại lý do
                            <select value={f.leave_type} onChange={(e) => setF({ ...f, leave_type: e.target.value })}>{Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                        <label className={s.wide}>Lý do cụ thể<textarea rows={4} value={f.reason} maxLength={500} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="VD: Con bị sốt cao, xin phép cho con nghỉ ở nhà theo dõi sức khỏe." />{errs.reason && <em>{errs.reason}</em>}</label>
                    </div>
                    <div className={s.actions}><button className={s.btnGhost} onClick={() => setOpen(false)}>Đóng</button><button className={s.btnPrimary} disabled={busy || f.reason.trim().length < 10} onClick={submit}>Gửi đơn</button></div>
                </Modal>
            )}
        </div>
    );
}