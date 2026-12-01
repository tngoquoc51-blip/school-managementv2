'use client';

import { useEffect, useState } from 'react';
import { adminTimetable } from '@/services/adminTimetable';
import { Modal } from '@/modules/admin/components/ui/Modal';
import { useToast } from '@/modules/admin/components/ui/Toast';
import { Badge, Empty, Field, Spinner } from '@/modules/admin/exams/ui';
import { dmy, errMsg } from '@/modules/admin/exams/lib';
import { REQ_KIND, REQ_STATUS } from './lib';
import type { TtCtx } from './types';

export default function RequestsTab({ ctx }: { ctx: TtCtx }) {
    const toast = useToast();
    const [status, setStatus] = useState('pending');
    const [d, setD] = useState<any>(null);
    const [act, setAct] = useState<any>(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => { setD(null); adminTimetable.requests(status).then(setD).catch((e) => { toast.error('Không tải được yêu cầu', errMsg(e)); setD({ items: [], counts: {} }); }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [status, ctx.tick]);

    const run = async () => {
        setBusy(true);
        try { await adminTimetable.review(act.row.id, act.action, act.note); toast.success(act.action === 'approve' ? 'Đã duyệt yêu cầu' : 'Đã từ chối yêu cầu', act.row.teacher); setAct(null); ctx.bump(); }
        catch (e) { toast.error('Không xử lý được', errMsg(e)); }
        setBusy(false);
    };
    const c = d?.counts || {};
    const tabs: [string, string][] = [['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['cancelled', 'Đã hủy'], ['all', 'Tất cả']];
    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="ex-card"><div className="tt-sub">{tabs.map(([k, l]) => <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{l}{c[k] != null ? ` (${c[k]})` : ''}</button>)}</div></div>
            {!d ? <Spinner /> : d.items.length === 0 ? <div className="ex-card"><Empty icon="swap" title="Không có yêu cầu" text="Yêu cầu đổi tiết, dạy bù, báo vắng, đổi phòng do giáo viên gửi từ cổng giáo viên sẽ hiện ở đây." /></div> : (
                <div className="ex-tw"><table className="ex-t"><thead><tr><th>Giáo viên</th><th>Loại</th><th>Tiết gốc</th><th>Đề nghị</th><th>Lý do</th><th>Trạng thái</th><th /></tr></thead><tbody>
                {d.items.map((r: any) => (
                    <tr key={r.id}>
                        <td><b>{r.teacher}</b><small>Lớp {r.class_name} · {r.subject}</small></td>
                        <td><Badge tone="indigo">{REQ_KIND[r.kind] || r.kind}</Badge></td>
                        <td>{dmy(r.att_date)}<small>Tiết {r.period}</small></td>
                        <td>{r.to_date ? <>{dmy(r.to_date)}<small>Tiết {r.to_period ?? '—'}</small></> : r.to_room ? `Phòng ${r.to_room}` : '—'}</td>
                        <td style={{ maxWidth: 260 }}>{r.reason}{r.review_note && <small>Phản hồi: {r.review_note}</small>}</td>
                        <td><Badge tone={REQ_STATUS[r.status]?.tone || 'slate'}>{REQ_STATUS[r.status]?.label}</Badge></td>
                        <td><div className="ex-acts">{r.status === 'pending' && <><button className="ex-btn sm ok" onClick={() => setAct({ row: r, action: 'approve', note: '' })}>Duyệt</button><button className="ex-btn sm dng" onClick={() => setAct({ row: r, action: 'reject', note: '' })}>Từ chối</button></>}</div></td>
                    </tr>))}
                </tbody></table></div>
            )}
            <Modal open={!!act} onClose={() => setAct(null)} title={act?.action === 'approve' ? 'Duyệt yêu cầu' : 'Từ chối yêu cầu'} subtitle={act ? `${act.row.teacher} · ${REQ_KIND[act.row.kind]} · Lớp ${act.row.class_name}` : ''}
                   footer={<><button className="a-btn" onClick={() => setAct(null)}>Hủy</button><button className="a-btn pri" onClick={run} disabled={busy || (act?.action === 'reject' && (act?.note || '').trim().length < 3)}>{busy ? 'Đang xử lý…' : 'Xác nhận'}</button></>}>
                <div className="ex ex-form" style={{ minHeight: 0 }}><Field label={act?.action === 'reject' ? 'Lý do từ chối (bắt buộc)' : 'Ghi chú cho giáo viên'}><textarea className="ex-in" maxLength={400} value={act?.note || ''} onChange={(e) => setAct({ ...act, note: e.target.value })} /></Field></div>
            </Modal>
        </div>
    );
}