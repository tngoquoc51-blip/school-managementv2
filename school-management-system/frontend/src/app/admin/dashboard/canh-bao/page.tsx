'use client';

import React, { useState } from 'react';
import { dx, useDx, n0, ago, dmy } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, Empty, ErrorBox, Head, Kpi, PageSkeleton, Pill, Tabs } from '../_ui/kit';
import { Columns } from '../_ui/charts';

const SEV: Record<string, [string, any]> = { critical: ['Nghiêm trọng', 'bad'], warning: ['Cảnh báo', 'warn'], info: ['Thông tin', 'info'] };
const ST: Record<string, string> = { open: 'Chưa xử lý', ack: 'Đã xác nhận', resolved: 'Đã đóng' };

export default function Alerts() {
    const { q, toast } = useDash();
    const { data, error, loading, reload, refresh } = useDx<any>('alerts', q, { every: 60000 });
    const [tab, setTab] = useState<'open' | 'ack' | 'resolved' | 'all'>('open');
    const [busy, setBusy] = useState<string | null>(null);
    if (loading && !data) return <PageSkeleton rows={2} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const act = async (a: any, doit: 'ack' | 'resolve') => {
        const k = `${a.src}${a.id}`; setBusy(k);
        try { await dx(`alerts/${a.src}/${a.id}/${doit}`, { method: 'POST', body: {} }); toast(doit === 'ack' ? 'Đã xác nhận đang xử lý' : 'Đã đóng cảnh báo'); await refresh(true, true); }
        catch (e: any) { toast(e.message, 'err'); } finally { setBusy(null); }
    };
    const rows = data.alerts.filter((a: any) => tab === 'all' || a.status === tab);
    const sec = data.security, c = data.counts;
    return (
        <>
            <Head title="Cảnh báo & bảo mật" desc="Cảnh báo do hệ thống giám sát tự phát hiện (đăng nhập bất thường, mật khẩu mặc định, truy cập ngoài giờ…). Mọi thao tác xác nhận/đóng đều được ghi nhật ký." />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(5,1fr)' }}>
                <Kpi label="Chưa xử lý" value={c.open} note={`${c.critical} nghiêm trọng`} tone={c.open ? 'bad' : 'ok'} /><Kpi label="Đã xác nhận" value={c.ack} note="Đang xử lý" /><Kpi label="Đã đóng" value={c.resolved} note="Tổng cộng" tone="ok" />
                <Kpi label="Tài khoản chưa từng đăng nhập" value={n0(sec.staff.never)} note={`Trên ${sec.staff.n} tài khoản nhân viên`} tone={Number(sec.staff.never) ? 'warn' : 'ok'} /><Kpi label="Học sinh phải đổi mật khẩu" value={n0(sec.must_change_password)} note="Chưa đổi mật khẩu lần đầu" tone="warn" />
            </div>
            <div className="dx-grid dx-g-21">
                <Card title="Danh sách cảnh báo" actions={<Tabs value={tab} onChange={setTab} items={[{ id: 'open', label: 'Chưa xử lý', badge: c.open }, { id: 'ack', label: 'Đã xác nhận' }, { id: 'resolved', label: 'Đã đóng' }, { id: 'all', label: 'Tất cả' }]} />} flush>
                    {rows.length === 0 ? <Empty>Không có cảnh báo nào ở mục này.</Empty> : (
                        <div className="dx-tbl-wrap"><table className="dx-tbl"><tbody>{rows.map((a: any) => (
                            <tr key={a.src + a.id}>
                                <td style={{ width: 110 }}><Pill tone={SEV[a.severity]?.[1]}>{SEV[a.severity]?.[0] || a.severity}</Pill></td>
                                <td><b>{a.title}</b><br /><small className="dx-muted">{a.detail}</small>{(a.actor_label || a.ip) && <><br /><small className="dx-muted">{[a.actor_label, a.ip].filter(Boolean).join(' · ')}</small></>}</td>
                                <td style={{ whiteSpace: 'nowrap' }} className="dx-muted">{ago(a.created_at)}<br /><small>{ST[a.status]}</small></td>
                                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                                    {a.status === 'open' && <button className="dx-btn ghost sm" disabled={busy === a.src + a.id} onClick={() => act(a, 'ack')}>Xác nhận</button>}{' '}
                                    {a.status !== 'resolved' && <button className="dx-btn sm" disabled={busy === a.src + a.id} onClick={() => act(a, 'resolve')}>Đóng</button>}
                                </td></tr>))}</tbody></table></div>)}
                </Card>
                <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
                    <Card title="Sự kiện bị từ chối / lỗi" sub="14 ngày gần nhất">{sec.failed_daily.length ? <Columns height={110} items={sec.failed_daily.map((d: any) => ({ label: d.d.slice(8, 10), value: Number(d.n), color: 'var(--dx-coral)' }))} /> : <Empty>Không có sự kiện nào.</Empty>}</Card>
                    <Card title="Đăng nhập 7 ngày theo vai trò" flush><table className="dx-tbl"><tbody>{sec.by_role.map((r: any) => <tr key={r.role}><td>{r.role}</td><td className="r"><b>{r.active7 || 0}</b> / {r.n}</td></tr>)}</tbody></table></Card>
                    {sec.top_ip.length > 0 && <Card title="Địa chỉ IP bị từ chối nhiều nhất" flush><table className="dx-tbl"><tbody>{sec.top_ip.map((i: any) => <tr key={i.ip}><td><code>{i.ip}</code></td><td className="r">{i.n} lần</td></tr>)}</tbody></table></Card>}
                </div>
            </div>
        </>
    );
}