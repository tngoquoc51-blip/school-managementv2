'use client';

import { useState } from 'react';
import s from '../wallet.module.css';
import { api } from '../api';
import { monthLabel, money } from '../format';
import { useLoad } from '../hooks';
import { TxList } from '../parts';
import { Card, ErrorBox, Ico, Skeleton } from '../ui';

export default function HistoryView({ refreshKey, openTx }: { refreshKey: number; openTx: (id: number) => void }) {
    const [type, setType] = useState('');
    const [status, setStatus] = useState('');
    const [month, setMonth] = useState('');
    const [q, setQ] = useState('');
    const [qq, setQq] = useState('');
    const [page, setPage] = useState(1);
    const { data, err, loading, reload } = useLoad(() => api.ledger({ type, status, month, q: qq, page }), [type, status, month, qq, page, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={8} />;
    const set = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <div className={s.seg}>
                    <button className={type === '' ? s.segOn : ''} onClick={() => set(setType)('')}>Tất cả</button>
                    {Object.entries(data.types).map(([k, l]) => <button key={k} className={type === k ? s.segOn : ''} onClick={() => set(setType)(k)}>{l}</button>)}
                </div>
                <span className={s.spacer} />
                <select className={s.select} value={status} onChange={(e) => set(setStatus)(e.target.value)}><option value="">Mọi trạng thái</option>{Object.entries(data.statuses).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <select className={s.select} value={month} onChange={(e) => set(setMonth)(e.target.value)}><option value="">Mọi tháng</option>{data.months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>
                <form onSubmit={(e) => { e.preventDefault(); setQq(q.trim()); setPage(1); }} className={s.toolbar} style={{ gap: 6 }}>
                    <input className={s.select} placeholder="Tìm nội dung, mã giao dịch…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 220 }} />
                    <button className={s.iconBtn} type="submit" aria-label="Tìm"><Ico name="search" size={17} /></button>
                </form>
            </div>
            <div className={s.kpis}>
                <div className={`${s.kpi} ${s.kpiSky}`}><small>Số giao dịch phù hợp</small><strong>{data.total}</strong></div>
                <div className={`${s.kpi} ${s.kpiGreen}`}><small>Tiền vào (thành công)</small><strong className={s.kpiMoney}>{money(data.sum_in)}</strong></div>
                <div className={`${s.kpi} ${s.kpiAmber}`}><small>Tiền ra (thành công)</small><strong className={s.kpiMoney}>{money(data.sum_out)}</strong></div>
            </div>
            <Card><div style={{ opacity: loading ? 0.5 : 1 }}><TxList items={data.items} onOpen={openTx} /></div>
                {data.pages > 1 && (
                    <div className={s.pager}>
                        <button className={s.iconBtn} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Trang trước"><Ico name="chevL" /></button>
                        <span>Trang {data.page}/{data.pages}</span>
                        <button className={s.iconBtn} disabled={page >= data.pages} onClick={() => setPage(page + 1)} aria-label="Trang sau"><Ico name="chevR" /></button>
                    </div>
                )}
            </Card>
        </div>
    );
}