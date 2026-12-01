'use client';

import { useState } from 'react';
import s from '../students.module.css';
import { dtvn, dvn, LEAVE_STATUS, LEAVE_TYPE } from '../format';
import { errText, hrApi } from '../api';
import { useNotify } from '../notify';
import type { LeaveRow, StudentDetail } from '../types';
import { RejectDialog } from '../components/dialogs';
import { Badge, Empty, Icon } from '../ui';

interface Props {
    d: StudentDetail;
    onChanged: () => void;
}

export default function LeavesTab({ d, onChanged }: Props) {
    const nt = useNotify();
    const [busy, setBusy] = useState<number | null>(null);
    const [rejecting, setRejecting] = useState<LeaveRow | null>(null);

    const approve = async (l: LeaveRow) => {
        const ok = await nt.confirm({
            title: 'Duyệt đơn xin nghỉ?',
            text: `Các buổi vắng không phép của ${d.student.full_name} từ ${dvn(l.from_date)} đến ${dvn(l.to_date)} sẽ được chuyển thành vắng có phép.`,
            confirmLabel: 'Duyệt đơn',
        });
        if (!ok) return;
        setBusy(l.id);
        try {
            const r = await hrApi.reviewLeave(l.id, 'approve');
            nt.success(r.message || 'Đã duyệt đơn xin nghỉ.');
            onChanged();
        } catch (e) { nt.error(errText(e)); } finally { setBusy(null); }
    };

    const reject = async (l: LeaveRow, note: string) => {
        setBusy(l.id);
        try {
            const r = await hrApi.reviewLeave(l.id, 'reject', note);
            nt.success(r.message || 'Đã từ chối đơn xin nghỉ.');
            setRejecting(null);
            onChanged();
        } catch (e) { nt.error(errText(e)); } finally { setBusy(null); }
    };

    if (!d.leaves.length) {
        return <Empty icon="leave" title="Chưa có đơn xin nghỉ" text="Khi học sinh hoặc phụ huynh gửi đơn xin nghỉ, đơn sẽ hiện ở đây để bạn duyệt." />;
    }

    return (
        <div className={s.colWide}>
            <section className={s.block}>
                <h4><Icon name="leave" size={16} />Đơn xin nghỉ <span className={s.count}>{d.leaves.length}</span></h4>
                <ul className={s.leaves}>
                    {d.leaves.map((l) => {
                        const st = LEAVE_STATUS[l.status] ?? { label: l.status, tone: 'mut' as const };
                        return (
                            <li key={l.id} className={l.status === 'pending' ? s.leavePending : ''}>
                                <div className={s.leaveMain}>
                                    <div className={s.leaveHead}>
                                        <b>{LEAVE_TYPE[l.leave_type] ?? 'Xin nghỉ'}</b>
                                        <Badge tone={st.tone}>{st.label}</Badge>
                                    </div>
                                    <p className={s.leaveDates}>
                                        <Icon name="calendar" size={14} />
                                        {l.from_date === l.to_date ? dvn(l.from_date) : `${dvn(l.from_date)} → ${dvn(l.to_date)}`}
                                    </p>
                                    {l.reason && <p>{l.reason}</p>}
                                    {l.reviewer_note && <p className={s.dim}>Ý kiến giáo viên: {l.reviewer_note}</p>}
                                    {l.reviewed_at && <small className={s.dim}>Xử lý lúc {dtvn(l.reviewed_at)}</small>}
                                </div>
                                {l.status === 'pending' && (
                                    <div className={s.rowBtns}>
                                        <button type="button" className={s.btnPrimary} disabled={busy === l.id} onClick={() => approve(l)}><Icon name="check" size={15} />Duyệt</button>
                                        <button type="button" className={s.btnDangerGhost} disabled={busy === l.id} onClick={() => setRejecting(l)}><Icon name="xmark" size={15} />Từ chối</button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </section>

            {rejecting && (
                <RejectDialog studentName={d.student.full_name} busy={busy === rejecting.id} onClose={() => setRejecting(null)} onSubmit={(note) => reject(rejecting, note)} />
            )}
        </div>
    );
}