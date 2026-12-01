'use client';

import { useEffect, useState } from 'react';
import { Donut } from '@/modules/homeroom/awards/components/Charts';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Empty, Skel } from '@/modules/homeroom/awards/components/ui';
import { downloadCsv, fmtDate, toISO } from '@/modules/homeroom/awards/utils';
import { errMsg, refundApi } from '../refundService';
import type { Ctx, Report } from '../types';
import R from './ricons';
import { vnd } from './shared';

const COLORS = ['#0ea5e9', '#0f8b72', '#f59e0b', '#8b5cf6', '#ef4444', '#14b8a6', '#64748b'];

export default function ReportsView({ ctx }: { ctx: Ctx }) {
    const { meta, tick, openRequest } = ctx;
    const toast = useToast();
    const now = new Date();
    const [from, setFrom] = useState(toISO(new Date(now.getFullYear(), now.getMonth(), 1)));
    const [to, setTo] = useState(toISO(now));
    const [rep, setRep] = useState<Report | null>(null);

    useEffect(() => {
        if (!from || !to || to < from) return;
        setRep(null);
        refundApi.report(from, to).then(setRep).catch((e) => toast.error('Không tải được báo cáo', errMsg(e)));
    }, [from, to, tick, toast]);

    const quick = (kind: 'month' | 'quarter' | 'year') => {
        const y = now.getFullYear(), m = now.getMonth();
        const start = kind === 'month' ? new Date(y, m, 1) : kind === 'quarter' ? new Date(y, Math.floor(m / 3) * 3, 1) : new Date(y, 0, 1);
        setFrom(toISO(start)); setTo(toISO(now));
    };

    const exportCsv = () => {
        if (!rep) return;
        downloadCsv(`bao-cao-hoan-tra-${from}-${to}.csv`, [
            ['Phiếu chi', 'Mã phiếu', 'Ngày chi', 'Mã HS', 'Học sinh', 'Lớp', 'Lý do', 'Hình thức', 'Mã giao dịch', 'Số tiền', 'Người duyệt', 'Người chi'],
            ...rep.rows.map((r) => [r.voucher_no, r.code, r.paid_at, r.student_code, r.student_name, r.class_name, meta.reasons[r.reason], meta.methods[r.payout_method], r.payout_ref, r.amount, r.approved_by, r.paid_by]),
            [], ['', '', '', '', '', '', '', '', 'TỔNG', rep.total_amount],
        ]);
    };

    return (
        <div className="emu-page">
            <div className="emu-card">
                <div className="emu-card-h" style={{ flexWrap: 'wrap' }}>
                    <h3>Báo cáo & đối soát chi hoàn trả</h3><span className="emu-spacer" />
                    <button className="emu-btn sm" onClick={() => quick('month')}>Tháng này</button><button className="emu-btn sm" onClick={() => quick('quarter')}>Quý này</button><button className="emu-btn sm" onClick={() => quick('year')}>Năm nay</button>
                    <input type="date" className="emu-input" style={{ width: 150, height: 32 }} value={from} onChange={(e) => setFrom(e.target.value)} /><span className="emu-muted">→</span>
                    <input type="date" className="emu-input" style={{ width: 150, height: 32 }} value={to} onChange={(e) => setTo(e.target.value)} />
                    <button className="emu-btn primary sm" disabled={!rep} onClick={exportCsv}><R name="download" size={14} /> Xuất CSV</button>
                </div>
            </div>
            {!rep && <Skel h={260} />}
            {rep && (
                <>
                    <div className="emu-grid emu-g3">
                        <div className="emu-card emu-kpi"><div><b className="rf-money">{vnd(rep.total_amount)}</b><span>Tổng đã chi trong kỳ</span></div></div>
                        <div className="emu-card emu-kpi"><div><b>{rep.total_count}</b><span>Số phiếu đã chi</span></div></div>
                        <div className="emu-card emu-kpi"><div><b className="rf-money">{vnd(rep.total_count ? Math.round(rep.total_amount / rep.total_count) : 0)}</b><span>Trung bình mỗi phiếu</span></div></div>
                    </div>
                    <div className="emu-grid emu-g2">
                        {([['Theo lý do', rep.by_reason], ['Theo hình thức chi', rep.by_method]] as const).map(([title, list]) => (
                            <div key={title} className="emu-card"><div className="emu-card-h"><h3>{title}</h3></div>
                                <div className="emu-card-b emu-row" style={{ gap: 14 }}>
                                    <Donut size={120} stroke={16} segments={list.map((x, i) => ({ label: x.label, value: x.amount, color: COLORS[i % COLORS.length] }))} center={<b style={{ fontSize: 15 }}>{list.length}</b>} />
                                    <div className="emu-legend">{list.length === 0 && <span className="emu-muted">Không có dữ liệu</span>}{list.map((x, i) => <div key={x.key} style={{ fontSize: 12 }}><i className="emu-dot" style={{ background: COLORS[i % COLORS.length] }} />{x.label}<b className="rf-money">{vnd(x.amount)}</b></div>)}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                    {rep.monthly.length > 1 && <div className="emu-card"><div className="emu-card-h"><h3>Theo tháng</h3></div><div className="emu-card-b emu-row emu-wrap" style={{ gap: 20 }}>{rep.monthly.map((m) => <div key={m.key}><div className="emu-muted" style={{ fontSize: 12 }}>{m.key}</div><b className="rf-money">{vnd(m.amount)}</b> <span className="emu-muted" style={{ fontSize: 12 }}>({m.count} phiếu)</span></div>)}</div></div>}
                    <div className="emu-card">
                        <div className="emu-card-h"><h3>Sổ chi chi tiết</h3></div>
                        <div className="emu-tw" style={{ marginTop: 10 }}>
                            {rep.rows.length === 0 ? <Empty icon="receipt" title="Chưa có phiếu chi trong kỳ" /> : (
                                <table className="emu-table"><thead><tr><th>Phiếu chi</th><th>Ngày chi</th><th>Học sinh</th><th>Lý do</th><th>Hình thức</th><th className="r">Số tiền</th><th>Người chi</th></tr></thead>
                                    <tbody>{rep.rows.map((r) => <tr key={r.id} className="click" onClick={() => openRequest(r.id)}><td><b>{r.voucher_no}</b><div className="emu-muted" style={{ fontSize: 11.5 }}>{r.code}</div></td><td className="emu-num">{fmtDate(r.paid_at)}</td><td>{r.student_name}<div className="emu-muted" style={{ fontSize: 11.5 }}>{r.student_code}</div></td><td>{meta.reasons[r.reason]}</td><td>{meta.methods[r.payout_method]}{r.payout_ref && <div className="emu-muted" style={{ fontSize: 11.5 }}>{r.payout_ref}</div>}</td><td className="r rf-money">{vnd(r.amount)}</td><td className="emu-muted">{r.paid_by}</td></tr>)}</tbody></table>
                            )}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}