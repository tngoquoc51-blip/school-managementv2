'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, Empty, Icon, Segmented, Skeleton, ago, fmtDate } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { ReqRow, T } from './lib';

const KIND: Record<string, string> = { swap: 'Đổi tiết', makeup: 'Dạy bù', absent: 'Báo nghỉ', room: 'Đổi phòng' };
const ST: Record<string, string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã từ chối', cancelled: 'Đã hủy' };

export default function Requests({ rk, onDone }: { rk: number; onDone: () => void }) {
    const { toast, confirm } = useFeedback();
    const [status, setStatus] = useState('pending');
    const [rows, setRows] = useState<ReqRow[] | null>(null);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [err, setErr] = useState('');
    const load = useCallback(() => { setErr(''); T.requests(status).then((r) => { setRows(r.rows); setCounts(r.counts); }).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e.message : 'Không tải được.'); }); }, [status]);
    useEffect(() => { load(); }, [load, rk]);

    const decide = async (r: ReqRow, d: 'approve' | 'reject') => {
        const c = await confirm(d === 'approve'
            ? { title: 'Duyệt yêu cầu này?', text: `${r.teacher} xin ${(KIND[r.kind] ?? r.kind).toLowerCase()} lớp ${r.class_name}. Giáo viên sẽ nhận thông báo. Sau khi duyệt, bạn nhớ chỉnh thời khóa biểu cho khớp.`, confirmLabel: 'Duyệt', tone: 'primary', input: { label: 'Ghi chú (không bắt buộc)' } }
            : { title: 'Từ chối yêu cầu', text: 'Giáo viên sẽ nhận được lý do từ chối.', confirmLabel: 'Từ chối', tone: 'danger', input: { label: 'Lý do từ chối', required: true } });
        if (!c.ok) return;
        try { await T.review(r.id, d, c.value || undefined); toast({ tone: 'success', title: d === 'approve' ? 'Đã duyệt yêu cầu' : 'Đã từ chối yêu cầu', text: 'Giáo viên đã nhận thông báo.' }); load(); onDone(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa xử lý được', text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' }); }
    };

    return (
        <div className="tt-reqs">
            <div className="gn-toolbar sub"><Segmented value={status} onChange={setStatus} options={[{ v: 'pending', label: `Chờ duyệt (${counts.pending ?? 0})` }, { v: 'approved', label: 'Đã duyệt' }, { v: 'rejected', label: 'Từ chối' }, { v: 'all', label: 'Tất cả' }]} /></div>
            {err ? <Empty icon="alert" title="Không tải được" text={err} /> : !rows ? <Skeleton rows={3} h={110} /> : rows.length === 0 ? <Empty icon="inbox" title="Không có yêu cầu" text="Yêu cầu đổi tiết, dạy bù, báo nghỉ, đổi phòng của giáo viên sẽ hiện tại đây." /> : (
                <div className="gn-cards">
                    {rows.map((r) => (
                        <article key={r.id} className="gn-card" style={{ cursor: 'default' }}>
                            <div className="gn-card-top"><span className="gn-chip">{KIND[r.kind] ?? r.kind}</span><span className={`gn-badge st-${r.status === 'pending' ? 'submitted' : r.status === 'approved' ? 'approved' : r.status === 'rejected' ? 'returned' : 'draft'}`}><i />{ST[r.status] ?? r.status}</span></div>
                            <h4>{r.teacher}</h4>
                            <p className="gn-card-sub">Lớp {r.class_name} · {r.subject} · {fmtDate(r.att_date)} tiết {r.period}{r.to_date ? ` → ${fmtDate(r.to_date)} tiết ${r.to_period}` : ''}{r.to_room ? ` · phòng ${r.to_room}` : ''}</p>
                            <p className="tt-reason">“{r.reason}”</p>
                            {r.review_note && <p className="gn-card-warn"><Icon n="comment" s={14} />{r.review_note}</p>}
                            <div className="gn-card-foot"><span className="gn-mu">Gửi {ago(r.created_at)}</span>
                                {r.status === 'pending' && <span className="gn-card-tools"><Btn size="sm" kind="danger" onClick={() => decide(r, 'reject')}>Từ chối</Btn><Btn size="sm" kind="primary" icon="check" onClick={() => decide(r, 'approve')}>Duyệt</Btn></span>}
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </div>
    );
}