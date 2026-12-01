'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { EmptyState, ErrorState, Pagination, SkeletonRows } from '@/modules/admin/categories/components/ui';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import { addDays, fmtDateTime, signed, today, vnd } from '../format';
import type { CountRow, Lookups, Meta, Reconcile, Shift } from '../types';
import CIcon from '../components/CIcon';
import { ACCOUNT_ICON, AccountSelect, Card, Money } from '../components/Bits';
import CountModal from '../components/CountModal';

type Sub = 'shifts' | 'counts' | 'reconcile';
interface Props { lookups: Lookups; refreshKey: number; onChanged: () => void; onOpenVoucher: (id: number) => void }

export default function ShiftsView({ lookups, refreshKey, onChanged }: Props) {
    const fb = useFeedback();
    const [sub, setSub] = useState<Sub>('shifts');
    const [current, setCurrent] = useState<Shift[]>([]);
    const [rows, setRows] = useState<Shift[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [counts, setCounts] = useState<CountRow[]>([]);
    const [cMeta, setCMeta] = useState<Meta | null>(null);
    const [onlyDiff, setOnlyDiff] = useState(false);
    const [rec, setRec] = useState<Reconcile | null>(null);
    const [from, setFrom] = useState(addDays(today(), -29));
    const [to, setTo] = useState(today());
    const [acc, setAcc] = useState<number | ''>('');
    const [page, setPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const [closing, setClosing] = useState<Shift | null>(null);
    const [countOpen, setCountOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [tick, setTick] = useState(0);

    const load = useCallback(() => {
        setLoading(true); setErr(null);
        const p = sub === 'shifts'
            ? cashApi.shifts({ account_id: acc, from, to, page, per_page: 10 }).then((r) => { setRows(r.items); setMeta(r.meta); setCurrent(r.current); })
            : sub === 'counts'
                ? cashApi.counts({ account_id: acc, from, to, only_diff: onlyDiff, page, per_page: 10 }).then((r) => { setCounts(r.items); setCMeta(r.meta); })
                : cashApi.reconcile(from, to, acc ? Number(acc) : undefined).then(setRec);
        p.catch((e) => setErr(errorMessage(e))).finally(() => setLoading(false));
    }, [sub, acc, from, to, onlyDiff, page]);
    useEffect(load, [load, refreshKey, tick]);

    // ca đang mở luôn hiển thị phía trên, kể cả khi đang ở tab khác
    useEffect(() => { cashApi.shifts({ status: 'open', per_page: 5 }).then((r) => setCurrent(r.current)).catch(() => undefined); }, [refreshKey, tick]);

    const done = () => { setTick((t) => t + 1); onChanged(); };
    const open = async (accountId: number) => {
        setBusy(true);
        try { await cashApi.openShift(accountId); fb.success('Đã mở ca thu'); done(); } catch (e) { fb.error('Không mở được ca', errorMessage(e)); } finally { setBusy(false); }
    };
    const adjust = async (id: number) => {
        if (!(await fb.confirm({ title: 'Tạo phiếu điều chỉnh?', message: 'Hệ thống tạo phiếu thu/chi tương ứng với khoản lệch và gửi duyệt.', confirmLabel: 'Tạo phiếu' }))) return;
        try { const r = await cashApi.adjustCount(id); fb.success('Đã tạo phiếu điều chỉnh chờ duyệt', r.voucher.code); done(); } catch (e) { fb.error('Không tạo được', errorMessage(e)); }
    };

    const idle = lookups.accounts.filter((a) => a.is_active && !current.some((x) => x.account_id === a.id));

    return (
        <>
            <div className={s.grid2} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
                {current.map((x) => (
                    <div key={x.id} className={s.shiftCard}>
                        <span className={s.pulse} />
                        <div style={{ flex: 1, minWidth: 200 }}>
                            <b style={{ fontSize: 19, color: '#0a2236' }}>{x.account_name}</b>
                            <div className={s.muted}>Đang mở từ {fmtDateTime(x.opened_at)} · {x.opened_by}</div>
                            <div className={s.actionRow} style={{ marginTop: 6 }}>
                                <span className={`${s.pill} ${s.pillIn}`}>Thu +{vnd(x.live_in ?? 0)}</span><span className={`${s.pill} ${s.pillOut}`}>Chi −{vnd(x.live_out ?? 0)}</span><span className={`${s.pill} ${s.pillTr}`}>Sổ {vnd(x.live_balance ?? 0)}</span>
                            </div>
                        </div>
                        <button className={c.btnPrimary} onClick={() => setClosing(x)}><CIcon name="lock" size={16} /> Chốt ca</button>
                    </div>
                ))}
                {idle.map((a) => (
                    <div key={a.id} className={`${s.shiftCard} ${s.idle}`}>
                        <span className={s.dot} style={{ background: a.color ?? '#0b6aa2' }}><CIcon name={ACCOUNT_ICON[a.type]} size={18} /></span>
                        <div style={{ flex: 1 }}><b style={{ fontSize: 18, color: '#0a2236' }}>{a.name}</b><div className={s.muted}>Chưa mở ca · số dư {vnd(a.balance)}</div></div>
                        <button className={c.btnSoft} disabled={busy} onClick={() => open(a.id)}><CIcon name="play" size={16} /> Mở ca</button>
                    </div>
                ))}
            </div>

            <div className={s.actionRow}>
                <div className={s.seg}>
                    {([['shifts', 'Lịch sử ca thu', 'clock'], ['counts', 'Kiểm kê quỹ', 'calc'], ['reconcile', 'Đối soát', 'scale']] as const).map(([k, l, ic]) => (
                        <button key={k} type="button" className={sub === k ? s.segOn : ''} onClick={() => { setSub(k); setPage(1); }}><CIcon name={ic} size={16} />{l}</button>
                    ))}
                </div>
                <AccountSelect accounts={lookups.accounts} value={acc} all="Mọi quỹ" onChange={(v) => { setAcc(v); setPage(1); }} />
                <input type="date" className={c.select} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Từ ngày" />
                <input type="date" className={c.select} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Đến ngày" />
                {sub === 'counts' && <label className={s.actionRow} style={{ alignItems: 'center' }}><input type="checkbox" checked={onlyDiff} onChange={(e) => { setOnlyDiff(e.target.checked); setPage(1); }} /> Chỉ biên bản lệch</label>}
                <span style={{ flex: 1 }} />
                <button className={c.btnPrimary} onClick={() => setCountOpen(true)}><CIcon name="calc" size={16} /> Kiểm kê quỹ</button>
            </div>

            {err ? <ErrorState message={err} onRetry={load} /> : loading ? <section className={c.panel}><table className={c.table}><tbody><SkeletonRows rows={5} cols={6} /></tbody></table></section> : sub === 'shifts' ? (
                <section className={c.panel}>
                    {rows.length === 0 ? <EmptyState icon="clock" title="Chưa có ca thu nào" hint="Bấm “Mở ca” ở trên khi bắt đầu thu tiền." /> : (
                        <>
                            <div className={c.tableWrap}><table className={c.table} style={{ minWidth: 900 }}>
                                <thead><tr><th>Quỹ</th><th>Mở ca</th><th>Chốt ca</th><th style={{ textAlign: 'right' }}>Thu</th><th style={{ textAlign: 'right' }}>Chi</th><th style={{ textAlign: 'right' }}>Theo sổ</th><th style={{ textAlign: 'right' }}>Đếm thực tế</th><th style={{ textAlign: 'right' }}>Lệch</th></tr></thead>
                                <tbody>{rows.map((r) => (
                                    <tr key={r.id}>
                                        <td><span className={s.chipDot} style={{ background: r.account_color ?? '#0b6aa2' }} /><b>{r.account_name}</b>{r.note && <><br /><small className={s.muted}>{r.note.replace('[Demo] ', '')}</small></>}</td>
                                        <td>{fmtDateTime(r.opened_at)}<br /><small className={s.muted}>{r.opened_by}</small></td>
                                        <td>{r.closed_at ? <>{fmtDateTime(r.closed_at)}<br /><small className={s.muted}>{r.closed_by}</small></> : <span className={`${s.pill} ${s.pillIn}`}>Đang mở</span>}</td>
                                        <td style={{ textAlign: 'right' }}><Money v={r.status === 'open' ? r.live_in ?? 0 : r.total_in} dir="in" /></td>
                                        <td style={{ textAlign: 'right' }}><Money v={r.status === 'open' ? r.live_out ?? 0 : r.total_out} dir="out" /></td>
                                        <td style={{ textAlign: 'right' }}>{r.expected_amount === null ? '—' : <Money v={r.expected_amount} dir="neutral" />}</td>
                                        <td style={{ textAlign: 'right' }}>{r.counted_amount === null ? '—' : <Money v={r.counted_amount} dir="neutral" />}</td>
                                        <td style={{ textAlign: 'right' }}>{r.diff_amount === null ? '—' : <span className={`${s.money} ${r.diff_amount === 0 ? s.in : s.out}`}>{r.diff_amount === 0 ? 'Khớp' : signed(r.diff_amount)}</span>}</td>
                                    </tr>
                                ))}</tbody></table></div>
                            {meta && <Pagination meta={meta} onPage={setPage} onPerPage={() => undefined} />}
                        </>
                    )}
                </section>
            ) : sub === 'counts' ? (
                <section className={c.panel}>
                    {counts.length === 0 ? <EmptyState icon="calc" title="Chưa có biên bản kiểm kê" /> : (
                        <>
                            <div className={c.tableWrap}><table className={c.table} style={{ minWidth: 800 }}>
                                <thead><tr><th>Thời gian</th><th>Quỹ</th><th style={{ textAlign: 'right' }}>Theo sổ</th><th style={{ textAlign: 'right' }}>Thực tế</th><th style={{ textAlign: 'right' }}>Lệch</th><th>Ghi chú</th><th /></tr></thead>
                                <tbody>{counts.map((r) => (
                                    <tr key={r.id}>
                                        <td>{fmtDateTime(r.counted_at)}<br /><small className={s.muted}>{r.counted_by}{r.shift_id ? ` · ca #${r.shift_id}` : ''}</small></td>
                                        <td><b>{r.account_name}</b></td>
                                        <td style={{ textAlign: 'right' }}><Money v={r.system_balance} dir="neutral" /></td>
                                        <td style={{ textAlign: 'right' }}><Money v={r.counted_amount} dir="neutral" /></td>
                                        <td style={{ textAlign: 'right' }}><span className={`${s.money} ${r.diff_amount === 0 ? s.in : s.out}`}>{r.diff_amount === 0 ? 'Khớp' : signed(r.diff_amount)}</span></td>
                                        <td className={s.tdMain}><small>{(r.note ?? '').replace('[Demo] ', '') || '—'}</small></td>
                                        <td>{r.diff_amount !== 0 && <button className={c.btnSoft} onClick={() => adjust(r.id)}>Lập phiếu điều chỉnh</button>}</td>
                                    </tr>
                                ))}</tbody></table></div>
                            {cMeta && <Pagination meta={cMeta} onPage={setPage} onPerPage={() => undefined} />}
                        </>
                    )}
                </section>
            ) : rec && (
                <>
                    <div className={s.kpis}>
                        <div className={s.kpi}><small><CIcon name="lock" size={16} /> Ca đã chốt</small><strong>{rec.summary.closed}</strong><span>trong khoảng đã chọn</span></div>
                        <div className={s.kpi} style={{ ['--k' as string]: '#dc2626' }}><small>Tổng thiếu quỹ</small><strong>{vnd(rec.summary.shortage)}</strong><span>cộng dồn các ca lệch âm</span></div>
                        <div className={s.kpi} style={{ ['--k' as string]: '#d97706' }}><small>Tổng thừa quỹ</small><strong>{vnd(rec.summary.surplus)}</strong><span>cộng dồn các ca lệch dương</span></div>
                        <div className={s.kpi} style={{ ['--k' as string]: '#7c3aed' }}><small>Học phí chờ xác nhận</small><strong>{rec.summary.pending_payments}</strong><span>{vnd(rec.summary.pending_amount)}</span></div>
                        <div className={s.kpi} style={{ ['--k' as string]: '#0b6aa2' }}><small>Thu tiền mặt ngoài ca</small><strong>{rec.summary.cash_outside_shift}</strong><span>{vnd(rec.summary.cash_outside_amount)} chưa nằm trong ca nào</span></div>
                    </div>
                    <Card title="Các ca đã chốt trong kỳ" icon="scale">
                        {rec.shifts.length === 0 ? <div className={s.empty}>Không có ca nào đã chốt.</div> : rec.shifts.map((x) => (
                            <div key={x.id} className={s.rowItem}>
                                <span className={s.dot} style={{ background: (x.diff_amount ?? 0) === 0 ? '#059669' : '#dc2626' }}><CIcon name={(x.diff_amount ?? 0) === 0 ? 'check' : 'alert'} size={18} /></span>
                                <div><b>{x.account_name} · {fmtDateTime(x.closed_at)}</b><small>Sổ {vnd(x.expected_amount)} · đếm {vnd(x.counted_amount)}{x.note ? ` · ${x.note.replace('[Demo] ', '')}` : ''}</small></div>
                                <span className={`${s.money} ${(x.diff_amount ?? 0) === 0 ? s.in : s.out}`}>{(x.diff_amount ?? 0) === 0 ? 'Khớp' : signed(x.diff_amount ?? 0)}</span>
                            </div>
                        ))}
                    </Card>
                </>
            )}

            <CountModal open={closing !== null || countOpen} lookups={lookups} shift={closing} onClose={() => { setClosing(null); setCountOpen(false); }} onDone={() => { setClosing(null); setCountOpen(false); done(); }} />
        </>
    );
}