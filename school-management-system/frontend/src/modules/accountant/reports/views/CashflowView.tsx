// Đặt tại: frontend/src/modules/accountant/reports/views/CashflowView.tsx
'use client';
import { useEffect, useState } from 'react';
import { rp, errMsg } from '../api';
import { FlowChart, Donut } from '../charts';
import { compact, monthLabel, vnd } from '../format';
import { Card, Kpi, Skeleton } from '../ui';
import type { ViewProps } from './shared';

export default function CashflowView({ f, notify }: ViewProps) {
    const [from, setFrom] = useState(''); const [to, setTo] = useState('');
    const [d, setD] = useState<any>(null);
    useEffect(() => { setD(null); rp.cashflow({ ...f, from, to }).then(setD).catch((e) => notify('err', errMsg(e))); }, [f.year, from, to]); // eslint-disable-line
    return (
        <>
            <div className="rp-toolbar">
                <label className="rp-sub">Từ ngày <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                <label className="rp-sub">Đến ngày <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
                {(from || to) && <button className="rp-btn sm" onClick={() => { setFrom(''); setTo(''); }}>Xóa lọc</button>}
            </div>
            {!d ? <Skeleton rows={5} /> : (() => {
                const inc = d.months.reduce((s: number, m: any) => s + m.fee_income + m.other_income, 0);
                const exp = d.months.reduce((s: number, m: any) => s + m.expense, 0);
                return (
                    <>
                        <div className="rp-grid-kpi">
                            <Kpi icon="📥" tone="green" label="Tổng thu" value={compact(inc)} />
                            <Kpi icon="📤" tone="red" label="Tổng chi" value={compact(exp)} />
                            <Kpi icon="⚖️" tone={inc - exp >= 0 ? 'green' : 'red'} label="Chênh lệch" value={compact(inc - exp)} />
                            {d.accounts.map((a: any) => <Kpi key={a.id} icon={a.type === 'bank' ? '🏦' : '💵'} tone="sky" label={a.name} value={compact(a.balance)} sub="Số dư quỹ/tài khoản" />)}
                        </div>
                        <Card title="Thu – chi theo tháng" right={<span className="rp-sub"><i style={{ color: '#10b981' }}>■</i> Thu &nbsp;<i style={{ color: '#f43f5e' }}>■</i> Chi</span>}>
                            <FlowChart rows={d.months.map((m: any) => ({ month: m.month, income: m.fee_income + m.other_income, expense: m.expense }))} />
                        </Card>
                        <div className="rp-cols rp-c32">
                            <Card title="Chi tiết theo tháng">
                                <div className="rp-table-wrap">
                                    <table className="rp-table">
                                        <thead><tr><th>Tháng</th><th className="r">Thu học phí</th><th className="r">Thu khác</th><th className="r">Chi</th><th className="r">Chênh lệch</th><th className="r">Lũy kế</th></tr></thead>
                                        <tbody>{d.months.map((m: any) => (
                                            <tr key={m.month}><td>{monthLabel(m.month)}</td><td className="r">{vnd(m.fee_income)}</td><td className="r">{vnd(m.other_income)}</td><td className="r">{vnd(m.expense)}</td>
                                                <td className={`r rp-money ${m.net >= 0 ? 'g' : 'r'}`}>{vnd(m.net)}</td><td className="r">{vnd(m.cumulative)}</td></tr>))}</tbody>
                                    </table>
                                </div>
                            </Card>
                            <Card title="Cơ cấu chi"><Donut data={d.expense_categories.map((c: any) => ({ label: c.cat, value: Number(c.amount) }))} /></Card>
                        </div>
                    </>
                );
            })()}
        </>
    );
}