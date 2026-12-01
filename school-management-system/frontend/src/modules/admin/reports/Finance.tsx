'use client';

import { Badge, Btn, Card, Empty, Icon, Skeleton, useToast } from '../settings/ui';
import { Bars, Donut, Kpi, Meter } from './charts';
import { errMsg, nf, pct, reportApi, useData, vnd, vndShort } from './api';
import { TabProps } from './Overview';

export default function Finance({ f, tick, meta }: TabProps) {
    const toast = useToast();
    const { data: d, loading, err } = useData(() => (meta?.can_finance ? reportApi.finance(f) : Promise.resolve(null)), [f.year, tick, meta?.can_finance]);
    if (!meta?.can_finance) return <div className="st-alert warn"><Icon name="shield" /> Bạn không có quyền xem báo cáo tài chính.</div>;
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi;
    if (!k.invoices) return <div className="st-card"><Empty icon="database" text="Năm học này chưa có hóa đơn nào." /></div>;

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Phải thu" value={vndShort(k.billed)} sub={`${nf(k.invoices)} hóa đơn · giảm trừ ${vndShort(k.discount)}`} />
                <Kpi label="Đã thu" value={vndShort(k.collected)} sub={vnd(k.collected)} color="var(--st-ok)" />
                <Kpi label="Còn nợ" value={vndShort(k.debt)} sub={`${nf(k.debt_students)} học sinh còn nợ`} color="var(--st-bad)" />
                <Kpi label="Tỷ lệ thu" value={pct(k.rate)} sub="đã thu / phải thu" color="var(--st-accent)" />
                <Kpi label="Chờ xác nhận" value={nf(k.pending)} sub="khoản thanh toán" color="var(--st-warn)" />
            </div>

            <div className="rp-grid2">
                <Card icon="database" title="Thu theo tháng" desc="Thanh toán đã xác nhận (đồng)">
                    {d.monthly.length ? <Bars data={d.monthly} fmt={vndShort} height={220} color="var(--st-accent)" /> : <div className="st-empty">Chưa có khoản thu</div>}
                </Card>
                <Card icon="dashboard" title="Phương thức thanh toán"><Donut data={d.by_method} fmt={vndShort} center={{ top: vndShort(d.by_method.reduce((a: number, b: any) => a + b.value, 0)), bottom: 'đã thu' }} /></Card>
                <Card icon="clipboard" title="Theo đợt thu" flush>
                    <div className="st-tw"><table className="st-table">
                        <thead><tr><th>Đợt</th><th>Phải thu</th><th>Đã thu</th><th>Còn nợ</th><th style={{ minWidth: 130 }}>Tỷ lệ</th></tr></thead>
                        <tbody>{d.by_term.map((t: any) => (
                            <tr key={t.label}><td><b>{t.label}</b><div className="rp-note">{nf(t.invoices)} hóa đơn</div></td><td>{vndShort(t.billed)}</td><td>{vndShort(t.collected)}</td><td>{vndShort(t.debt)}</td>
                                <td><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Meter value={t.rate || 0} warnBelow={85} /><span>{pct(t.rate)}</span></div></td></tr>))}</tbody></table></div>
                </Card>
                <Card icon="school" title="Theo khối" flush>
                    <div className="st-tw"><table className="st-table">
                        <thead><tr><th>Khối</th><th>Phải thu</th><th>Đã thu</th><th>Còn nợ</th><th style={{ minWidth: 130 }}>Tỷ lệ</th></tr></thead>
                        <tbody>{d.by_grade.map((t: any) => (
                            <tr key={t.label}><td><b>{t.label}</b></td><td>{vndShort(t.billed)}</td><td>{vndShort(t.collected)}</td><td>{vndShort(t.debt)}</td>
                                <td><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Meter value={t.rate || 0} warnBelow={85} /><span>{pct(t.rate)}</span></div></td></tr>))}</tbody></table></div>
                </Card>
            </div>

            <Card icon="bell" title="15 học sinh còn nợ nhiều nhất" desc="Dùng để nhắc phụ huynh — xuất đầy đủ danh sách công nợ bằng CSV" flush
                  actions={<Btn icon="download" className="sm" onClick={() => reportApi.download('debts', f).catch((e) => toast('err', 'Không xuất được', errMsg(e)))}>Xuất công nợ (CSV)</Btn>}>
                {d.debtors.length === 0 ? <Empty text="Không có học sinh nào còn nợ" /> : (
                    <div className="st-tw"><table className="st-table">
                        <thead><tr><th>#</th><th>Học sinh</th><th>Lớp</th><th>Số hóa đơn nợ</th><th style={{ textAlign: 'right' }}>Còn nợ</th></tr></thead>
                        <tbody>{d.debtors.map((s: any, i: number) => (
                            <tr key={s.id}><td>{i + 1}</td><td><b>{s.name}</b><div className="rp-note">{s.code}</div></td><td>{s.class}</td><td>{s.invoices}</td>
                                <td style={{ textAlign: 'right' }}><Badge kind="bad">{vnd(s.debt)}</Badge></td></tr>))}</tbody></table></div>
                )}
            </Card>
        </>
    );
}