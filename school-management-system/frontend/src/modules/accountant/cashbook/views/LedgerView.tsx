'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { EmptyState, ErrorState, Pagination, SkeletonRows } from '@/modules/admin/categories/components/ui';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import { fmtDateTime, monthStart, today, vnd } from '../format';
import type { LedgerRow, LedgerSummary, Lookups, Meta } from '../types';
import CIcon from '../components/CIcon';
import { AccountSelect, DirPill, Money } from '../components/Bits';

interface Props { lookups: Lookups; refreshKey: number; accountId?: number; onOpenVoucher: (id: number) => void }

const SOURCE: Record<string, { l: string; cls: string }> = { payment: { l: 'Học phí', cls: s.pillAuto }, voucher: { l: 'Phiếu thu/chi', cls: s.pillIn }, transfer: { l: 'Chuyển quỹ', cls: s.pillTr } };

export default function LedgerView({ lookups, refreshKey, accountId, onOpenVoucher }: Props) {
    const fb = useFeedback();
    const [acc, setAcc] = useState<number | ''>(accountId ?? '');
    const [dir, setDir] = useState('');
    const [source, setSource] = useState('');
    const [cat, setCat] = useState('');
    const [method, setMethod] = useState('');
    const [from, setFrom] = useState(monthStart());
    const [to, setTo] = useState(today());
    const [q, setQ] = useState('');
    const [min, setMin] = useState('');
    const [page, setPage] = useState(1);
    const [per, setPer] = useState(20);
    const [rows, setRows] = useState<LedgerRow[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [sum, setSum] = useState<LedgerSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const dq = useDebounce(q, 300);

    useEffect(() => { if (accountId) setAcc(accountId); }, [accountId]);

    const params = { account_id: acc, direction: dir, source, category_code: cat, method, from, to, search: dq, min_amount: min ? Number(min.replace(/\D/g, '')) : '' };
    const load = useCallback(() => {
        setLoading(true); setErr(null);
        cashApi.ledger({ ...params, page, per_page: per }).then((r) => { setRows(r.items); setMeta(r.meta); setSum(r.summary); }).catch((e) => setErr(errorMessage(e))).finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [acc, dir, source, cat, method, from, to, dq, min, page, per, refreshKey]);
    useEffect(load, [load]);

    const reset = () => { setAcc(''); setDir(''); setSource(''); setCat(''); setMethod(''); setFrom(monthStart()); setTo(today()); setQ(''); setMin(''); setPage(1); };
    const chg = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

    return (
        <section className={c.panel}>
            <div className={c.toolbar} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
                <div className={s.filters}>
                    <label className={c.search} style={{ flex: 1, minWidth: 240 }}><CIcon name="search" size={18} /><input value={q} onChange={(e) => chg(setQ)(e.target.value)} placeholder="Tìm đối tượng, diễn giải, số chứng từ…" /></label>
                    <AccountSelect accounts={lookups.accounts} value={acc} all="Tất cả quỹ" onChange={chg(setAcc)} />
                    <select className={c.select} value={dir} onChange={(e) => chg(setDir)(e.target.value)}><option value="">Thu & chi</option><option value="in">Chỉ khoản thu</option><option value="out">Chỉ khoản chi</option></select>
                    <select className={c.select} value={source} onChange={(e) => chg(setSource)(e.target.value)}><option value="">Mọi nguồn</option><option value="payment">Học phí (tự động)</option><option value="voucher">Phiếu thu/chi</option><option value="transfer">Chuyển quỹ</option></select>
                </div>
                <div className={s.filters}>
                    <select className={c.select} value={cat} onChange={(e) => chg(setCat)(e.target.value)}>
                        <option value="">Mọi hạng mục</option>
                        {lookups.categories.map((k) => <option key={k.code} value={k.code}>{k.direction === 'in' ? '↓ ' : '↑ '}{k.name}</option>)}
                        <option value="CHUYEN_QUY">Chuyển quỹ</option>
                    </select>
                    <select className={c.select} value={method} onChange={(e) => chg(setMethod)(e.target.value)}><option value="">Mọi hình thức nộp</option>{Object.entries(lookups.methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <input type="date" className={c.select} value={from} onChange={(e) => chg(setFrom)(e.target.value)} aria-label="Từ ngày" />
                    <input type="date" className={c.select} value={to} onChange={(e) => chg(setTo)(e.target.value)} aria-label="Đến ngày" />
                    <input className={c.select} style={{ width: 150 }} value={min} onChange={(e) => chg(setMin)(e.target.value.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.'))} placeholder="Từ số tiền…" />
                    <button className={c.btnGhost} onClick={reset}>Xóa lọc</button>
                    <span style={{ flex: 1 }} />
                    <button className={c.btnSoft} onClick={() => cashApi.exportLedger({ ...params }).catch((e) => fb.error('Không xuất được', errorMessage(e)))}><CIcon name="download" size={16} /> Xuất CSV</button>
                    <button className={c.btnSoft} onClick={() => window.print()}><CIcon name="printer" size={16} /> In sổ</button>
                </div>
            </div>

            {err ? <ErrorState message={err} onRetry={load} /> : loading ? <table className={c.table}><tbody><SkeletonRows rows={10} cols={7} /></tbody></table> : rows.length === 0 ? <EmptyState icon="search" title="Không có giao dịch phù hợp" hint="Thử mở rộng khoảng ngày hoặc bỏ bớt bộ lọc." /> : (
                <>
                    <div className={c.tableWrap}>
                        <table className={c.table} style={{ minWidth: 1000 }}>
                            <thead><tr><th>Thời gian</th><th>Chứng từ</th><th>Quỹ</th><th>Hạng mục</th><th>Đối tượng / diễn giải</th><th style={{ textAlign: 'right' }}>Thu</th><th style={{ textAlign: 'right' }}>Chi</th><th style={{ textAlign: 'right' }}>Số dư quỹ</th></tr></thead>
                            <tbody>
                            {rows.map((r) => (
                                <tr key={r.entry_key} style={{ cursor: r.source !== 'payment' ? 'pointer' : 'default' }} onClick={() => r.source !== 'payment' && onOpenVoucher(r.source_id)}>
                                    <td>{fmtDateTime(r.entry_at)}</td>
                                    <td><b>{r.code}</b><br /><span className={`${s.pill} ${SOURCE[r.source].cls}`}>{SOURCE[r.source].l}</span></td>
                                    <td><span className={s.chipDot} style={{ background: r.account_color ?? '#0b6aa2' }} />{r.account_name}</td>
                                    <td><span className={s.chipDot} style={{ background: r.category_color ?? '#64748b' }} />{r.category_name}{r.method && <><br /><small className={s.muted}>{lookups.methods[r.method] ?? r.method}</small></>}</td>
                                    <td className={s.tdMain}><b>{r.counterparty ?? '—'}</b><small>{r.description}{r.reference ? ` · ${r.reference}` : ''}</small></td>
                                    <td style={{ textAlign: 'right' }}>{r.direction === 'in' && <Money v={r.amount} dir="in" />}</td>
                                    <td style={{ textAlign: 'right' }}>{r.direction === 'out' && <Money v={r.amount} dir="out" />}</td>
                                    <td style={{ textAlign: 'right' }}><Money v={r.balance} dir="neutral" /></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                    {sum && (
                        <div className={s.sumBar}>
                            <span>{sum.count.toLocaleString('vi-VN')} giao dịch</span>
                            <span>Tổng thu<b className={s.in}>{vnd(sum.total_in)}</b></span>
                            <span>Tổng chi<b className={s.out}>{vnd(sum.total_out)}</b></span>
                            <span>Chênh lệch<b className={sum.net >= 0 ? s.in : s.out}>{vnd(sum.net)}</b></span>
                            <span style={{ marginLeft: 'auto' }}><DirPill d="in" /> số dư quỹ tính theo từng quỹ, từ số dư đầu kỳ</span>
                        </div>
                    )}
                    {meta && <Pagination meta={meta} onPage={setPage} onPerPage={(v) => { setPer(v); setPage(1); }} />}
                </>
            )}
        </section>
    );
}