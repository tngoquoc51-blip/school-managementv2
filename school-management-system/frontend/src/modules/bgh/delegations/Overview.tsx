'use client';

import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Bars, Donut, HBars } from '../../admin/reports/charts';
import { ago, dgApi, fmtD, LOG_ACTION, nf, PageProps, useData } from './api';
import { Flow, Progress, Scope, Stat } from './shared';

export default function Overview({ meta, tick, go, openDetail, openForm }: PageProps) {
    const { data: d, loading, err } = useData(() => dgApi.overview(), [tick]);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi;
    return (
        <>
            <div className="dg-stats">
                <Stat icon="shield" label="Đang hiệu lực" value={nf(k.active)} sub="ủy quyền có hiệu lực hôm nay" tone="ok" />
                <Stat icon="calendar" label="Sắp hiệu lực" value={nf(k.scheduled)} sub="đã lên lịch" />
                <Stat icon="alert" label="Sắp hết hạn" value={nf(k.expiring)} sub={`trong ${meta.settings.expiry_warn_days} ngày tới`} tone={k.expiring ? 'warn' : ''} />
                <Stat icon="check" label="Đã duyệt thay (30 ngày)" value={nf(k.acts30)} sub="hồ sơ do bên nhận xử lý" tone="vio" />
                <Stat icon="clipboard" label="Hồ sơ đang chờ" value={nf(k.pending)} sub={k.overdue ? `${k.overdue} đã quá hạn` : 'không có hồ sơ quá hạn'} tone={k.overdue ? 'bad' : ''} />
            </div>

            <div className="dg-grid2">
                <Card icon="shield" title="Ai đang được ủy quyền hôm nay" desc="Bấm vào một dòng để xem chi tiết, gia hạn hoặc thu hồi" flush
                      actions={<Btn className="sm" onClick={() => go('list')}>Xem tất cả</Btn>}>
                    {d.active.length === 0 ? (
                        <div className="dg-empty-cta"><Icon name="shield" size={36} /><div>Hiện không có ủy quyền nào đang hiệu lực.<br />Mọi hồ sơ do người có thẩm quyền trực tiếp phê duyệt.</div>
                            {meta.me.can_create && <Btn kind="pri" icon="plus" onClick={() => openForm({})}>Tạo ủy quyền</Btn>}</div>
                    ) : (
                        <div className="st-tw"><table className="st-table dg-tbl"><thead><tr><th>Ủy quyền</th><th>Phạm vi</th><th>Thời hạn</th></tr></thead><tbody>
                        {d.active.map((x: any) => (
                            <tr key={x.id} className="click" onClick={() => openDetail(x.id)}>
                                <td><Flow a={x} b={x} /></td>
                                <td><Scope d={x} types={meta.types} /></td>
                                <td className="dg-date"><b>đến {fmtD(x.to_date)}</b><small>còn {Math.max(0, x.days_left)} ngày · {x.acts} hồ sơ đã duyệt</small><Progress d={x} /></td>
                            </tr>))}
                        </tbody></table></div>)}
                </Card>

                <Card icon="bell" title="Cần chú ý" desc="Tự động phát hiện từ dữ liệu thật">
                    {d.alerts.length === 0 ? <Empty icon="check" text="Không có cảnh báo nào. Mọi ủy quyền đều ổn." /> : (
                        <div className="dg-alerts">{d.alerts.map((a: any, i: number) => (
                            <div key={i} className={`dg-alert ${a.level}`}><span className="dot" /><div><b>{a.title}</b><small>{a.detail}</small></div>
                                {a.id ? <Btn className="sm" onClick={() => openDetail(a.id)}>Xem</Btn> : <Btn className="sm" onClick={() => { window.location.href = '/bgh/dashboard/phe-duyet'; }}>Mở</Btn>}</div>))}</div>)}
                </Card>
            </div>

            <div className="dg-grid3">
                <Card icon="calendar" title="Ủy quyền theo tháng" desc="Số ủy quyền bắt đầu trong 6 tháng gần nhất"><Bars data={d.months} height={180} /></Card>
                <Card icon="clipboard" title="Theo lý do"><Donut data={d.by_reason} center={{ top: nf(k.total), bottom: 'ủy quyền' }} /></Card>
                <Card icon="user" title="Người nhận ủy quyền nhiều nhất">{d.top.length ? <HBars data={d.top} /> : <Empty icon="user" text="Chưa có dữ liệu" />}</Card>
            </div>

            <div className="dg-grid2">
                <Card icon="calendar" title="Sắp có hiệu lực" flush actions={<Btn className="sm" onClick={() => go('calendar')}>Mở lịch</Btn>}>
                    {d.upcoming.length === 0 ? <Empty icon="calendar" text="Không có ủy quyền nào đã lên lịch" /> : (
                        <div className="st-tw"><table className="st-table dg-tbl"><tbody>{d.upcoming.map((x: any) => (
                            <tr key={x.id} className="click" onClick={() => openDetail(x.id)}><td><Flow a={x} b={x} /></td><td className="dg-date"><b>từ {fmtD(x.from_date)}</b><small>{x.days_left === 0 ? 'bắt đầu hôm nay' : `sau ${x.days_left} ngày`}</small></td></tr>))}</tbody></table></div>)}
                </Card>
                {meta.me.can_see_all && (
                    <Card icon="file" title="Hoạt động gần đây" flush actions={<Btn className="sm" onClick={() => go('logs')}>Nhật ký</Btn>}>
                        {d.logs.length === 0 ? <Empty icon="file" text="Chưa có hoạt động" /> : (
                            <ul className="dg-tl" style={{ padding: '10px 18px' }}>{d.logs.map((l: any) => {
                                const a = LOG_ACTION[l.action] || [l.action, ''];
                                return <li key={l.id} className={a[1] === 'bad' ? 'bad' : a[1] === 'ok' ? 'ok' : ''}><b>{l.actor_name}</b> <Badge kind={a[1] as any}>{a[0]}</Badge> {l.code && <span className="dg-code">{l.code}</span>}<small>{l.detail} · {ago(l.created_at)}</small></li>;
                            })}</ul>)}
                    </Card>)}
            </div>
        </>
    );
}