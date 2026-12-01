'use client';
import { useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { Heatmap, StackedTrend } from './charts';
import { actionLabel, catOf, fmtCompact, fmtMoney, ago } from './constants';
import { EventLine } from './parts';
import type { TabProps } from './types';
import { Avatar, Donut, Empty, HBars, Icon, Skel, useUI } from './ui';

export default function OverviewTab({ meta, days, tick, goTab, openEvent }: TabProps) {
    const { toast } = useUI();
    const [d, setD] = useState<any>(null);
    useEffect(() => {
        setD(null);
        auditService.overview({ days }).then(setD).catch((e) => toast('error', 'Không tải được tổng quan', errMsg(e)));
    }, [days, tick]);

    if (!d) return <div className="au-stack"><div className="au-kpis">{Array.from({ length: 6 }).map((_, i) => <Skel key={i} h={78} />)}</div><Skel h={280} /></div>;
    const k = d.kpi;
    const kpis = [
        { label: 'Tổng hoạt động', v: k.total, sub: `${k.last_24h ?? 0} trong 24 giờ qua`, ic: 'pulse', c: '#07518a', bg: '#dcecf9', go: () => goTab('events') },
        { label: 'Đã thu (xác nhận)', v: fmtCompact(Number(k.money)) + 'đ', sub: `${k.confirm_count ?? 0} phiếu thu`, ic: 'wallet', c: '#0b6f78', bg: '#d9f2f3', go: () => goTab('events', { action: 'payment.confirm' }) },
        { label: 'Nghiêm trọng / Cảnh báo', v: `${k.critical ?? 0} / ${k.warning ?? 0}`, ic: 'alert', c: '#c42b45', bg: '#fde3e8', go: () => goTab('events', { severity: 'critical,warning' }) },
        { label: 'Phiếu bị từ chối / hủy', v: k.reject_void ?? 0, ic: 'x', c: '#a2431f', bg: '#fde8de', go: () => goTab('events', { action: 'payment.reject' }) },
        { label: 'Cần theo dõi', v: d.marks.flagged, sub: `${d.marks.reviewed} đã rà soát`, ic: 'flag', c: '#8a1f78', bg: '#f9e4f5', go: () => goTab('events', { mark: 'flagged' }) },
        { label: 'Cảnh báo hệ thống mở', v: d.open_alerts, ic: 'bell', c: '#7a5200', bg: '#fff1cf', go: () => goTab('alerts') },
    ];
    const sevTotal = d.by_severity.reduce((a: number, x: any) => a + x.n, 0);

    return (
        <div className="au-stack">
            <div className="au-kpis">
                {kpis.map((x) => (
                    <div key={x.label} className="au-kpi link" onClick={x.go}>
                        <div className="ic" style={{ background: x.bg, color: x.c }}><Icon n={x.ic} /></div>
                        <div><b>{x.v}</b><span>{x.label}</span>{x.sub && <em style={{ color: 'var(--muted)', fontWeight: 500 }}>{x.sub}</em>}</div>
                    </div>
                ))}
            </div>

            <div className="au-cols">
                <section className="au-card" style={{ gridColumn: 'span 1' }}>
                    <div className="au-card-h"><h3>Hoạt động theo thời gian</h3><span style={{ fontSize: 12, color: 'var(--muted)' }}>{d.daily ? 'Theo ngày' : 'Theo tháng'}</span></div>
                    <div className="au-card-b">{d.trend.length ? <StackedTrend data={d.trend} daily={d.daily} /> : <Empty text="Chưa có hoạt động trong khoảng thời gian này" />}</div>
                </section>
                <section className="au-card">
                    <div className="au-card-h"><h3>Cơ cấu theo nhóm nghiệp vụ</h3></div>
                    <div className="au-card-b">
                        <Donut parts={d.by_category.map((c: any) => ({ label: catOf(c.name).label, value: c.n, color: catOf(c.name).color }))} />
                        <div style={{ display: 'flex', height: 8, borderRadius: 99, overflow: 'hidden', marginTop: 16, background: 'var(--line-2)' }} title="Cơ cấu theo mức độ">
                            {['info', 'notice', 'warning', 'critical'].map((s) => {
                                const n = d.by_severity.find((x: any) => x.name === s)?.n ?? 0;
                                return <i key={s} style={{ width: `${(n / Math.max(1, sevTotal)) * 100}%`, background: `var(--s${['info', 'notice', 'warning', 'critical'].indexOf(s) + 1})` }} />;
                            })}
                        </div>
                        <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>Thanh màu: mức độ từ thông tin đến nghiêm trọng</p>
                    </div>
                </section>
            </div>

            <div className="au-cols">
                <section className="au-card"><div className="au-card-h"><h3>Bản đồ nhiệt: thời điểm thao tác</h3></div>
                    <div className="au-card-b"><Heatmap matrix={d.heat} offStart={meta.settings.off_start} offEnd={meta.settings.off_end} /></div></section>
                <section className="au-card"><div className="au-card-h"><h3>Hành động phổ biến</h3></div>
                    <div className="au-card-b"><HBars rows={d.top_actions.map((a: any) => ({ label: actionLabel(a.name), value: a.n }))} /></div></section>
            </div>

            <div className="au-cols">
                <section className="au-card"><div className="au-card-h"><h3>Người thực hiện nhiều nhất</h3><button className="au-btn sm ghost" onClick={() => goTab('actors')}>Chi tiết</button></div>
                    <div className="au-list">
                        {!d.top_actors.length && <Empty text="Chưa có dữ liệu" />}
                        {d.top_actors.map((a: any) => (
                            <div key={a.actor_name + a.actor_role} className="au-item click" onClick={() => goTab('events', { actor: a.actor_name })}>
                                <Avatar name={a.actor_name} />
                                <div className="grow"><b>{a.actor_name}</b><small>{a.actor_role} · {a.n} hoạt động{a.risky > 0 ? ` · ${a.risky} cảnh báo` : ''}</small></div>
                                <span className="au-money">{fmtMoney(a.money)}</span>
                            </div>
                        ))}
                    </div></section>
                <section className="au-card"><div className="au-card-h"><h3>Cần chú ý gần đây</h3><button className="au-btn sm ghost" onClick={() => goTab('events', { severity: 'critical,warning' })}>Tất cả</button></div>
                    <div className="au-list">
                        {!d.important.length && <Empty icon="ok" text="Không có hoạt động cảnh báo trong khoảng này" />}
                        {d.important.map((e: any) => <EventLine key={e.uid} e={e} onOpen={openEvent} />)}
                    </div></section>
            </div>
            <p style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>Dữ liệu từ {k.first_at ? ago(k.first_at) : '—'} · tổng hợp trực tiếp từ phiếu thu, hóa đơn, đợt thu, miễn giảm, khiếu nại, đối soát và nhật ký hệ thống.</p>
        </div>
    );
}