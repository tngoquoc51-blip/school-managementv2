'use client';

import { useState } from 'react';
import { api } from './api';
import { DEP_STATE, thisMonth, vnd, vndShort } from './format';
import type { TabProps } from './types';
import { Badge, Empty, ErrorBox, Icon, Kpi, Loading, SearchBox, useFetch, useUi } from './ui';

export default function DepreciationTab({ version, bump }: TabProps) {
    const { toast, error, confirm } = useUi();
    const [period, setPeriod] = useState(thisMonth());
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);
    const { data, loading, err, reload } = useFetch(() => api.get('depreciation', { period }), [period, version]);
    const hist = useFetch(() => api.get<any[]>('depreciation/periods'), [version]);
    const refresh = () => { reload(); hist.reload(); bump(); };
    const latest = hist.data?.[0]?.period as string | undefined;
    const rows: any[] = (data?.items || []).filter((r: any) => !q || (r.name + r.code).toLowerCase().includes(q.toLowerCase()));

    const run = async () => {
        const c = await confirm({ title: `Trích khấu hao kỳ ${period}?`, message: <>Hệ thống trích <b>{vnd(data?.total_pending)}</b> cho <b>{data?.pending_count}</b> tài sản theo phương pháp đường thẳng. Có thể hoàn tác kỳ gần nhất nếu nhập nhầm.</>, confirmText: 'Trích khấu hao' });
        if (!c.ok) return;
        setBusy(true);
        try { const r = await api.post('depreciation/run', { period }); toast('ok', `Đã trích khấu hao ${period}`, `${r.count} tài sản · ${vnd(r.total)}`); refresh(); } catch (e) { error(e); } finally { setBusy(false); }
    };
    const undo = async () => {
        const c = await confirm({ title: `Hoàn tác khấu hao kỳ ${period}?`, message: 'Khấu hao lũy kế của các tài sản sẽ được trừ lại.', danger: true, confirmText: 'Hoàn tác' });
        if (!c.ok) return;
        setBusy(true);
        try { await api.post('depreciation/undo', { period }); toast('ok', `Đã hoàn tác kỳ ${period}`); refresh(); } catch (e) { error(e); } finally { setBusy(false); }
    };

    return (
        <>
            <div className="as-grid as-g4">
                <Kpi icon="check" tone="ok" label={`Đã trích kỳ ${period}`} value={data ? vndShort(data.total_posted) : '—'} />
                <Kpi icon="clock" tone={data?.pending_count ? 'warn' : 'mute'} label="Chờ trích" value={data ? vndShort(data.total_pending) : '—'} sub={`${data?.pending_count ?? 0} tài sản`} />
                <Kpi icon="trend" tone="info" label="Kỳ gần nhất đã trích" value={latest || 'Chưa có'} />
            </div>
            <div className="as-toolbar">
                <label className="as-field" style={{ flexDirection: 'row', alignItems: 'center', gap: '.5em' }}><span>Kỳ khấu hao</span><input type="month" className="as-input" style={{ width: '11em' }} value={period} max={thisMonth()} onChange={(e) => e.target.value && setPeriod(e.target.value)} /></label>
                <SearchBox value={q} onChange={setQ} placeholder="Lọc tài sản…" />
                <span className="grow" />
                <button className="as-btn as-btn-ghost" onClick={async () => { try { await api.download('export/depreciation', { period }); toast('ok', 'Đã xuất bảng khấu hao ' + period); } catch (e) { error(e); } }}><Icon name="download" size={16} />Xuất CSV</button>
                {latest === period && <button className="as-btn as-btn-ghost" disabled={busy} onClick={undo}><Icon name="undo" size={16} />Hoàn tác kỳ này</button>}
                <button className="as-btn as-btn-primary" disabled={busy || !data?.pending_count} onClick={run}><Icon name="trend" size={16} />Trích khấu hao kỳ {period}</button>
            </div>
            <div className="as-grid as-g32">
                {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading rows={7} /></div> : (
                    <div className="as-tablewrap">
                        {rows.length === 0 ? <Empty icon="trend" title="Không có tài sản khấu hao trong kỳ này">Chỉ tài sản có nguyên giá, thời gian sử dụng và ngày bắt đầu khấu hao mới được trích.</Empty> : (
                            <table className="as-table">
                                <thead><tr><th>Tài sản</th><th className="r">Nguyên giá</th><th className="r">Khấu hao kỳ</th><th className="r">Lũy kế</th><th className="r">Còn lại</th><th>Trạng thái</th></tr></thead>
                                <tbody>
                                {rows.map((r) => (
                                    <tr key={r.asset_id}>
                                        <td><div className="as-cell-main"><b>{r.name}</b><small>{r.code} · {r.category_name}</small></div></td>
                                        <td className="r">{vnd(r.purchase_cost)}</td><td className="r as-strong">{vnd(r.amount)}</td><td className="r">{vnd(r.accumulated)}</td><td className="r">{vnd(r.book_value)}</td>
                                        <td><Badge tone={DEP_STATE[r.state]?.tone}>{DEP_STATE[r.state]?.label}</Badge></td>
                                    </tr>
                                ))}
                                </tbody>
                                <tfoot><tr className="as-tfoot"><td>Tổng cộng</td><td className="r">{vnd(rows.reduce((s, r) => s + r.purchase_cost, 0))}</td><td className="r">{vnd(rows.reduce((s, r) => s + r.amount, 0))}</td><td className="r">{vnd(rows.reduce((s, r) => s + r.accumulated, 0))}</td><td className="r">{vnd(rows.reduce((s, r) => s + r.book_value, 0))}</td><td /></tr></tfoot>
                            </table>
                        )}
                    </div>
                )}
                <div className="as-card">
                    <h2><span>Lịch sử các kỳ</span></h2>
                    {!hist.data || hist.data.length === 0 ? <Empty icon="clock" title="Chưa trích kỳ nào" /> : (
                        <div style={{ display: 'grid', gap: '.4em' }}>
                            {hist.data.map((h) => (
                                <button key={h.period} className={`as-alert ${h.period === period ? 'info' : ''}`} style={{ borderRadius: '.8em', border: '1px solid #eef3f7' }} onClick={() => setPeriod(h.period)}>
                                    <span style={{ flex: 1 }}><b>Kỳ {h.period}</b><small>{h.asset_count} tài sản</small></span><b>{vndShort(h.total)}</b>
                                </button>
                            ))}
                        </div>
                    )}
                    <div className="as-note" style={{ marginTop: '1em' }}><Icon name="info" size={18} /><span>Khấu hao đường thẳng: (nguyên giá − giá trị thanh lý) ÷ số tháng sử dụng. Kỳ đã trích không trích lại; chỉ hoàn tác được kỳ gần nhất.</span></div>
                </div>
            </div>
        </>
    );
}