'use client';
import React, { useState } from 'react';
import { qs, fmtDateTime, ACTION, ROLE_LABEL } from '../_lib/cs';
import { Card, Chip, Empty, ErrorBox, Loading, Pager, useApi } from '../../periods/_components/ui';
import { ClosingNav, Crumb } from '../_components/Nav';

export default function CloseLog() {
    const [action, setAction] = useState(''); const [page, setPage] = useState(1);
    const { data, err, loading, reload } = useApi<any>(`closing/log?${qs({ action, page })}`);
    return (
        <div className="cs">
            <header className="pd-head"><div><Crumb items={['Kế toán', ['Khóa sổ kỳ kế toán', '/accountant/closing'], 'Nhật ký khóa sổ']} /><h1>Nhật ký khóa sổ</h1><p>Mọi lần khóa, mở lại, kiểm tra toàn vẹn, điều chỉnh, đổi cấu hình đều được ghi lại, không thể sửa hay xóa.</p></div></header>
            <ClosingNav />
            <div className="pd-toolbar cs-tool"><select className="pd-in" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}><option value="">Mọi hành động</option>{Object.entries(ACTION).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
            {err ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <Loading /> : data && (
                <Card pad={false}>{data.items.length === 0 ? <Empty text="Chưa có hoạt động nào." /> : (
                    <><div className="pd-tw"><table className="pd-table"><thead><tr><th>Thời gian</th><th>Hành động</th><th>Kỳ</th><th>Người thực hiện</th><th>Chi tiết</th></tr></thead>
                        <tbody>{data.items.map((x: any) => <tr key={x.id}><td className="pd-mono">{fmtDateTime(x.created_at)}</td><td><Chip tone={ACTION[x.action]?.tone || 'mut'}>{ACTION[x.action]?.label || x.action}</Chip></td><td>{x.period_code || '—'}</td><td><b>{x.actor_name}</b><small>{ROLE_LABEL[x.actor_role] || x.actor_role}{x.ip ? ` · ${x.ip}` : ''}</small></td><td>{x.detail}</td></tr>)}</tbody></table></div>
                        <div className="cs-foot"><span>{data.total} bản ghi</span><Pager page={data.page} pages={data.pages} onChange={setPage} /></div></>)}</Card>
            )}
        </div>
    );
}