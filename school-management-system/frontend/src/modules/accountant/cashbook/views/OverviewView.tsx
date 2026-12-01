'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { ErrorState, timeAgo } from '@/modules/admin/categories/components/ui';
import { Donut } from '@/modules/admin/notifications/components/Charts';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import { addDays, fmtDate, monthStart, pctChange, today, vnd } from '../format';
import type { Overview } from '../types';
import CIcon from '../components/CIcon';
import { ACCOUNT_ICON, Card, DirPill, FlowChart, Money, RateBar } from '../components/Bits';

export type CashView = 'overview' | 'ledger' | 'vouchers' | 'payments' | 'shifts' | 'reports' | 'masters' | 'audit';
interface Props { refreshKey: number; onGo: (v: CashView, opts?: { accountId?: number; status?: string }) => void; onNewVoucher: (d?: 'in' | 'out' | 'transfer') => void }

const PRESETS: { k: string; l: string; r: () => [string, string] }[] = [
    { k: 'today', l: 'Hôm nay', r: () => [today(), today()] },
    { k: '7d', l: '7 ngày', r: () => [addDays(today(), -6), today()] },
    { k: 'month', l: 'Tháng này', r: () => [monthStart(), today()] },
    { k: '30d', l: '30 ngày', r: () => [addDays(today(), -29), today()] },
    { k: 'year', l: 'Năm nay', r: () => [today().slice(0, 4) + '-01-01', today()] },
];

