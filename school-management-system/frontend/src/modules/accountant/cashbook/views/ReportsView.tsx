'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { ErrorState } from '@/modules/admin/categories/components/ui';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Donut } from '@/modules/admin/notifications/components/Charts';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import { addDays, fmtDate, monthStart, today, vnd } from '../format';
import type { Lookups, Report } from '../types';
import CIcon from '../components/CIcon';
import { AccountSelect, Card, Money, RateBar } from '../components/Bits';

const PALETTE = ['#0b6aa2', '#059669', '#7c3aed', '#d97706', '#db2777', '#0d9488', '#dc2626', '#64748b'];

export default function ReportsView({ lookups, refreshKey }: { lookups: Lookups; refreshKey: number }) {
    const fb = useFeedback();
    const [group, setGroup] = useState<'day' | 'month'>('day');
    const [from, setFrom] = useState(monthStart());
    const [to, setTo] = useState(today());
    const [acc, setAcc] = useState<number | ''>('');
    const [r, setR] = useState<Report | null>(null);
    const [err, setErr] = useState<string | null>(null);

    const load = useCallback(() => {
        setErr(null);
        cashApi.report({ group, from, to, account_id: acc }).then(setR).catch((e) => setErr(errorMessage(e)));
    }, [group, from, to, acc]);
    useEffect(load, [load, refreshKey]);

    const preset = (a: string, b: string, g: 'day' | 'month') => { setFrom(a); setTo(b); setGroup(g); };
    if (err) return <ErrorState message={err} onRetry={load} />;

    const ins = r?.by_category.filter((x) => x.direction === 'in') ?? [];
    const outs = r?.by_category.filter((x) => x.direction === 'out') ?? [];
    const maxNet = Math.max(1, ...(r?.rows.map((x) => Math.max(x.in, x.out)) ?? [1]));

    return (
        <>
            <div className={s.filters}>
                <div className={s.seg}>
                    <button type="button" onClick={() => preset(today(), today(), 'day')}>Hôm nay</button>
                    <button type="button" onClick={() => preset(addDays(today(), -6), today(), 'day')}>7 ngày</button>
                    <button type="button" onClick={() => preset(monthStart(), today(), 'day')}>Tháng này</button>
                    <button type="button" onClick={() => preset(today().slice(0, 4) + '-01-01', today(), 'month')}>Năm nay</button>
                    <button type="button" onClick={() => preset(addDays(today(), -365), today(), 'month')}>12 tháng</button>
                </div>
                <input type="date" className={c.select} value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Từ ngày" />
                <input type="date" className={c.select} value={to} onChange={(e) => setTo(e.target.value)} aria-label="Đến ngày" />
                <div className={s.seg}>
                    <button type="button" className={group === 'day' ? s.segOn : ''} onClick={() => setGroup('day')}>Theo ngày</button>
                    <button type="button" className={group === 'month' ? s.segOn : ''} onClick={() => setGroup('month')}>Theo tháng</button>
                </div>
                <AccountSelect accounts={lookups.accounts} value={acc} all="Tất cả quỹ" onChange={setAcc} />
                <span style={{ flex: 1 }} />
                <button className={c.btnSoft} onClick={() => cashApi.exportReport({ group, from, to, account_id: acc }).catch((e) => fb.error('Không xuất được', errorMessage(e)))}><CIcon name="download" size={16} /> Xuất CSV</button>
                <button className={c.btnSoft} onClick={() => window.print()}><CIcon name="printer" size={16} /> In báo cáo</button>
            </div>

            {!r ? <div className={s.empty}>Đang tính báo cáo…</div> : (
                <>
                    <div className={s.kpis}>
                        <div className={s.kpi}><small>Tồn đầu kỳ</small><strong>{vnd(r.opening)}</strong><span>{fmtDate(r.from)}</span></div>
                        <div className={s.kpi} style={{ ['--k' as string]: '#059669' }}><small>Tổng thu</small><strong>{vnd(r.total_in)}</strong><span>{r.rows.reduce((a, x) => a + x.count, 0).toLocaleString('vi-VN')} giao dịch</span></div>
                        <div className={s.kpi} style={{ ['--k' as string]: '#dc2626' }}><small>Tổng chi</small><strong>{vnd(r.total_out)}</strong><span>chênh lệch {vnd(r.total_in - r.total_out)}</span></div>
                        <div className={s.kpi} style={{ ['--k' as string]: '#0b6aa2' }}><small>Tồn cuối kỳ</small><strong>{vnd(r.closing)}</strong><span>{fmtDate(r.to)}</span></div>
                    </div>

                    <div className={s.grid2}>
                        <Card title={`Thu – chi ${group === 'day' ? 'theo ngày' : 'theo tháng'}`} icon="scale">
                            <div className={s.flow} style={{ height: 210 }}>
                                {r.rows.slice(-60).map((x) => (
                                    <div key={x.period} className={s.flowCol} title={`${x.period}: thu ${vnd(x.in)} · chi ${vnd(x.out)}`}>
                                        <div className={s.flowBars}>
                                            <i className={s.flowIn} style={{ height: `${Math.max(x.in ? 4 : 1, (x.in / maxNet) * 100)}%` }} />
                                            <i className={s.flowOut} style={{ height: `${Math.max(x.out ? 4 : 1, (x.out / maxNet) * 100)}%` }} />
                                        </div>
                                        <span>{group === 'day' ? x.period.slice(8) : x.period.slice(5)}</span>
                                    </div>
                                ))}
                            </div>
                            <div className={s.flowLegend}><span><i style={{ background: '#059669' }} />Thu</span><span><i style={{ background: '#dc2626' }} />Chi</span></div>
                        </Card>
                        <Card title="Cơ cấu theo quỹ" icon="wallet">
                            {r.by_account.length === 0 ? <div className={s.empty}>Không có dữ liệu.</div> : r.by_account.map((x) => (
                                <div key={x.name} style={{ marginBottom: 12 }}>
                                    <b>{x.name}</b>
                                    <div className={s.hbar} style={{ gridTemplateColumns: '50px 1fr 120px' }}><span>Thu</span><RateBar value={(x.in / Math.max(1, r.total_in)) * 100} color="#059669" /><b>{vnd(x.in)}</b></div>
                                    <div className={s.hbar} style={{ gridTemplateColumns: '50px 1fr 120px' }}><span>Chi</span><RateBar value={(x.out / Math.max(1, r.total_out)) * 100} color="#dc2626" /><b>{vnd(x.out)}</b></div>
                                </div>
                            ))}
                        </Card>
                    </div>

                    <div className={s.grid2} style={{ gridTemplateColumns: '1fr 1fr' }}>
                        <Card title="Cơ cấu khoản thu" icon="arrowIn">{ins.length === 0 ? <div className={s.empty}>Không có.</div> : <Donut center={String(ins.length)} sub="nguồn thu" data={ins.map((x, i) => ({ label: x.name, value: x.total, color: x.color ?? PALETTE[i % PALETTE.length] }))} />}</Card>
                        <Card title="Cơ cấu khoản chi" icon="arrowOut">{outs.length === 0 ? <div className={s.empty}>Không có.</div> : <Donut center={String(outs.length)} sub="hạng mục chi" data={outs.map((x, i) => ({ label: x.name, value: x.total, color: x.color ?? PALETTE[i % PALETTE.length] }))} />}</Card>
                    </div>

                    <section className={c.panel}>
                        <div className={c.tableWrap}>
                            <table className={c.table}>
                                <thead><tr><th>{group === 'day' ? 'Ngày' : 'Tháng'}</th><th style={{ textAlign: 'right' }}>Giao dịch</th><th style={{ textAlign: 'right' }}>Thu</th><th style={{ textAlign: 'right' }}>Chi</th><th style={{ textAlign: 'right' }}>Chênh lệch</th><th style={{ textAlign: 'right' }}>Tồn cuối kỳ</th></tr></thead>
                                <tbody>
                                <tr style={{ background: '#f4f9fd' }}><td><b>Tồn đầu kỳ</b></td><td /><td /><td /><td /><td style={{ textAlign: 'right' }}><Money v={r.opening} dir="neutral" /></td></tr>
                                {[...r.rows].reverse().map((x) => (
                                    <tr key={x.period}><td>{group === 'day' ? fmtDate(x.period) : x.period}</td><td style={{ textAlign: 'right' }}>{x.count}</td>
                                        <td style={{ textAlign: 'right' }}><Money v={x.in} dir="in" /></td><td style={{ textAlign: 'right' }}><Money v={x.out} dir="out" /></td>
                                        <td style={{ textAlign: 'right' }}><span className={`${s.money} ${x.net >= 0 ? s.in : s.out}`}>{x.net >= 0 ? '+' : ''}{vnd(x.net)}</span></td><td style={{ textAlign: 'right' }}><Money v={x.closing} dir="neutral" /></td></tr>
                                ))}
                                <tr style={{ background: '#f4f9fd' }}><td><b>Cộng kỳ</b></td><td /><td style={{ textAlign: 'right' }}><Money v={r.total_in} dir="in" /></td><td style={{ textAlign: 'right' }}><Money v={r.total_out} dir="out" /></td><td /><td style={{ textAlign: 'right' }}><Money v={r.closing} dir="neutral" /></td></tr>
                                </tbody>
                            </table>
                        </div>
                    </section>
                    <div className={s.printOnly}>Người lập biểu ______________ &nbsp;&nbsp; Kế toán trưởng ______________ &nbsp;&nbsp; Hiệu trưởng ______________</div>
                </>
            )}
        </>
    );
}