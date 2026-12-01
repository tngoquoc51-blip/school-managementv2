'use client';
// Báo cáo chi (/accountant/payments/bao-cao) – theo năm học đang chọn
import React from 'react';
import { BarsIO, Btn, Card, Donut, ErrorBox, HBars, Loading, downloadCsv, num, short, useLoad, usePv, vc, vnd } from '../_pv';

type R = {
    months: { month: string; chi: number; n: number; thu: number; net: number }[]; total_chi: number; total_thu: number; net: number;
    by_category: { id: number; name: string; color: string; n: number; sum: number; budget: number; pct: number | null; share: number }[]; top_payees: { name: string; n: number; sum: number }[];
    by_method: { label: string; n: number; sum: number }[]; by_status: { status: string; label: string; n: number; sum: number }[]; avg_approval_hours: number | null; avg_pay_hours: number | null;
};
const hrs = (h: number | null) => (h === null ? '—' : h < 48 ? `${h} giờ` : `${Math.round(h / 24)} ngày`);
const MC = ['#14b8a6', '#f97316', '#6366f1', '#f43f5e', '#eab308', '#0ea5e9'];
export default function ReportPage() {
    const { yearId, meta } = usePv(); const { data: r, err, loading, reload } = useLoad(() => vc<R>(`report?year_id=${yearId}`), [yearId]);
    if (loading && !r) return <Loading text="Đang lập báo cáo…" />; if (err || !r) return <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} />;
    const yl = meta.years.find((y) => y.id === yearId)?.label;
    const exp = () => downloadCsv(`bao-cao-chi-${yl}.csv`, ['Danh mục', 'Số phiếu', 'Đã chi', 'Ngân sách', '% ngân sách', '% tổng chi'], r.by_category.map((c) => [c.name, c.n, c.sum, c.budget, c.pct ?? '', c.share]));
    return (
        <div className="ta-page">
            <div className="pv-sum"><div><small>Năm học</small><b>{yl}</b></div><div><small>Tổng chi</small><b>{vnd(r.total_chi)}</b></div><div><small>Tổng thu học phí</small><b>{vnd(r.total_thu)}</b></div><div><small>Chênh lệch</small><b style={{ color: r.net < 0 ? '#be123c' : '#0f766e' }}>{vnd(r.net)}</b></div>
                <div><small>Thời gian duyệt TB</small><b>{hrs(r.avg_approval_hours)}</b></div><div><small>Từ duyệt đến chi TB</small><b>{hrs(r.avg_pay_hours)}</b></div><div style={{ marginLeft: 'auto' }} className="pv-noprint"><Btn size="sm" onClick={exp}>Xuất Excel</Btn> <Btn size="sm" onClick={() => window.print()}>In báo cáo</Btn></div></div>
            <Card title="Thu – chi theo tháng"><BarsIO height={220} items={r.months.map((m) => ({ label: `T${Number(m.month.slice(5))}`, a: m.thu, b: m.chi }))} /></Card>
            <div className="pv-grid g2">
                <Card title="Chi theo danh mục" sub="So với ngân sách"><div className="ta-tablewrap"><table className="ta-tbl"><thead><tr><th>Danh mục</th><th className="pv-money">Đã chi</th><th className="pv-money">Ngân sách</th><th className="pv-money">%</th></tr></thead><tbody>
                {r.by_category.filter((c) => c.sum > 0 || c.budget > 0).map((c) => <tr key={c.id}><td><span className="pv-cat"><i style={{ background: c.color }} />{c.name}</span><small style={{ display: 'block', color: 'var(--mute)' }}>{num(c.n)} phiếu · {c.share}% tổng chi</small></td><td className="pv-money">{vnd(c.sum)}</td><td className="pv-money">{c.budget ? vnd(c.budget) : '—'}</td><td className="pv-money" style={{ color: (c.pct ?? 0) > 100 ? '#be123c' : undefined, fontWeight: 700 }}>{c.pct !== null ? `${c.pct}%` : '—'}</td></tr>)}</tbody></table></div></Card>
                <Card title="Cơ cấu chi"><Donut items={r.by_category.filter((c) => c.sum > 0).slice(0, 8).map((c) => ({ label: c.name, n: c.sum, color: c.color }))} /></Card>
            </div>
            <div className="pv-grid g3">
                <Card title="Top người nhận nhiều nhất"><HBars items={r.top_payees.map((p, i) => ({ label: p.name, sub: `${num(p.n)} phiếu`, value: p.sum, color: MC[i % 6] }))} /></Card>
                <Card title="Hình thức chi"><HBars items={r.by_method.map((m, i) => ({ label: m.label, sub: `${num(m.n)} phiếu`, value: m.sum, color: MC[i % 6] }))} /></Card>
                <Card title="Theo trạng thái"><HBars items={r.by_status.map((s, i) => ({ label: s.label, sub: vnd(s.sum), value: s.n, right: num(s.n), color: MC[i % 6] }))} /></Card>
            </div>
            <p className="ta-mute" style={{ fontSize: 12 }}>Số liệu thu lấy từ phiếu thu học phí đã xác nhận; chi lấy từ phiếu chi đã chi tiền. Báo cáo tính tới {short(r.total_chi)} chi trong năm học.</p>
        </div>
    );
}