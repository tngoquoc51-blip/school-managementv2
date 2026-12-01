'use client';
// Đặt tại: frontend/src/modules/accountant/invoices/Tabs.tsx
// Ba tab phụ của trang Hóa đơn: Đợt thu, Biên lai điện tử, Khiếu nại.
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { actionsApi } from '../studentFinance/actions.service';
import { PaymentList } from '../studentFinance/actions.types';
import { errMsg, studentFinanceApi } from '../studentFinance/service';
import { toast } from '../studentFinance/Toast';
import { fmtDate, fmtDateTime, fmtMoney, METHOD_LABEL, TERM_LABEL } from '../studentFinance/types';
import { Avatar, Badge, Progress } from '../studentFinance/ui';
import { invoiceApi } from './service';
import { DisputeItem, PERIOD_STATUS, PeriodRow } from './types';
import { ReplyDialog } from './Dialogs';

/* ------------------------------- Đợt thu ------------------------------- */
export function PeriodsTab({ year, onOpen }: { year?: number; onOpen: (periodId: number) => void }) {
    const [rows, setRows] = useState<PeriodRow[] | null>(null);
    useEffect(() => { if (!year) return; setRows(null); invoiceApi.periods(year).then((r) => setRows(r.data)).catch((e) => toast.error('Không tải được đợt thu', errMsg(e))); }, [year]);
    return (
        <div className="sf-card"><div className="sf-tbl-wrap"><table className="sf-tbl">
            <thead><tr><th>Đợt thu</th><th>Kỳ</th><th>Thời gian</th><th>Trạng thái</th><th className="r">Số HĐ</th><th className="r">Phải thu</th><th style={{ minWidth: 150 }}>Đã thu</th><th className="r">Quá hạn</th><th /></tr></thead>
            <tbody>
            {!rows && Array.from({ length: 4 }).map((_, i) => <tr key={i}><td colSpan={9}><div className="sf-skel" /></td></tr>)}
            {rows?.map((p) => { const s = PERIOD_STATUS[p.status] || { kind: 'mut' as const, label: p.status }; return (
                <tr key={p.id} onClick={() => onOpen(p.id)}>
                    <td><b>{p.name}</b><div style={{ color: '#64748b', fontSize: 12 }}>{p.code}{p.grade ? ` · Khối ${p.grade}` : ' · Toàn trường'}</div></td>
                    <td>{TERM_LABEL[p.term] || p.term}</td><td>{fmtDate(p.open_date)} → {fmtDate(p.due_date)}</td>
                    <td><Badge kind={s.kind}>{s.label}</Badge></td><td className="r">{p.invoices.toLocaleString('vi-VN')}</td>
                    <td className="r">{fmtMoney(p.billed)}</td>
                    <td><Progress paid={p.collected} billed={p.billed} /><small style={{ color: '#64748b' }}>{fmtMoney(p.collected)}</small></td>
                    <td className="r">{p.overdue > 0 ? <Badge kind="bad">{p.overdue} HĐ</Badge> : '—'}</td>
                    <td><button className="sf-btn ghost sm">Xem hóa đơn →</button></td>
                </tr>); })}
            </tbody></table>
            {rows && rows.length === 0 && <div className="sf-empty">Năm học này chưa có đợt thu nào.</div>}</div></div>
    );
}

