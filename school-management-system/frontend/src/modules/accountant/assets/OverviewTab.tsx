'use client';

import { api } from './api';
import { ASSET_STATUS, MOVE_KIND, dmy, num, vnd, vndShort } from './format';
import type { TabProps } from './types';
import { Badge, Bars, Donut, Empty, ErrorBox, Icon, Kpi, Loading, Progress, useFetch, useUi } from './ui';

const STATUS_COLOR: Record<string, string> = { in_use: '#16a34a', in_stock: '#0ea5e9', repair: '#f59e0b', broken: '#dc2626', lost: '#7c3aed', liquidated: '#94a3b8' };
const LEVEL_ICON = { high: 'alert', medium: 'clock', info: 'info' } as const;

export default function OverviewTab({ go, version }: TabProps) {
    const { toast, error } = useUi();
    const { data, loading, err, reload } = useFetch(() => api.get('overview'), [version]);

    const exportCsv = async (type: string, label: string) => {
        try { await api.download(`export/${type}`); toast('ok', 'Đã xuất ' + label, 'File CSV mở được bằng Excel.'); } catch (e) { error(e); }
    };

    if (loading && !data) return <div className="as-card"><Loading rows={8} /></div>;
    if (err && !data) return <ErrorBox msg={err} retry={reload} />;
    if (!data) return null;
    const t = data.totals;
    const deprPct = t.original_cost ? Math.round((t.accumulated_depr / t.original_cost) * 100) : 0;
    const status = Object.entries(data.by_status as Record<string, number>).map(([k, v]) => ({ label: ASSET_STATUS[k]?.label || k, value: Number(v), color: STATUS_COLOR[k] || '#64748b' }));
    const cats = data.by_category as { name: string; color: string; n: number; cost: number; book: number }[];
    const maxCat = Math.max(1, ...cats.map((c) => Number(c.cost)));

    return (
        <>
            <div className="as-grid as-g4">
                <Kpi icon="box" label="Tài sản đang quản lý" value={num(t.asset_count)} sub={`Nguyên giá ${vndShort(t.original_cost)}`} onClick={() => go('assets')} />
                <Kpi icon="chart" tone="info" label="Giá trị còn lại" value={vndShort(t.book_value)} sub={`Đã khấu hao ${deprPct}%`} onClick={() => go('depreciation')} />
                <Kpi icon="layers" tone="violet" label="Vật tư tồn kho" value={vndShort(t.supply_value)} sub={`${t.supply_count} loại vật tư`} onClick={() => go('supplies')} />
                <Kpi icon="wrench" tone={t.open_maintenance ? 'warn' : 'ok'} label="Bảo trì, sửa chữa đang mở" value={t.open_maintenance} sub="Phiếu chưa hoàn tất" onClick={() => go('maintenance')} />
            </div>
            <div className="as-grid as-g4">
                <Kpi icon="cart" tone={t.pending_requests ? 'warn' : 'brand'} label="Đề xuất chờ BGH duyệt" value={t.pending_requests} sub={`${t.approved_requests} đã duyệt, chờ mua`} onClick={() => go('procurement')} />
                <Kpi icon="tag" tone="bad" label="Hồ sơ thanh lý đang xử lý" value={t.pending_disposals} onClick={() => go('procurement', { sub: 'disposals' })} />
                <Kpi icon="clipboard" tone="info" label="Đợt kiểm kê đang mở" value={t.open_stocktakes} onClick={() => go('stocktake')} />
                <Kpi icon="trend" tone="mute" label="Kỳ khấu hao gần nhất" value={t.last_depr_period || 'Chưa trích'} onClick={() => go('depreciation')} />
            </div>

            <div className="as-grid as-g32">
                <div className="as-card">
                    <h2><span>Cần xử lý ngay</span><Badge tone={data.alerts.length ? 'warn' : 'ok'}>{data.alerts.length} cảnh báo</Badge></h2>
                    {data.alerts.length === 0 ? <Empty icon="check" title="Mọi thứ đều ổn">Không có cảnh báo nào về vật tư, bảo trì, bảo hành hay khấu hao.</Empty> : (
                        <div style={{ display: 'grid', gap: '.4em' }}>
                            {data.alerts.map((a: any, i: number) => (
                                <button key={i} className={`as-alert ${a.level}`} onClick={() => go(a.tab)} style={{ borderRadius: '.8em', border: '1px solid #eef3f7' }}>
                                    <span className="as-ai"><Icon name={LEVEL_ICON[a.level as keyof typeof LEVEL_ICON]} size={16} /></span>
                                    <span><b>{a.title}</b><small>{a.detail}</small></span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="as-card">
                    <h2><span>Tình trạng tài sản</span></h2>
                    <Donut data={status} center={num(status.reduce((s, d) => s + d.value, 0))} sub="tài sản" />
                    <div className="as-legend">{status.map((s) => <div key={s.label}><i style={{ background: s.color }} /><span>{s.label}</span><b>{s.value}</b></div>)}</div>
                </div>
            </div>

            <div className="as-grid as-g2">
                <div className="as-card">
                    <h2><span>Cơ cấu theo loại tài sản</span></h2>
                    {cats.length === 0 ? <Empty title="Chưa có tài sản">Hãy ghi tăng tài sản đầu tiên ở mục Sổ tài sản.</Empty> : (
                        <div className="as-hbar">
                            {cats.map((c) => (
                                <div key={c.name} className="as-hbar-row">
                                    <div><span>{c.name} <span className="as-muted">({c.n})</span></span><b>{vndShort(c.cost)}</b></div>
                                    <div className="as-prog"><div style={{ width: `${(Number(c.cost) / maxCat) * 100}%`, background: c.color }} /></div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <div className="as-card">
                    <h2><span>Chi phí sửa chữa, bảo trì 6 tháng</span></h2>
                    {(data.maintenance_monthly as any[]).length === 0 ? <Empty icon="wrench" title="Chưa có chi phí bảo trì">Số liệu xuất hiện khi hoàn tất phiếu bảo trì có chi phí.</Empty> :
                        <Bars data={(data.maintenance_monthly as any[]).map((m) => ({ label: m.period.slice(5) + '/' + m.period.slice(2, 4), value: Number(m.cost) }))} fmt={vndShort} />}
                </div>
            </div>

            <div className="as-grid as-g2">
                <div className="as-card">
                    <h2><span>Phòng có nhiều tài sản nhất</span></h2>
                    {(data.by_room as any[]).length === 0 ? <Empty icon="building" title="Chưa cấp phát tài sản cho phòng nào" /> : (
                        <div className="as-hbar">
                            {(data.by_room as any[]).map((r) => (
                                <div key={r.name} className="as-hbar-row"><div><span>{r.name}</span><b>{r.n} tài sản · {vndShort(r.cost)}</b></div>
                                    <Progress value={(r.n / Math.max(1, (data.by_room as any[])[0].n)) * 100} tone="info" /></div>
                            ))}
                        </div>
                    )}
                </div>
                <div className="as-card">
                    <h2><span>Biến động gần đây</span></h2>
                    {(data.recent_movements as any[]).length === 0 ? <Empty icon="swap" title="Chưa có biến động" /> : (
                        <ul className="as-tl">
                            {(data.recent_movements as any[]).map((m, i) => (
                                <li key={i}><Badge tone={MOVE_KIND[m.kind]?.tone}>{MOVE_KIND[m.kind]?.label || m.kind}</Badge> <b>{m.code}</b> · {m.name}
                                    <small>{dmy(m.moved_at)}{m.to_custodian ? ` · ${m.to_custodian}` : ''}{m.note ? ` · ${m.note}` : ''}</small></li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>

            <div className="as-card">
                <h2><span>Báo cáo & xuất dữ liệu</span><span className="as-muted" style={{ fontWeight: 500, fontSize: '.85em' }}>Tổng nguyên giá {vnd(t.original_cost)}</span></h2>
                <div className="as-toolbar">
                    <button className="as-btn as-btn-ghost" onClick={() => exportCsv('assets', 'sổ tài sản')}><Icon name="download" size={16} />Sổ tài sản</button>
                    <button className="as-btn as-btn-ghost" onClick={() => exportCsv('supplies', 'tồn kho vật tư')}><Icon name="download" size={16} />Tồn kho vật tư</button>
                    <button className="as-btn as-btn-ghost" onClick={() => exportCsv('maintenance', 'lịch sử bảo trì')}><Icon name="download" size={16} />Lịch sử bảo trì</button>
                    <button className="as-btn as-btn-ghost" onClick={() => exportCsv('depreciation', 'khấu hao tháng này')}><Icon name="download" size={16} />Khấu hao tháng này</button>
                </div>
            </div>
        </>
    );
}