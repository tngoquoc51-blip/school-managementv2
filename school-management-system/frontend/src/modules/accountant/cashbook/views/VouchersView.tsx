'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { EmptyState, ErrorState, Pagination, SkeletonRows } from '@/modules/admin/categories/components/ui';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import { fmtDateTime } from '../format';
import type { Lookups, Meta, Voucher } from '../types';
import CIcon from '../components/CIcon';
import { AccountSelect, DirPill, Money, STATUS_LABEL, StatusBadge } from '../components/Bits';

interface Props { lookups: Lookups; refreshKey: number; initialStatus?: string; onOpen: (id: number) => void; onNew: (d?: 'in' | 'out' | 'transfer') => void }

const TABS = ['', 'pending', 'draft', 'approved', 'rejected', 'void'] as const;

export default function VouchersView({ lookups, refreshKey, initialStatus = '', onOpen, onNew }: Props) {
    const fb = useFeedback();
    const [status, setStatus] = useState(initialStatus);
    const [dir, setDir] = useState('');
    const [acc, setAcc] = useState<number | ''>('');
    const [cat, setCat] = useState('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [q, setQ] = useState('');
    const [sort, setSort] = useState('voucher_at');
    const [page, setPage] = useState(1);
    const [per, setPer] = useState(15);
    const [rows, setRows] = useState<Voucher[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [counts, setCounts] = useState<Record<string, number>>({});
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const dq = useDebounce(q, 300);

    useEffect(() => setStatus(initialStatus), [initialStatus]);

    const params = { status, direction: dir, account_id: acc, category_id: cat, from, to, search: dq, sort };
    const load = useCallback(() => {
        setLoading(true); setErr(null);
        cashApi.vouchers({ ...params, page, per_page: per }).then((r) => { setRows(r.items); setMeta(r.meta); setCounts(r.counts); }).catch((e) => setErr(errorMessage(e))).finally(() => setLoading(false));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status, dir, acc, cat, from, to, dq, sort, page, per, refreshKey]);
    useEffect(load, [load]);

    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const chg = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

    return (
        <section className={c.panel}>
            <div className={c.toolbar} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
                <div className={s.tabsRow}>
                    {TABS.map((t) => (
                        <button key={t} type="button" className={`${s.tabBtn} ${status === t ? s.tabBtnOn : ''}`} onClick={() => chg(setStatus)(t)}>
                            {t === '' ? 'Tất cả' : STATUS_LABEL[t]}<em>{t === '' ? total : counts[t] ?? 0}</em>
                        </button>
                    ))}
                </div>
                <div className={s.filters}>
                    <label className={c.search} style={{ flex: 1, minWidth: 240 }}><CIcon name="search" size={18} /><input value={q} onChange={(e) => chg(setQ)(e.target.value)} placeholder="Tìm số phiếu, đối tượng, diễn giải…" /></label>
                    <select className={c.select} value={dir} onChange={(e) => chg(setDir)(e.target.value)}><option value="">Thu / chi / chuyển</option><option value="in">Phiếu thu</option><option value="out">Phiếu chi</option><option value="transfer">Chuyển quỹ</option></select>
                    <AccountSelect accounts={lookups.accounts} value={acc} all="Mọi quỹ" onChange={chg(setAcc)} />
                    <select className={c.select} value={cat} onChange={(e) => chg(setCat)(e.target.value)}><option value="">Mọi hạng mục</option>{lookups.categories.filter((k) => k.code !== 'HOC_PHI').map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
                    <input type="date" className={c.select} value={from} onChange={(e) => chg(setFrom)(e.target.value)} aria-label="Từ ngày" />
                    <input type="date" className={c.select} value={to} onChange={(e) => chg(setTo)(e.target.value)} aria-label="Đến ngày" />
                    <select className={c.select} value={sort} onChange={(e) => setSort(e.target.value)}><option value="voucher_at">Mới nhất</option><option value="amount">Số tiền lớn nhất</option><option value="code">Số phiếu</option></select>
                </div>
                <div className={s.actionRow}>
                    <button className={c.btnPrimary} onClick={() => onNew('in')}><CIcon name="arrowIn" size={16} /> Phiếu thu</button>
                    <button className={c.btnPrimary} onClick={() => onNew('out')}><CIcon name="arrowOut" size={16} /> Phiếu chi</button>
                    <button className={c.btnSoft} onClick={() => onNew('transfer')}><CIcon name="swap" size={16} /> Chuyển quỹ</button>
                    <span style={{ flex: 1 }} />
                    <button className={c.btnSoft} onClick={() => cashApi.exportVouchers({ status, direction: dir, from, to }).catch((e) => fb.error('Không xuất được', errorMessage(e)))}><CIcon name="download" size={16} /> Xuất CSV</button>
                </div>
            </div>

            {err ? <ErrorState message={err} onRetry={load} /> : loading ? <table className={c.table}><tbody><SkeletonRows rows={8} cols={6} /></tbody></table> : rows.length === 0 ? (
                <EmptyState icon="receipt" title="Chưa có phiếu nào" hint="Lập phiếu thu, phiếu chi hoặc chuyển quỹ giữa các tài khoản." action={<button className={c.btnPrimary} onClick={() => onNew('in')}>Lập phiếu</button>} />
            ) : (
                <>
                    <div className={c.tableWrap}>
                        <table className={c.table} style={{ minWidth: 900 }}>
                            <thead><tr><th>Số phiếu</th><th>Loại</th><th>Quỹ</th><th>Hạng mục / diễn giải</th><th style={{ textAlign: 'right' }}>Số tiền</th><th>Trạng thái</th><th>Ngày</th></tr></thead>
                            <tbody>
                            {rows.map((v) => (
                                <tr key={v.id} style={{ cursor: 'pointer' }} onClick={() => onOpen(v.id)}>
                                    <td><b>{v.code}</b><br /><small className={s.muted}>{v.created_by}</small></td>
                                    <td><DirPill d={v.direction} /></td>
                                    <td><span className={s.chipDot} style={{ background: v.account_color ?? '#0b6aa2' }} />{v.account_name}{v.to_account_name && <><br /><small className={s.muted}>→ {v.to_account_name}</small></>}</td>
                                    <td className={s.tdMain}><b>{v.category_name ?? 'Chuyển quỹ'}</b><small>{v.description}</small></td>
                                    <td style={{ textAlign: 'right' }}><Money v={v.amount} dir={v.direction === 'in' ? 'in' : v.direction === 'out' ? 'out' : 'neutral'} /></td>
                                    <td><StatusBadge st={v.status} /></td>
                                    <td>{fmtDateTime(v.voucher_at)}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                    {meta && <Pagination meta={meta} onPage={setPage} onPerPage={(v) => { setPer(v); setPage(1); }} />}
                </>
            )}
        </section>
    );
}