/* --------------------------- Biên lai điện tử --------------------------- */
export function ReceiptsTab() {
    const [data, setData] = useState<PaymentList | null>(null);
    const [q, setQ] = useState(''); const [qd, setQd] = useState(''); const [page, setPage] = useState(1);
    const first = useRef(true);
    useEffect(() => { if (first.current) { first.current = false; return; } const t = setTimeout(() => { setQd(q); setPage(1); }, 350); return () => clearTimeout(t); }, [q]);
    const load = useCallback(() => { actionsApi.payments({ status: 'confirmed', q: qd, page, per_page: 20 }).then((r) => setData(r.data)).catch((e) => toast.error('Không tải được biên lai', errMsg(e))); }, [qd, page]);
    useEffect(() => { load(); }, [load]);
    return (
        <div className="sf-card">
            <div className="sf-bar">
                <input className="sf-in search" placeholder="🔍 Số biên lai, mã giao dịch, tên/mã học sinh, số hóa đơn..." value={q} onChange={(e) => setQ(e.target.value)} />
                <Link className="sf-btn ghost" href="/accountant/students/payments">Quản lý phiếu thu / chờ xác nhận →</Link>
            </div>
            <div className="sf-tbl-wrap"><table className="sf-tbl">
                <thead><tr><th>Biên lai</th><th>Học sinh</th><th>Hóa đơn</th><th>Ngày thu</th><th>Hình thức</th><th className="r">Số tiền</th><th>Người thu</th><th /></tr></thead>
                <tbody>
                {!data && Array.from({ length: 5 }).map((_, i) => <tr key={i}><td colSpan={8}><div className="sf-skel" /></td></tr>)}
                {data?.items.map((p) => (
                    <tr key={p.id} style={{ cursor: 'default' }}>
                        <td><b>{p.receipt_code}</b></td>
                        <td><div className="sf-who"><Avatar name={p.full_name} /><div><Link href={`/accountant/students/${p.student_code}`}><b>{p.full_name}</b></Link><small>{p.student_code} · {p.class_name || '—'}</small></div></div></td>
                        <td><Link href={`/accountant/invoices/${p.invoice_code}`}>{p.invoice_code}</Link></td>
                        <td>{fmtDateTime(p.paid_at)}</td><td>{METHOD_LABEL[p.method] || p.method}</td>
                        <td className="r"><b>{fmtMoney(p.amount)}</b></td><td>{p.confirmed_by || '—'}</td>
                        <td><a className="sf-btn ghost sm" href={`/accountant/print/receipt/${p.id}`} target="_blank" rel="noreferrer">🖨 In biên lai</a></td>
                    </tr>))}
                </tbody></table>
                {data && data.items.length === 0 && <div className="sf-empty">Chưa có biên lai nào.</div>}</div>
            {data && <div className="sf-pager"><span>{data.meta.total.toLocaleString('vi-VN')} biên lai · trang {data.meta.page}/{Math.max(data.meta.last_page, 1)}</span>
                <div style={{ display: 'flex', gap: 8 }}><button className="sf-btn ghost sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button>
                    <button className="sf-btn ghost sm" disabled={page >= data.meta.last_page} onClick={() => setPage(page + 1)}>Sau ›</button></div></div>}
        </div>
    );
}

/* ------------------------------- Khiếu nại ------------------------------- */
export function DisputesTab({ onChanged }: { onChanged: () => void }) {
    const [status, setStatus] = useState('open');
    const [data, setData] = useState<{ items: DisputeItem[]; counts: Record<string, number> } | null>(null);
    const [reply, setReply] = useState<DisputeItem | null>(null);
    const [busy, setBusy] = useState(false);
    const load = useCallback(() => { invoiceApi.disputes({ status }).then((r) => setData(r.data)).catch((e) => toast.error('Không tải được khiếu nại', errMsg(e))); }, [status]);
    useEffect(() => { setData(null); load(); }, [load]);
    const submit = async (t: string) => {
        if (!reply) return; setBusy(true);
        try { const r = await studentFinanceApi.replyDispute(reply.id, t); toast.success('Đã trả lời khiếu nại', r.message); setReply(null); load(); onChanged(); }
        catch (e) { toast.error('Trả lời thất bại', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <div className="sf-card">
            <div className="sf-chips">{[['open', `Chưa trả lời (${data?.counts?.open ?? 0})`], ['answered', `Đã trả lời (${data?.counts?.answered ?? 0})`], ['all', 'Tất cả']].map(([v, l]) =>
                <button key={v} className={`sf-chip ${status === v ? 'on' : ''}`} onClick={() => setStatus(v)}>{l}</button>)}</div>
            <div className="sf-pane">
                {!data && <div className="sf-skel" style={{ height: 70 }} />}
                {data?.items.length === 0 && <div className="sf-empty">Không có khiếu nại nào.</div>}
                {data?.items.map((x) => (
                    <div key={x.id} className="sf-inv"><div className="sf-inv-h" style={{ cursor: 'default' }}>
                        <Avatar name={x.full_name} />
                        <div className="grow"><b>{x.full_name}</b> · {x.class_name || '—'} · <Link href={`/accountant/invoices/${x.invoice_code}`}>{x.invoice_code}</Link>
                            <div style={{ margin: '4px 0' }}>{x.message}</div><small style={{ color: '#64748b' }}>{fmtDateTime(x.created_at)}</small>
                            {x.reply && <div style={{ color: '#12327a', marginTop: 6 }}>↳ {x.replied_by}: {x.reply}</div>}</div>
                        {x.status === 'open' ? <><Badge kind="warn">Chưa trả lời</Badge><button className="sf-btn sm" onClick={() => setReply(x)}>Trả lời</button></> : <Badge kind="ok">Đã trả lời</Badge>}
                    </div></div>))}
            </div>
            {reply && <ReplyDialog busy={busy} context={reply.message} onClose={() => setReply(null)} onSubmit={submit} />}
        </div>
    );
}