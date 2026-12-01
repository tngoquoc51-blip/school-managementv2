'use client';
import { useCallback, useEffect, useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { ACTION, fmtDateTime, logSummary } from './format';
import { Empty, Icon, Pager, Skeleton, useDebounced, useUI } from './ui';
import type { LogRow, Paged } from './types';

const GROUPS: [string, string][] = [['', 'Mọi hoạt động'], ['campaign', 'Đợt tham gia'], ['enrollment', 'Hồ sơ học sinh'], ['payment', 'Thu tiền'], ['submission', 'Bảng kê nộp BHXH'], ['card', 'Thẻ BHYT'], ['reminder', 'Nhắc phụ huynh'], ['group', 'Nhóm đối tượng'], ['settings', 'Cấu hình']];

export default function LogsTab() {
    const { campaign, tick } = useBh();
    const { toast } = useUI();
    const [q, setQ] = useState('');
    const dq = useDebounced(q, 300);
    const [action, setAction] = useState('');
    const [page, setPage] = useState(1);
    const [res, setRes] = useState<Paged<LogRow> | null>(null);

    const load = useCallback(async () => {
        try { setRes(await bApi.logs({ campaign_id: campaign?.id, q: dq, action, page, per_page: 30 })); }
        catch (e) { toast('error', 'Không tải được nhật ký', errMsg(e)); }
    }, [campaign, dq, action, page, toast]);
    useEffect(() => { load(); }, [load, tick]);

    return (
        <div>
            <div className="bh-bar2">
                <div className="bh-search"><Icon n="search" /><input className="bh-input" placeholder="Tìm người thao tác, học sinh…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Tìm nhật ký" /></div>
                <select className="bh-sel" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Loại hoạt động">{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
            <div className="bh-card flush">
                {!res ? <Skeleton rows={8} /> : res.data.length === 0 ? <Empty icon="list" title="Chưa có hoạt động nào" hint="Mọi thao tác trong module Bảo hiểm y tế đều được ghi lại tại đây." /> : (
                    <>
                        <div className="bh-tablewrap"><table className="bh-table">
                            <thead><tr><th>Thời gian</th><th>Hoạt động</th><th>Học sinh</th><th>Chi tiết</th><th>Người thao tác</th></tr></thead>
                            <tbody>{res.data.map((l) => (
                                <tr key={l.id}>
                                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(l.created_at)}</td>
                                    <td><b>{ACTION[l.action] || l.action}</b></td>
                                    <td>{l.full_name ? <>{l.full_name}<div className="bh-sub">{l.student_code}</div></> : '—'}</td>
                                    <td className="bh-sub" style={{ maxWidth: 420 }}>{logSummary(l.detail) || '—'}</td>
                                    <td>{l.actor}<div className="bh-sub">{l.ip}</div></td>
                                </tr>
                            ))}</tbody>
                        </table></div>
                        <Pager page={res.page} last={res.last_page} total={res.total} onPage={setPage} unit="dòng" />
                    </>
                )}
            </div>
        </div>
    );
}