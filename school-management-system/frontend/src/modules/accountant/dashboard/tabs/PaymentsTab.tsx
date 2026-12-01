'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { METHOD, P_STATUS, TERM, fmtD, fmtDT, vnd } from '../format';
import type { InvRow, Paged, PayPage, PayRow } from '../types';
import { Card, Chip, Empty, ErrorBox, Icon, Pager, ReasonDialog, Skeleton, useAsync, useToast } from '../ui';

const STATUS_TABS: { k: string; l: string }[] = [{ k: '', l: 'Tất cả' }, { k: 'pending', l: 'Chờ xác nhận' }, { k: 'confirmed', l: 'Đã xác nhận' }, { k: 'rejected', l: 'Bị từ chối' }, { k: 'cancelled', l: 'Đã hủy' }];

export default function PaymentsTab() {
    const acc = useAcc(); const toast = useToast();
    const [mode, setMode] = useState<'pay' | 'inv'>('pay');
    return (
        <div className={s.stack}>
            <div className={s.seg} role="tablist">
                <button role="tab" aria-selected={mode === 'pay'} className={mode === 'pay' ? s.segOn : ''} onClick={() => setMode('pay')}><Icon name="receipt" size={15} /> Phiếu thu</button>
                <button role="tab" aria-selected={mode === 'inv'} className={mode === 'inv' ? s.segOn : ''} onClick={() => setMode('inv')}><Icon name="book" size={15} /> Hóa đơn</button>
                <span className={s.grow} />
                {acc.me.can_write && <button className={`${s.btn} ${s.primary}`} onClick={() => acc.collect()}><Icon name="plus" size={15} /> Lập phiếu thu</button>}
            </div>
            {mode === 'pay' ? <PayList toast={toast} /> : <InvList />}
        </div>
    );
}

function PayList({ toast }: { toast: (k: 'ok' | 'err' | 'info', m: string) => void }) {
    const acc = useAcc(); const st = useAsync<PayPage>();
    const [f, setF] = useState({ status: '', method: '', term: '', q: '', from: '', to: '' }); const [page, setPage] = useState(1); const [sel, setSel] = useState<number[]>([]);
    const [dlg, setDlg] = useState<null | { kind: 'reject' | 'void'; p: PayRow }>(null); const per = 20;
    useEffect(() => { if (acc.tabFilter?.tab === 'payments' && acc.tabFilter.value) setF((x) => ({ ...x, status: acc.tabFilter!.value })); }, [acc.tabFilter]);
    const load = () => st.run(() => accApi.payments(acc.yearId, f, page, per));
    useEffect(() => { const t = setTimeout(load, f.q ? 250 : 0); return () => clearTimeout(t); }, [f, page, acc.yearId, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = (k: string, v: string) => { setF({ ...f, [k]: v }); setPage(1); setSel([]); };
    const d = st.data;
    const confirm = async (p: PayRow) => { try { const r = await accApi.confirm(p.id); toast('ok', r.message); acc.reload(); } catch (e) { toast('err', errorMessage(e)); } };
    const bulk = async () => { try { const r = await accApi.bulkConfirm(sel); toast(r.data.failed.length ? 'info' : 'ok', r.message + (r.data.failed[0] ? ': ' + r.data.failed[0].message : '')); setSel([]); acc.reload(); } catch (e) { toast('err', errorMessage(e)); } };
    const exp = async () => { try { await accApi.exportPayments(acc.yearId, f); toast('ok', 'Đã xuất file phiếu thu (CSV)'); } catch (e) { toast('err', errorMessage(e)); } };
    const pendingIds = d ? d.items.filter((x) => x.status === 'pending').map((x) => x.id) : [];

    return (
        <>
            {d && <div className={s.statusTabs}>{STATUS_TABS.map((t) => { const c = t.k ? d.counts[t.k as keyof PayPage['counts']] : null; const n = c ? c.count : Object.values(d.counts).reduce((a, x) => a + x.count, 0);
                return <button key={t.k} className={f.status === t.k ? s.stOn : ''} onClick={() => set('status', t.k)}>{t.l}<b>{n}</b>{c && c.amount > 0 && <small>{vnd(c.amount)}</small>}</button>; })}</div>}
            <Card title="Phiếu thu" sub={d ? `${d.total} phiếu · tổng ${vnd(d.sum_amount)}` : ''} right={<>
                <button className={s.btn} onClick={exp}><Icon name="download" size={15} /> Xuất CSV</button>
                {acc.me.can_write && <button className={`${s.btn} ${s.primary}`} disabled={!sel.length} onClick={bulk}><Icon name="check" size={15} /> Xác nhận ({sel.length})</button>}</>}>
                <div className={s.filters}>
                    <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Số phiếu, mã giao dịch, học sinh…" value={f.q} onChange={(e) => set('q', e.target.value)} /></div>
                    <select className={s.input} value={f.method} onChange={(e) => set('method', e.target.value)}><option value="">Mọi hình thức</option>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <select className={s.input} value={f.term} onChange={(e) => set('term', e.target.value)}><option value="">Mọi kỳ thu</option>{Object.entries(TERM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <input className={s.input} type="date" value={f.from} onChange={(e) => set('from', e.target.value)} aria-label="Từ ngày" />
                    <input className={s.input} type="date" value={f.to} onChange={(e) => set('to', e.target.value)} aria-label="Đến ngày" />
                </div>
                {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={320} /> : d.items.length === 0 ? <Empty icon="receipt" title="Không có phiếu thu phù hợp" /> : (
                    <>
                        <div className={s.tableWrap}><table className={s.table}>
                            <thead><tr><th className={s.chk}><input type="checkbox" aria-label="Chọn phiếu chờ" checked={pendingIds.length > 0 && pendingIds.every((i) => sel.includes(i))} disabled={!pendingIds.length} onChange={(e) => setSel(e.target.checked ? pendingIds : [])} /></th><th>Số phiếu</th><th>Học sinh</th><th>Hóa đơn</th><th>Hình thức</th><th className={s.r}>Số tiền</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>{d.items.map((p) => (
                                <tr key={p.id}>
                                    <td className={s.chk}>{p.status === 'pending' && <input type="checkbox" aria-label={`Chọn ${p.receipt_code}`} checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((i) => i !== p.id))} />}</td>
                                    <td><b>{p.receipt_code}</b><small className={s.sub}>{fmtDT(p.paid_at)}</small></td>
                                    <td><button className={s.link} onClick={() => acc.openStudent(p.student_id)}><b>{p.student}</b></button><small className={s.sub}>{p.student_code} · {p.class_name ?? '—'}</small></td>
                                    <td><button className={s.link} onClick={() => p.invoice_id && acc.openInvoice(p.invoice_id)}>{p.invoice_code}</button></td>
                                    <td>{METHOD[p.method] ?? p.method}{p.reference && <small className={s.sub}>{p.reference}</small>}</td>
                                    <td className={s.r}><b>{vnd(p.amount)}</b></td>
                                    <td><Chip tone={P_STATUS[p.status]?.tone ?? 'mute'}>{P_STATUS[p.status]?.label ?? p.status}</Chip>{p.reject_reason && <small className={`${s.sub} ${s.neg}`}>{p.reject_reason}</small>}</td>
                                    <td className={s.actions}>{acc.me.can_write && p.status === 'pending' && <><button className={s.btnSm} onClick={() => confirm(p)}>Xác nhận</button><button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => setDlg({ kind: 'reject', p })}>Từ chối</button></>}
                                        {acc.me.can_write && p.status === 'confirmed' && <button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => setDlg({ kind: 'void', p })}>Hủy phiếu</button>}</td>
                                </tr>))}</tbody></table></div>
                        <Pager page={page} per={per} total={d.total} onPage={setPage} />
                    </>
                )}
            </Card>
            {dlg && <ReasonDialog title={dlg.kind === 'reject' ? `Từ chối phiếu ${dlg.p.receipt_code}` : `Hủy phiếu ${dlg.p.receipt_code}`} sub={`${dlg.p.student} · ${vnd(dlg.p.amount)}`} label={dlg.kind === 'reject' ? 'Lý do từ chối' : 'Lý do hủy phiếu'} cta={dlg.kind === 'reject' ? 'Từ chối phiếu' : 'Hủy phiếu'} danger onClose={() => setDlg(null)}
                                  onSubmit={async (reason) => { const r = dlg.kind === 'reject' ? await accApi.reject(dlg.p.id, reason) : await accApi.voidPay(dlg.p.id, reason); toast('ok', r.message); setDlg(null); acc.reload(); }} />}
        </>
    );
}

