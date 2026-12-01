'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { dgApi, fmtDT, LOG_ACTION, PageProps, useData } from './api';

export default function Logs({ tick, openDetail }: PageProps) {
    const [action, setAction] = useState(''); const [q, setQ] = useState(''); const [qq, setQq] = useState('');
    useEffect(() => { const t = setTimeout(() => setQq(q), 300); return () => clearTimeout(t); }, [q]);
    const { data: d, loading, err } = useData(() => dgApi.logs({ action, q: qq }), [action, qq, tick]);
    return (
        <Card icon="file" title="Nhật ký ủy quyền" desc="Mọi thao tác tạo, sửa, gia hạn, thu hồi và đổi quy tắc đều được ghi lại, không thể xóa từ giao diện" flush>
            <div className="dg-bar">
                <div className="dg-seg">{[['', 'Tất cả'], ['create', 'Tạo mới'], ['update', 'Cập nhật'], ['extend', 'Gia hạn'], ['revoke', 'Thu hồi'], ['setting', 'Quy tắc']].map(([k, l]) => <button key={k} className={action === k ? 'on' : ''} onClick={() => setAction(k)}>{l}</button>)}</div>
                <input className="st-in grow" placeholder="Tìm theo người thao tác, mã UQ, nội dung" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {err ? <div className="st-alert bad" style={{ margin: 14 }}><Icon name="alert" /> {err}</div> : loading && !d ? <div style={{ padding: 14 }}><Skeleton rows={3} /></div> : d.items.length === 0 ? <Empty icon="file" text="Không có bản ghi nào" /> : (
                <div className="st-tw"><table className="st-table dg-tbl"><thead><tr><th>Thời gian</th><th>Thao tác</th><th>Mã</th><th>Người thực hiện</th><th>Nội dung</th></tr></thead><tbody>
                {d.items.map((l: any) => { const a = LOG_ACTION[l.action] || [l.action, '']; return (
                    <tr key={l.id}><td style={{ whiteSpace: 'nowrap' }}>{fmtDT(l.created_at)}</td><td><Badge kind={a[1] as any}>{a[0]}</Badge></td>
                        <td>{l.delegation_id ? <span className="dg-code" style={{ cursor: 'pointer' }} onClick={() => openDetail(l.delegation_id)}>{l.code || `#${l.delegation_id}`}</span> : '—'}</td><td>{l.actor_name}</td><td>{l.detail}</td></tr>); })}
                </tbody></table></div>)}
        </Card>
    );
}