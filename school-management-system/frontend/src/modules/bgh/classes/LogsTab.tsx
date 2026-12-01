'use client';
import { useCallback, useEffect, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { ACTION, fmtDateTime, logSummary } from './format';
import { Empty, Icon, Pager, Skeleton, useDebounced, useUI } from './ui';
import type { LogRow, Paged } from './types';

const GROUPS: [string, string][] = [['', 'Mọi hoạt động'], ['class', 'Lớp học'], ['homeroom', 'Chủ nhiệm'], ['subject', 'Giáo viên bộ môn'], ['student', 'Chuyển lớp'], ['note', 'Chỉ đạo/ghi chú'], ['flag', 'Cờ theo dõi'], ['settings', 'Cấu hình']];

export default function LogsTab() {
    const { tick } = useBc();
    const { toast } = useUI();
    const [q, setQ] = useState('');
    const dq = useDebounced(q, 300);
    const [action, setAction] = useState('');
    const [page, setPage] = useState(1);
    const [res, setRes] = useState<Paged<LogRow> | null>(null);
    const load = useCallback(async () => { try { setRes(await cApi.logs({ q: dq, action, page, per_page: 30 })); } catch (e) { toast('error', 'Không tải được nhật ký', errMsg(e)); } }, [dq, action, page, toast]);
    useEffect(() => { load(); }, [load, tick]);
    return (
        <div>
            <div className="bc-bar2">
                <div className="bc-search"><Icon n="search" /><input className="bc-input" placeholder="Tìm người thao tác, lớp, học sinh…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Tìm nhật ký" /></div>
                <select className="bc-sel" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Loại hoạt động">{GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
            <div className="bc-card flush">
                {!res ? <Skeleton rows={8} /> : res.data.length === 0 ? <Empty icon="list" title="Chưa có hoạt động nào" hint="Mọi thao tác của Ban giám hiệu trên lớp học đều được ghi lại tại đây." /> : (
                    <>
                        <div className="bc-tablewrap"><table className="bc-table">
                            <thead><tr><th>Thời gian</th><th>Hoạt động</th><th>Lớp</th><th>Học sinh</th><th>Chi tiết</th><th>Người thao tác</th></tr></thead>
                            <tbody>{res.data.map((l) => <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(l.created_at)}</td><td><b>{ACTION[l.action] || l.action}</b></td><td>{l.class_name || '—'}</td><td>{l.student_name || '—'}</td><td className="bc-sub" style={{ maxWidth: 420 }}>{logSummary(l.detail) || '—'}</td><td>{l.actor}<div className="bc-sub">{l.ip}</div></td></tr>)}</tbody>
                        </table></div>
                        <Pager page={res.page} last={res.last_page} total={res.total} onPage={setPage} unit="dòng" />
                    </>
                )}
            </div>
        </div>
    );
}