function InvList() {
    const acc = useAcc(); const st = useAsync<Paged<InvRow>>();
    const [f, setF] = useState({ q: '', term: '', pay: '', grade: '' }); const [page, setPage] = useState(1); const per = 20;
    const load = () => st.run(() => accApi.invoices(acc.yearId, f, page, per));
    useEffect(() => { const t = setTimeout(load, f.q ? 250 : 0); return () => clearTimeout(t); }, [f, page, acc.yearId, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = (k: string, v: string) => { setF({ ...f, [k]: v }); setPage(1); };
    const d = st.data;
    return (
        <Card title="Hóa đơn" sub="Tra cứu hóa đơn đã phát hành trong năm học">
            <div className={s.filters}>
                <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Mã hóa đơn, tên hoặc mã học sinh…" value={f.q} onChange={(e) => set('q', e.target.value)} /></div>
                <select className={s.input} value={f.term} onChange={(e) => set('term', e.target.value)}><option value="">Mọi kỳ thu</option>{Object.entries(TERM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <select className={s.input} value={f.grade} onChange={(e) => set('grade', e.target.value)}><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
                <select className={s.input} value={f.pay} onChange={(e) => set('pay', e.target.value)}><option value="">Mọi tình trạng</option><option value="paid">Đã đủ</option><option value="partial">Thu một phần</option><option value="unpaid">Chưa thu</option><option value="overdue">Quá hạn</option></select>
            </div>
            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={320} /> : d.items.length === 0 ? <Empty icon="book" title="Không có hóa đơn phù hợp" /> : (
                <>
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Hóa đơn</th><th>Học sinh</th><th>Kỳ</th><th>Hạn</th><th className={s.r}>Phải thu</th><th className={s.r}>Đã thu</th><th className={s.r}>Còn nợ</th></tr></thead>
                        <tbody>{d.items.map((i) => (
                            <tr key={i.id} className={s.click} onClick={() => acc.openInvoice(i.id)}>
                                <td><b>{i.code}</b></td><td>{i.student}<small className={s.sub}>{i.student_code} · {i.class_name ?? '—'}</small></td><td>{TERM[i.term] ?? i.term}</td><td>{fmtD(i.due_date)}</td>
                                <td className={s.r}>{vnd(i.total)}</td><td className={`${s.r} ${s.pos}`}>{vnd(i.paid)}</td><td className={s.r}>{i.balance > 0 ? <Chip tone="danger">{vnd(i.balance)}</Chip> : <Chip tone="ok">Đủ</Chip>}</td>
                            </tr>))}</tbody></table></div>
                    <Pager page={page} per={per} total={d.total} onPage={setPage} />
                </>
            )}
        </Card>
    );
}