export default function OverviewView({ refreshKey, onGo, onNewVoucher }: Props) {
    const [preset, setPreset] = useState('month');
    const [d, setD] = useState<Overview | null>(null);
    const [err, setErr] = useState<string | null>(null);

    const load = useCallback(() => {
        const [from, to] = PRESETS.find((p) => p.k === preset)!.r();
        setErr(null);
        cashApi.overview(from, to).then(setD).catch((e) => setErr(errorMessage(e)));
    }, [preset]);
    useEffect(load, [load, refreshKey]);

    if (err) return <ErrorState message={err} onRetry={load} />;
    if (!d) return <div className={s.empty}>Đang tải sổ quỹ…</div>;

    const ins = d.by_category.filter((x) => x.direction === 'in');
    const outs = d.by_category.filter((x) => x.direction === 'out');
    const dIn = pctChange(d.period.in, d.prev.in);
    const dOut = pctChange(d.period.out, d.prev.out);

    return (
        <>
            <div className={s.hero}>
                <div className={s.total}>
                    <small>TỔNG TỒN QUỸ HIỆN TẠI</small>
                    <strong>{vnd(d.total_balance)}</strong>
                    <div className={s.row}>
                        <span>Thu hôm nay<b>{vnd(d.today.in)}</b></span>
                        <span>Chi hôm nay<b>{vnd(d.today.out)}</b></span>
                        <span>{d.today.count} giao dịch</span>
                    </div>
                    <div className={s.actionRow} style={{ marginTop: 16 }}>
                        <button className={s.solidW} onClick={() => onNewVoucher('in')}><CIcon name="arrowIn" size={16} /> Lập phiếu thu</button>
                        <button className={s.ghostW} onClick={() => onNewVoucher('out')}><CIcon name="arrowOut" size={16} /> Lập phiếu chi</button>
                        <button className={s.ghostW} onClick={() => onNewVoucher('transfer')}><CIcon name="swap" size={16} /> Chuyển quỹ</button>
                    </div>
                </div>
                <div className={s.accGrid}>
                    {d.accounts.filter((a) => a.is_active).map((a) => (
                        <button key={a.id} type="button" className={s.acc} style={{ ['--c' as string]: a.color ?? '#0b6aa2' }} onClick={() => onGo('ledger', { accountId: a.id })}>
                            <span className={s.ic}><CIcon name={ACCOUNT_ICON[a.type]} size={20} /></span>
                            <h4>{a.name}</h4>
                            <small>{a.bank_name ?? (a.type === 'cash' ? 'Két quỹ trường' : 'Tài khoản')}{a.account_no ? ` · ${a.account_no}` : ''}</small>
                            <strong>{vnd(a.balance)}</strong>
                            <div className={s.mini}><span className={s.in}>+{vnd(a.total_in)}</span><span className={s.out}>−{vnd(a.total_out)}</span></div>
                        </button>
                    ))}
                </div>
            </div>

            <div className={s.actionRow}>
                <div className={s.seg}>{PRESETS.map((p) => <button key={p.k} type="button" className={preset === p.k ? s.segOn : ''} onClick={() => setPreset(p.k)}>{p.l}</button>)}</div>
                <span className={s.muted} style={{ alignSelf: 'center' }}>{fmtDate(d.range.from)} – {fmtDate(d.range.to)} · so với kỳ trước ({fmtDate(d.range.prev_from)} – {fmtDate(d.range.prev_to)})</span>
            </div>

            <div className={s.kpis}>
                <div className={s.kpi} style={{ ['--k' as string]: '#059669' }}><small><CIcon name="arrowIn" size={16} /> Tổng thu</small><strong>{vnd(d.period.in)}</strong>
                    <span className={`${s.delta} ${dIn >= 0 ? s.up : s.down}`}>{dIn >= 0 ? '▲' : '▼'} {Math.abs(dIn)}%</span> <span>so với kỳ trước</span></div>
                <div className={s.kpi} style={{ ['--k' as string]: '#dc2626' }}><small><CIcon name="arrowOut" size={16} /> Tổng chi</small><strong>{vnd(d.period.out)}</strong>
                    <span className={`${s.delta} ${dOut <= 0 ? s.up : s.down}`}>{dOut >= 0 ? '▲' : '▼'} {Math.abs(dOut)}%</span> <span>so với kỳ trước</span></div>
                <div className={s.kpi} style={{ ['--k' as string]: d.period.net >= 0 ? '#0b6aa2' : '#dc2626' }}><small><CIcon name="scale" size={16} /> Chênh lệch thu – chi</small><strong>{vnd(d.period.net)}</strong><span>{d.period.count.toLocaleString('vi-VN')} giao dịch trong kỳ</span></div>
                <button type="button" className={s.kpi} style={{ ['--k' as string]: '#d97706' }} onClick={() => onGo('payments')}><small><CIcon name="receipt" size={16} /> Học phí chờ xác nhận</small><strong>{d.pending_payments.count}</strong><span>{vnd(d.pending_payments.amount)} chưa vào sổ</span></button>
                <button type="button" className={s.kpi} style={{ ['--k' as string]: '#7c3aed' }} onClick={() => onGo('vouchers', { status: 'pending' })}><small><CIcon name="stamp" size={16} /> Phiếu chờ duyệt</small><strong>{d.pending_vouchers.count}</strong><span>{vnd(d.pending_vouchers.amount)} · {d.draft_vouchers} bản nháp</span></button>
            </div>

            <div className={s.grid2}>
                <Card title="Dòng tiền 30 ngày gần nhất" icon="trendUp"><FlowChart data={d.daily} /></Card>
                <Card title="Thu học phí theo hình thức" icon="wallet" right={<span>{fmtDate(d.range.from)} – {fmtDate(d.range.to)}</span>}>
                    {d.by_method.length === 0 ? <div className={s.empty}>Chưa có học phí trong kỳ.</div> : (
                        <Donut size={150} center={vnd(d.by_method.reduce((a, x) => a + x.total, 0)).replace(' ₫', '')} sub="đồng"
                               data={d.by_method.map((x, i) => ({ label: ({ cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử' } as Record<string, string>)[x.method] ?? x.method, value: x.total, color: ['#059669', '#0b6aa2', '#7c3aed', '#db2777'][i % 4] }))} />
                    )}
                </Card>
            </div>

            <div className={s.grid3}>
                <Card title="Nguồn thu" icon="arrowIn">
                    {ins.length === 0 ? <div className={s.empty}>Không có.</div> : ins.slice(0, 6).map((x) => (
                        <div key={x.code} className={s.hbar}><span>{x.name}</span><RateBar value={(x.total / Math.max(1, d.period.in)) * 100} color={x.color ?? '#059669'} /><b>{vnd(x.total)}</b></div>
                    ))}
                </Card>
                <Card title="Khoản chi lớn nhất" icon="arrowOut">
                    {outs.length === 0 ? <div className={s.empty}>Chưa có khoản chi trong kỳ.</div> : outs.slice(0, 6).map((x) => (
                        <div key={x.code} className={s.hbar}><span>{x.name}</span><RateBar value={(x.total / Math.max(1, d.period.out)) * 100} color={x.color ?? '#dc2626'} /><b>{vnd(x.total)}</b></div>
                    ))}
                </Card>
                <Card title="Hạn mức chi tháng này" icon="target" right={<button className={c.btnGhost} onClick={() => onGo('masters')}>Thiết lập</button>}>
                    {d.budgets.length === 0 ? <div className={s.empty}>Chưa đặt hạn mức. Vào Danh mục để thiết lập.</div> : d.budgets.map((b) => (
                        <div key={b.category_id} className={s.hbar}><span>{b.name}</span><RateBar value={b.percent ?? 0} color={(b.percent ?? 0) > 100 ? '#dc2626' : (b.percent ?? 0) > 80 ? '#d97706' : '#059669'} /><b>{b.percent}%</b></div>
                    ))}
                </Card>
            </div>

            <div className={s.grid2}>
                <Card title="Giao dịch gần đây" icon="receipt" right={<button className={c.btnGhost} onClick={() => onGo('ledger')}>Xem sổ chi tiết</button>}>
                    <div className={s.rowList}>
                        {d.recent.map((r) => (
                            <button key={r.entry_key} type="button" className={s.rowItem} onClick={() => onGo('ledger', { accountId: r.account_id })}>
                                <span className={s.dot} style={{ background: r.category_color ?? '#64748b' }}><CIcon name={r.direction === 'in' ? 'arrowIn' : 'arrowOut'} size={18} /></span>
                                <div><b>{r.description}</b><small>{r.counterparty ?? '—'} · {r.account_name} · {timeAgo(r.entry_at)}</small></div>
                                <Money v={r.amount} dir={r.direction} plus />
                            </button>
                        ))}
                        {d.recent.length === 0 && <div className={s.empty}>Chưa có giao dịch.</div>}
                    </div>
                </Card>
                <Card title="Ca thu & kiểm kê" icon="clock" right={<button className={c.btnGhost} onClick={() => onGo('shifts')}>Mở</button>}>
                    {d.open_shifts.length === 0 ? <div className={s.empty}>Không có ca nào đang mở.</div> : d.open_shifts.map((x) => (
                        <div key={x.id} className={s.rowItem}><span className={s.pulse} /><div><b>{x.account_name}</b><small>Mở {timeAgo(x.opened_at)} bởi {x.opened_by}</small></div></div>
                    ))}
                    <div className={s.sectionTitle}>Kiểm kê gần nhất</div>
                    {d.recent_counts.length === 0 ? <div className={s.empty}>Chưa kiểm kê.</div> : d.recent_counts.map((x) => (
                        <div key={x.id} className={s.rowItem}><div><b>{x.account_name}</b><small>{timeAgo(x.counted_at)} · sổ {vnd(x.system_balance)}</small></div>
                            <span className={`${s.money} ${x.diff_amount === 0 ? s.in : s.out}`}>{x.diff_amount === 0 ? 'Khớp' : `${x.diff_amount > 0 ? '+' : ''}${vnd(x.diff_amount)}`}</span></div>
                    ))}
                </Card>
            </div>
            <DirPillLegend />
        </>
    );
}

function DirPillLegend() {
    return <div className={s.muted} style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>Quy ước: <DirPill d="in" /> <DirPill d="out" /> <DirPill d="transfer" /> Học phí đã xác nhận tự động ghi vào sổ, không cần lập phiếu tay.</div>;
}