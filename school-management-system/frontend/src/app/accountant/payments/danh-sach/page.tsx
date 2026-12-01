'use client';
// Danh sách phiếu chi (/accountant/payments/danh-sach) – lọc, tìm, duyệt/chi hàng loạt, xuất Excel
import { useRouter, useSearchParams } from 'next/navigation';
import React, { Suspense, useState } from 'react';
import { BulkModal, Btn, CatDot, Empty, ErrorBox, Loading, Pager, StatusPill, Voucher, VoucherDrawer, downloadCsv, fmtD, num, qs, todayStr, useDebounced, useLoad, usePv, useTa, vc, vnd, Page, ST } from '../_pv';

type Res = { data: Voucher[]; meta: Page; sum_filtered: number; counts: Record<string, number>; sums: Record<string, number> };
const B = '/accountant/payments';
function Inner() {
    const { meta, yearId } = usePv(); const { toast, refresh } = useTa(); const router = useRouter(); const sp = useSearchParams();
    const [status, setStatus] = useState(sp.get('status') || ''); const [q, setQ] = useState(''); const [cat, setCat] = useState(0); const [method, setMethod] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
    const [sort, setSort] = useState('new'); const [overdue, setOverdue] = useState(sp.get('overdue') === '1'); const [mine, setMine] = useState(false); const [page, setPage] = useState(1);
    const [open, setOpen] = useState(0); const [sel, setSel] = useState<number[]>([]); const [bulk, setBulk] = useState<'approve' | 'pay' | null>(null); const dq = useDebounced(q);
    const query = qs({ status, q: dq, category_id: cat, method, from, to, sort, overdue, mine, page, year_id: yearId });
    const { data, err, loading, reload } = useLoad(() => vc<Res>(query), [query]);
    const reset = () => { setPage(1); setSel([]); };
    const rows = data?.data || []; const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    const exp = async () => { try { const r = await vc<Res>(qs({ status, q: dq, category_id: cat, method, from, to, sort, overdue, mine, year_id: yearId, export: 1 })); downloadCsv(`phieu-chi-${todayStr()}.csv`, ['Mã phiếu', 'Ngày lập', 'Người nhận', 'Nội dung', 'Danh mục', 'Hình thức', 'Số tiền', 'Trạng thái', 'Người lập', 'Mã giao dịch'], r.data.map((v) => [v.code, fmtD(v.voucher_date), v.payee_name, v.purpose, v.cat_name, v.method_label, v.total_amount, v.status_label, v.requested_name, v.paid_ref])); } catch (e) { toast((e as Error).message, 'err'); } };
    const tabs: [string, string][] = [['', 'Tất cả'], ['draft', 'Nháp'], ['pending', 'Chờ duyệt'], ['approved', 'Chờ chi'], ['paid', 'Đã chi'], ['rejected', 'Từ chối'], ['cancelled', 'Đã hủy']];
    const total = Object.values(data?.counts || {}).reduce((a, b) => a + b, 0);
    return (
        <div className="ta-page">
            <div className="pv-bucket">{tabs.slice(0, 6).map(([k, l]) => { const n = k ? data?.counts[k] ?? 0 : total; const s = k ? data?.sums[k] ?? 0 : 0; const tone = k ? ST[k].tone : 'teal'; return (
                <button key={k || 'all'} className={`${status === k ? 'on' : ''} t-${tone}`} style={!k ? { ['--c' as string]: '#0f766e', ['--cs' as string]: '#ccfbf1' } : undefined} onClick={() => { setStatus(k); reset(); }}><small>{l}</small><b>{num(n)}</b><em>{k ? vnd(s) : 'phiếu trong năm học'}</em></button>); })}</div>
            <section className="ta-card"><div className="ta-card-b">
                <div className="ta-filters" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input className="ta-search" style={{ flex: '1 1 220px' }} placeholder="Tìm mã phiếu, người nhận, nội dung, mã giao dịch…" value={q} onChange={(e) => { setQ(e.target.value); reset(); }} />
                    <select value={cat} onChange={(e) => { setCat(Number(e.target.value)); reset(); }}><option value={0}>Mọi danh mục</option>{meta.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                    <select value={method} onChange={(e) => { setMethod(e.target.value); reset(); }}><option value="">Mọi hình thức</option>{Object.entries(meta.methods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                    <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); reset(); }} aria-label="Từ ngày" /><input type="date" value={to} onChange={(e) => { setTo(e.target.value); reset(); }} aria-label="Đến ngày" />
                    <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Mới nhất</option><option value="old">Cũ nhất</option><option value="amount">Số tiền lớn nhất</option><option value="due">Gần hạn nhất</option></select>
                    <label className="pv-chk"><input type="checkbox" checked={overdue} onChange={(e) => { setOverdue(e.target.checked); reset(); }} />Quá hạn</label>
                    <label className="pv-chk"><input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); reset(); }} />Của tôi</label>
                    <Btn size="sm" onClick={exp}>Xuất Excel</Btn><Btn tone="primary" size="sm" onClick={() => router.push(`${B}/tao-moi`)}>+ Lập phiếu</Btn>
                </div>
                {data && <div className="pv-sum" style={{ marginTop: 12 }}><div><small>Kết quả lọc</small><b>{num(data.meta.total)} phiếu</b></div><div><small>Tổng tiền</small><b>{vnd(data.sum_filtered)}</b></div></div>}
            </div></section>
            {loading && !data ? <Loading /> : err || !data ? <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} /> : rows.length === 0 ? <Empty icon="doc" title="Không có phiếu chi nào" text="Thử đổi bộ lọc hoặc lập phiếu chi mới." action={<Btn tone="primary" onClick={() => router.push(`${B}/tao-moi`)}>Lập phiếu chi</Btn>} /> : (
                <section className="ta-card"><div className="ta-tablewrap"><table className="ta-tbl"><thead><tr><th style={{ width: 34 }}><input type="checkbox" checked={sel.length > 0 && sel.length === rows.filter((r) => r.can.approve || r.can.pay).length} onChange={(e) => setSel(e.target.checked ? rows.filter((r) => r.can.approve || r.can.pay).map((r) => r.id) : [])} aria-label="Chọn tất cả" /></th><th>Mã phiếu</th><th>Người nhận / nội dung</th><th>Danh mục</th><th>Ngày lập</th><th className="pv-money">Số tiền</th><th>Trạng thái</th></tr></thead><tbody>
                {rows.map((v) => <tr key={v.id} className="pv-tr" onClick={() => setOpen(v.id)}>
                    <td onClick={(e) => e.stopPropagation()}>{(v.can.approve || v.can.pay) && <input type="checkbox" checked={sel.includes(v.id)} onChange={() => toggle(v.id)} />}</td>
                    <td><b>{v.code}</b>{v.ref_type === 'refund' && <small>Hoàn trả</small>}</td><td><b>{v.payee_name}</b><small>{v.purpose}</small></td><td><CatDot c={v.cat_color} name={v.cat_name} /></td><td>{fmtD(v.voucher_date)}{v.due_date && ['pending', 'approved'].includes(v.status) && <small>Hạn {fmtD(v.due_date)}</small>}</td>
                    <td className="pv-money"><b>{num(v.total_amount)}</b>{v.high && <small>Giá trị lớn</small>}</td><td><StatusPill v={v} /></td></tr>)}</tbody></table></div>
                    <Pager page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} /></section>)}
            {sel.length > 0 && <div className="pv-bulk"><span><b>{sel.length}</b> phiếu đã chọn</span><div className="pv-row"><Btn size="sm" onClick={() => setSel([])}>Bỏ chọn</Btn>{rows.filter((r) => sel.includes(r.id)).every((r) => r.can.approve) && <Btn tone="success" size="sm" onClick={() => setBulk('approve')}>Duyệt hàng loạt</Btn>}{rows.filter((r) => sel.includes(r.id)).every((r) => r.can.pay) && <Btn tone="primary" size="sm" onClick={() => setBulk('pay')}>Chi hàng loạt</Btn>}</div></div>}
            {bulk && <BulkModal kind={bulk} ids={sel} onClose={() => setBulk(null)} onDone={(m) => { toast(m); setBulk(null); setSel([]); reload(); refresh(); }} />}
            {open > 0 && <VoucherDrawer id={open} onClose={() => setOpen(0)} onChanged={() => { reload(); refresh(); }} onEdit={(id) => router.push(`${B}/tao-moi?id=${id}`)} />}
            <style>{`.pv-tr{cursor:pointer}.pv-tr:hover{background:var(--soft)}.pv-chk{display:inline-flex;gap:6px;align-items:center;font-size:13px;font-weight:600}.ta-tbl td small{display:block;color:var(--mute);font-size:11.5px}`}</style>
        </div>
    );
}
export default function ListPage() { return <Suspense fallback={<Loading />}><Inner /></Suspense>; }