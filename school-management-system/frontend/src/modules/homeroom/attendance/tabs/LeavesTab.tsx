'use client';

import { useCallback, useEffect, useState } from 'react';
import a from '../attendance.module.css';
import { Avatar, Badge, Empty, Field, Modal, Spinner } from '../../students/ui';
import { useNotify } from '../../students/notify';
import { attApi, errText } from '../api';
import { dmy, dt, LEAVE_STATUS, LEAVE_TYPE } from '../format';
import { Ico, StatCard } from '../ui';
import type { LeaveRow, LeavesResponse } from '../types';

export default function LeavesTab({ version, onChanged, onOpen }: { version: number; onChanged: () => void; onOpen: (id: number) => void }) {
    const n = useNotify();
    const [data, setData] = useState<LeavesResponse | null>(null);
    const [status, setStatus] = useState<string>('pending');
    const [loading, setLoading] = useState(true);
    const [rv, setRv] = useState<{ row: LeaveRow; decision: 'approve' | 'reject' } | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try { setData(await attApi.leaves(status || undefined)); } catch (e) { n.error(errText(e)); } finally { setLoading(false); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status]);
    useEffect(() => { load(); }, [load, version]);

    const submit = async () => {
        if (!rv) return;
        if (rv.decision === 'reject' && note.trim().length < 3) return n.warn('Hãy ghi lý do từ chối để học sinh biết.');
        setBusy(true);
        try {
            const r = await attApi.reviewLeave(rv.row.id, rv.decision, note.trim() || undefined);
            n.success(r.message || (rv.decision === 'approve' ? 'Đã duyệt đơn xin nghỉ.' : 'Đã từ chối đơn xin nghỉ.'));
            if (rv.decision === 'approve') {
                try {
                    const ap = await attApi.applyLeave(rv.row.id);
                    if (ap.updated) n.info(ap.message, 'Đồng bộ điểm danh');
                } catch { /* không bắt buộc */ }
            }
            setRv(null); setNote('');
            await load(); onChanged();
        } catch (e) {
            n.error(errText(e));
        } finally { setBusy(false); }
    };

    const apply = async (row: LeaveRow) => {
        try { const r = await attApi.applyLeave(row.id); n.success(r.message); onChanged(); } catch (e) { n.error(errText(e)); }
    };

    const c = data?.counts || {};
    const tabs: [string, string][] = [['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['', 'Tất cả']];

    return (
        <>
            <div className={a.stats}>
                <StatCard icon="inbox" tone="warn" value={c.pending ?? 0} label="Chờ duyệt" onClick={() => setStatus('pending')} active={status === 'pending'} />
                <StatCard icon="check" tone="ok" value={c.approved ?? 0} label="Đã duyệt" onClick={() => setStatus('approved')} active={status === 'approved'} />
                <StatCard icon="xmark" tone="bad" value={c.rejected ?? 0} label="Từ chối" onClick={() => setStatus('rejected')} active={status === 'rejected'} />
                <StatCard icon="leave" tone="mut" value={Object.values(c).reduce((s, v) => s + Number(v), 0)} label="Tổng số đơn" onClick={() => setStatus('')} active={status === ''} />
            </div>
            <section className={a.panel}>
                <div className={a.panelHead}>
                    <div><h3>Đơn xin nghỉ của lớp</h3><span className={a.sub}>Duyệt xong, hệ thống tự chuyển các buổi đã vắng sang “có phép”</span></div>
                    <div className={a.dateNav}>{tabs.map(([k, l]) => <button key={k} type="button" className={`${a.chip} ${status === k ? a.statOn : ''}`} onClick={() => setStatus(k)}>{l}</button>)}</div>
                </div>
                {loading && !data ? <Spinner /> : !data?.data.length ? <Empty icon="leave" title="Không có đơn xin nghỉ" text="Khi học sinh gửi đơn, đơn sẽ hiện ở đây." /> : data.data.map((l) => (
                    <div key={l.id} className={a.leaveItem}>
                        <Avatar name={l.full_name} gender={null as any} size={40} />
                        <div className={a.leaveMain}>
                            <b>{l.full_name}</b> <span className={a.dim}>· {l.code}</span> <Badge tone={LEAVE_STATUS[l.status].tone}>{LEAVE_STATUS[l.status].label}</Badge>
                            <p><Ico name="calendar" size={13} /> {dmy(l.from_date)}{l.to_date !== l.from_date && ` → ${dmy(l.to_date)}`} · {LEAVE_TYPE[l.leave_type] || l.leave_type}</p>
                            <p>“{l.reason}”</p>
                            {l.reviewer_note && <p className={a.dim}>Ghi chú duyệt: {l.reviewer_note} {l.reviewed_at && `(${dt(l.reviewed_at)})`}</p>}
                        </div>
                        <div className={a.alertActs}>
                            <button type="button" className={`${a.btnGhost} ${a.btnSm}`} onClick={() => onOpen(l.student_id)}>Hồ sơ</button>
                            {l.status === 'pending' && <>
                                <button type="button" className={`${a.btnPrimary} ${a.btnOk} ${a.btnSm}`} onClick={() => { setRv({ row: l, decision: 'approve' }); setNote(''); }}><Ico name="check" size={14} /> Duyệt</button>
                                <button type="button" className={`${a.btnGhost} ${a.btnSm}`} style={{ color: 'var(--bad)' }} onClick={() => { setRv({ row: l, decision: 'reject' }); setNote(''); }}>Từ chối</button>
                            </>}
                            {l.status === 'approved' && <button type="button" className={`${a.btnSoft} ${a.btnSm}`} onClick={() => apply(l)}>Đồng bộ điểm danh</button>}
                        </div>
                    </div>
                ))}
            </section>

            {rv && (
                <Modal title={rv.decision === 'approve' ? 'Duyệt đơn xin nghỉ' : 'Từ chối đơn xin nghỉ'} subtitle={`${rv.row.full_name} · ${dmy(rv.row.from_date)} → ${dmy(rv.row.to_date)}`} onClose={() => setRv(null)} width={480}
                       footer={<>
                           <button type="button" className={a.btnGhost} onClick={() => setRv(null)}>Hủy</button>
                           <button type="button" className={`${a.btnPrimary} ${rv.decision === 'approve' ? a.btnOk : ''}`} disabled={busy} onClick={submit}>{busy ? 'Đang xử lý…' : rv.decision === 'approve' ? 'Duyệt đơn' : 'Từ chối'}</button>
                       </>}>
                    <div className={a.formBox}>
                        <Field label={rv.decision === 'approve' ? 'Ghi chú (không bắt buộc)' : 'Lý do từ chối'}>
                            <textarea className={a.textarea} value={note} onChange={(e) => setNote(e.target.value)} />
                        </Field>
                    </div>
                </Modal>
            )}
        </>
    );
}