'use client';
// Sổ chi (/accountant/payments/so-chi) – các khoản đã chi theo thời gian, đối chiếu với thu học phí
import React, { useState } from 'react';
import { Btn, Card, ErrorBox, Loading, Pager, VoucherDrawer, Empty, downloadCsv, fmtD, monthStart, num, qs, todayStr, useDebounced, useLoad, usePv, useTa, vc, vnd, Page, Voucher, CatDot } from '../_pv';

type Res = { data: (Voucher & { paid_day: string; running: number })[]; meta: Page; total: number; thu_total: number; net: number; from: string; to: string; by_method: { method: string; label: string; n: number; sum: number }[] };
export default function LedgerPage() {
    const { meta } = usePv(); const { toast } = useTa(); const [from, setFrom] = useState(monthStart(todayStr())); const [to, setTo] = useState(todayStr()); const [cat, setCat] = useState(0); const [method, setMethod] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1); const [open, setOpen] = useState(0); const dq = useDebounced(q);
    const query = qs({ from, to, category_id: cat, method, q: dq, page });
    const { data, err, loading, reload } = useLoad(() => vc<Res>(`ledger${query}`), [query]);
    const exp = async () => { try { const r = await vc<Res>(`ledger${qs({ from, to, category_id: cat, method, q: dq, export: 1 })}`); downloadCsv(`so-chi-${from}_${to}.csv`, ['Ngày chi', 'Mã phiếu', 'Người nhận', 'Nội dung', 'Danh mục', 'Hình thức', 'Mã giao dịch', 'Số tiền', 'Lũy kế'], r.data.map((v) => [fmtD(v.paid_day), v.code, v.payee_name, v.purpose, v.cat_name, v.method_label, v.paid_ref, v.total_amount, v.running])); } catch (e) { toast((e as Error).message, 'err'); } };
    return (
        <div className="ta-page">
            <section className="ta-card pv-noprint"><div className="ta-card-b"><div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <label className="pv-chk">Từ <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label><label className="pv-chk">đến <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
                <select value={cat} onChange={(e) => { setCat(Number(e.target.value)); setPage(1); }}><option value={0}>Mọi danh mục</option>{meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <select value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }}><option value="">Mọi hình thức</option>{Object.entries(meta.methods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <input className="ta-search" style={{ flex: '1 1 200px' }} placeholder="Tìm người nhận, nội dung, mã giao dịch…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /><Btn size="sm" onClick={exp}>Xuất Excel</Btn><Btn size="sm" onClick={() => window.print()}>In sổ</Btn></div></div></section>
            {loading && !data ? <Loading /> : err || !data ? <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} /> : <>
                <div className="pv-kpis four"><div className="pv-kpi t-rose"><div className="top"><small>Tổng chi</small></div><b>{vnd(data.total)}</b><em>{num(data.meta.total)} phiếu · {fmtD(data.from)} – {fmtD(data.to)}</em></div>
                    <div className="pv-kpi t-green"><div className="top"><small>Tổng thu học phí</small></div><b>{vnd(data.thu_total)}</b><em>cùng kỳ (đã xác nhận)</em></div>
                    <div className="pv-kpi hero"><div className="top"><small>Chênh lệch thu – chi</small></div><b>{vnd(data.net)}</b><em>{data.net >= 0 ? 'thặng dư' : 'chi vượt thu'}</em></div>
                    <div className="pv-kpi t-sky"><div className="top"><small>Theo hình thức</small></div>{data.by_method.length === 0 ? <em>—</em> : data.by_method.map((m) => <em key={m.method} style={{ display: 'block' }}>{m.label}: <b style={{ fontSize: 13 }}>{vnd(m.sum)}</b></em>)}</div></div>
                {data.data.length === 0 ? <Empty icon="archive" title="Không có khoản chi nào trong kỳ" /> : <Card pad={false}><div className="ta-tablewrap"><table className="ta-tbl"><thead><tr><th>Ngày chi</th><th>Mã phiếu</th><th>Người nhận / nội dung</th><th>Danh mục</th><th>Hình thức</th><th className="pv-money">Số tiền</th><th className="pv-money">Lũy kế</th></tr></thead><tbody>
                {data.data.map((v) => <tr key={v.id} style={{ cursor: 'pointer' }} onClick={() => setOpen(v.id)}><td>{fmtD(v.paid_day)}</td><td><b>{v.code}</b></td><td><b>{v.payee_name}</b><small style={{ display: 'block', color: 'var(--mute)' }}>{v.purpose}</small></td><td><CatDot c={v.cat_color} name={v.cat_name} /></td><td>{v.method_label}{v.paid_ref && <small style={{ display: 'block', color: 'var(--mute)' }}>{v.paid_ref}</small>}</td><td className="pv-money"><b>{num(v.total_amount)}</b></td><td className="pv-money">{num(v.running)}</td></tr>)}</tbody></table></div>
                    <Pager page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} /></Card>}</>}
            {open > 0 && <VoucherDrawer id={open} onClose={() => setOpen(0)} onChanged={reload} />}
        </div>
    );
}