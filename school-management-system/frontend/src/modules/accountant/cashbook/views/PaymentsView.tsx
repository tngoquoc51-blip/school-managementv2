'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { EmptyState, ErrorState, Pagination, SkeletonRows } from '@/modules/admin/categories/components/ui';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../cashbook.module.css';
import { cashApi, errorMessage } from '../cashApi';
import { fmtDateTime, vnd } from '../format';
import type { Lookups, Meta, PendingPayment } from '../types';
import CIcon from '../components/CIcon';
import { Money } from '../components/Bits';
import ReasonModal from '../components/ReasonModal';

interface Props { lookups: Lookups; refreshKey: number; onChanged: () => void }

export default function PaymentsView({ lookups, refreshKey, onChanged }: Props) {
    const fb = useFeedback();
    const [rows, setRows] = useState<PendingPayment[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [q, setQ] = useState('');
    const [method, setMethod] = useState('');
    const [page, setPage] = useState(1);
    const [per, setPer] = useState(15);
    const [sel, setSel] = useState<number[]>([]);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [rej, setRej] = useState<PendingPayment | null>(null);
    const dq = useDebounce(q, 300);

    const load = useCallback(() => {
        setLoading(true); setErr(null);
        cashApi.pendingPayments({ search: dq, method, page, per_page: per }).then((r) => { setRows(r.items); setMeta(r.meta); setSel([]); }).catch((e) => setErr(errorMessage(e))).finally(() => setLoading(false));
    }, [dq, method, page, per]);
    useEffect(load, [load, refreshKey]);

    const allOn = rows.length > 0 && sel.length === rows.length;
    const selSum = rows.filter((r) => sel.includes(r.id)).reduce((a, r) => a + r.amount, 0);

    const confirmOne = async (p: PendingPayment) => {
        setBusy(true);
        try { await cashApi.confirmPayment(p.id); fb.success('Đã xác nhận thu', `${p.receipt_code} · ${vnd(p.amount)}`); load(); onChanged(); }
        catch (e) { fb.error('Không xác nhận được', errorMessage(e)); } finally { setBusy(false); }
    };
    const confirmMany = async () => {
        if (!(await fb.confirm({ title: `Xác nhận ${sel.length} phiếu nộp?`, message: `Tổng ${vnd(selSum)} sẽ được ghi vào sổ quỹ.`, confirmLabel: 'Xác nhận' }))) return;
        setBusy(true);
        try {
            const r = await cashApi.confirmPayments(sel);
            fb.success(`Đã xác nhận ${r.confirmed} phiếu`); r.failed.forEach((f) => fb.warning(`Phiếu #${f.id}`, f.message));
            load(); onChanged();
        } catch (e) { fb.error('Không xác nhận được', errorMessage(e)); } finally { setBusy(false); }
    };

    return (
        <section className={c.panel}>
            <div className={c.toolbar} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
                <div className={s.okBox} style={{ background: '#eef6ff', borderColor: '#bcd7f5', color: '#1e4f8a' }}><CIcon name="info" /> Học sinh / phụ huynh nộp học phí qua cổng sẽ chờ ở đây. Khi xác nhận, khoản thu tự động ghi vào sổ quỹ và trừ công nợ học phí của học sinh.</div>
                <div className={s.filters}>
                    <label className={c.search} style={{ flex: 1, minWidth: 240 }}><CIcon name="search" size={18} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Tìm học sinh, mã phiếu, mã giao dịch…" /></label>
                    <select className={c.select} value={method} onChange={(e) => { setMethod(e.target.value); setPage(1); }}><option value="">Mọi hình thức</option>{Object.entries(lookups.methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <button className={c.btnPrimary} disabled={busy || sel.length === 0} onClick={confirmMany}><CIcon name="check" size={16} /> Xác nhận đã chọn{sel.length ? ` (${sel.length} · ${vnd(selSum)})` : ''}</button>
                </div>
            </div>

            {err ? <ErrorState message={err} onRetry={load} /> : loading ? <table className={c.table}><tbody><SkeletonRows rows={6} cols={6} /></tbody></table> : rows.length === 0 ? (
                <EmptyState icon="check" title="Không có phiếu nộp nào đang chờ" hint="Mọi khoản học phí đã được xác nhận." />
            ) : (
                <>
                    <div className={c.tableWrap}>
                        <table className={c.table} style={{ minWidth: 900 }}>
                            <thead><tr><th style={{ width: 40 }}><input type="checkbox" checked={allOn} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} aria-label="Chọn tất cả" /></th><th>Học sinh</th><th>Khoản nộp</th><th>Hình thức / mã giao dịch</th><th style={{ textAlign: 'right' }}>Số tiền</th><th>Thời gian</th><th /></tr></thead>
                            <tbody>
                            {rows.map((r) => (
                                <tr key={r.id}>
                                    <td><input type="checkbox" checked={sel.includes(r.id)} onChange={(e) => setSel((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} aria-label={`Chọn ${r.receipt_code}`} /></td>
                                    <td className={s.tdMain}><b>{r.full_name}</b><small>{r.student_code}{r.class_name ? ` · Lớp ${r.class_name}` : ''}</small></td>
                                    <td className={s.tdMain}><b>{r.invoice_title}</b><small>{r.receipt_code} · HĐ {r.invoice_code}</small></td>
                                    <td className={s.tdMain}><b>{lookups.methods[r.method] ?? r.method}</b><small>{r.reference ?? r.payer_note ?? '—'}</small></td>
                                    <td style={{ textAlign: 'right' }}><Money v={r.amount} dir="in" /></td>
                                    <td>{fmtDateTime(r.paid_at)}</td>
                                    <td><div className={s.actionRow}><button className={c.btnPrimary} disabled={busy} onClick={() => confirmOne(r)}>Xác nhận</button><button className={c.btnDangerSoft} disabled={busy} onClick={() => setRej(r)}>Từ chối</button></div></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                    {meta && <Pagination meta={meta} onPage={setPage} onPerPage={(v) => { setPer(v); setPage(1); }} />}
                </>
            )}
            <ReasonModal open={!!rej} danger title={`Từ chối phiếu ${rej?.receipt_code ?? ''}`} label="Lý do từ chối (học sinh sẽ thấy)" confirm="Từ chối" busy={busy} onClose={() => setRej(null)}
                         onSubmit={async (reason) => { if (!rej) return; setBusy(true); try { await cashApi.rejectPayment(rej.id, reason); fb.success('Đã từ chối phiếu nộp'); setRej(null); load(); onChanged(); } catch (e) { fb.error('Không từ chối được', errorMessage(e)); } finally { setBusy(false); } }} />
        </section>
    );
}