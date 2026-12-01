'use client';
// Đặt tại: frontend/src/app/accountant/students/payments/page.tsx
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import '@/modules/accountant/studentFinance/studentFinance.css';
import { ToastHost, toast } from '@/modules/accountant/studentFinance/Toast';
import { Avatar, Badge, TopBar } from '@/modules/accountant/studentFinance/ui';
import { ReasonDialog } from '@/modules/accountant/studentFinance/ActionDialogs';
import { actionsApi } from '@/modules/accountant/studentFinance/actions.service';
import { PaymentList, PaymentRow } from '@/modules/accountant/studentFinance/actions.types';
import { errMsg } from '@/modules/accountant/studentFinance/service';
import { fmtDateTime, fmtMoney, METHOD_LABEL } from '@/modules/accountant/studentFinance/types';

const TABS = [
    { v: 'pending', l: 'Chờ xác nhận' }, { v: 'confirmed', l: 'Đã xác nhận' },
    { v: 'rejected', l: 'Đã từ chối' }, { v: 'cancelled', l: 'Đã hủy' }, { v: 'all', l: 'Tất cả' },
];
const BADGE: Record<string, ['ok' | 'warn' | 'bad' | 'mut', string]> = {
    confirmed: ['ok', 'Đã xác nhận'], pending: ['warn', 'Chờ xác nhận'], rejected: ['bad', 'Từ chối'], cancelled: ['mut', 'Đã hủy'],
};

export default function PaymentsPage() {
    const [data, setData] = useState<PaymentList | null>(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [f, setF] = useState({ status: 'pending', q: '', method: '', from: '', to: '', page: 1, per_page: 20 });
    const [qInput, setQInput] = useState('');
    const [dlg, setDlg] = useState<null | { kind: 'reject' | 'void'; p: PaymentRow }>(null);
    const first = useRef(true);

    useEffect(() => {
        if (first.current) { first.current = false; return; }
        const t = setTimeout(() => setF((p) => ({ ...p, q: qInput, page: 1 })), 350);
        return () => clearTimeout(t);
    }, [qInput]);

    const load = useCallback(async () => {
        setLoading(true);
        try { setData((await actionsApi.payments(f)).data); }
        catch (e) { toast.error('Không tải được danh sách phiếu thu', errMsg(e)); }
        finally { setLoading(false); }
    }, [f]);
    useEffect(() => { load(); }, [load]);

    const run = async (fn: () => Promise<{ message?: string }>, title: string) => {
        setBusy(true);
        try { const r = await fn(); toast.success(title, r.message); setDlg(null); await load(); }
        catch (e) { toast.error('Thao tác thất bại', errMsg(e)); }
        finally { setBusy(false); }
    };
    const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch, page: patch.page ?? 1 }));
    const cnt = (s: string) => data?.counts?.[s]?.c ?? 0;

    const kpis = data && [
        { l: 'Chờ xác nhận', v: String(cnt('pending')), s: fmtMoney(data.counts?.pending?.a ?? 0), c: '#d97706' },
        { l: 'Thu hôm nay', v: fmtMoney(data.today_total), s: 'Phiếu đã xác nhận trong ngày', c: '#16a34a' },
        { l: 'Phiếu đã xác nhận', v: cnt('confirmed').toLocaleString('vi-VN'), s: fmtMoney(data.counts?.confirmed?.a ?? 0), c: '#12327a' },
        { l: 'Từ chối / hủy', v: String(cnt('rejected') + cnt('cancelled')), s: `${cnt('rejected')} từ chối · ${cnt('cancelled')} hủy`, c: '#dc2626' },
    ];

    return (
        <div className="sf-root">
            <ToastHost />
            <TopBar title="Phiếu thu & xác nhận thanh toán" sub="Xác nhận chuyển khoản học sinh gửi lên, hủy phiếu nhập sai, in phiếu thu" />
            <div className="sf-wrap">
                <div className="sf-kpis">{kpis ? kpis.map((k) => <div key={k.l} className="sf-kpi" style={{ ['--c' as any]: k.c }}><span>{k.l}</span><b>{k.v}</b><em>{k.s}</em></div>)
                    : Array.from({ length: 4 }).map((_, i) => <div key={i} className="sf-kpi"><div className="sf-skel" /></div>)}</div>

                <div className="sf-card">
                    <div className="sf-tabs">
                        {TABS.map((t) => <button key={t.v} className={`sf-tab ${f.status === t.v ? 'on' : ''}`} onClick={() => set({ status: t.v })}>
                            {t.l}{t.v === 'pending' && cnt('pending') > 0 ? <sup>{cnt('pending')}</sup> : null}</button>)}
                    </div>
                    <div className="sf-bar">
                        <input className="sf-in search" placeholder="🔍 Mã phiếu, mã giao dịch, tên/mã học sinh, mã hóa đơn..." value={qInput} onChange={(e) => setQInput(e.target.value)} />
                        <select className="sf-sel" value={f.method} onChange={(e) => set({ method: e.target.value })}>
                            <option value="">Mọi hình thức</option>{['cash', 'bank_transfer', 'card', 'ewallet'].map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}</select>
                        <input type="date" className="sf-in" value={f.from} onChange={(e) => set({ from: e.target.value })} title="Từ ngày" />
                        <input type="date" className="sf-in" value={f.to} onChange={(e) => set({ to: e.target.value })} title="Đến ngày" />
                    </div>

                    <div className="sf-tbl-wrap">
                        <table className="sf-tbl">
                            <thead><tr><th>Phiếu</th><th>Học sinh</th><th>Hóa đơn</th><th>Thời gian</th><th>Hình thức</th><th className="r">Số tiền</th><th>Trạng thái</th><th style={{ minWidth: 230 }}>Thao tác</th></tr></thead>
                            <tbody>
                            {loading && !data && Array.from({ length: 6 }).map((_, i) => <tr key={i}><td colSpan={8}><div className="sf-skel" /></td></tr>)}
                            {data?.items.map((p) => { const b = BADGE[p.status]; return (
                                <tr key={p.id} style={{ cursor: 'default', opacity: loading ? .55 : 1 }}>
                                    <td><b>{p.receipt_code}</b>{p.reference && <div style={{ color: '#64748b', fontSize: 12 }}>{p.reference}</div>}</td>
                                    <td><div className="sf-who"><Avatar name={p.full_name} /><div><Link href={`/accountant/students/${p.student_code}`}><b>{p.full_name}</b></Link><small>{p.student_code} · {p.class_name || '—'}</small></div></div></td>
                                    <td><Link href={`/accountant/invoices/${p.invoice_code}`}>{p.invoice_code}</Link></td><td>{fmtDateTime(p.paid_at)}</td><td>{METHOD_LABEL[p.method] || p.method}</td>
                                    <td className="r"><b>{fmtMoney(p.amount)}</b></td>
                                    <td><Badge kind={b[0]}>{b[1]}</Badge>{p.reject_reason && <div style={{ fontSize: 12, color: '#dc2626' }}>{p.reject_reason}</div>}{p.confirmed_by && p.status === 'confirmed' && <div style={{ fontSize: 12, color: '#64748b' }}>{p.confirmed_by}</div>}</td>
                                    <td><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                        {p.status === 'pending' && <>
                                            <button className="sf-btn sm" disabled={busy} onClick={() => confirm(`Xác nhận đã nhận ${fmtMoney(p.amount)} của ${p.full_name}?`) && run(() => actionsApi.confirm(p.id), 'Đã xác nhận phiếu thu')}>✓ Xác nhận</button>
                                            <button className="sf-btn danger sm" disabled={busy} onClick={() => setDlg({ kind: 'reject', p })}>Từ chối</button></>}
                                        {p.status === 'confirmed' && <>
                                            <a className="sf-btn ghost sm" href={`/accountant/print/receipt/${p.id}`} target="_blank" rel="noreferrer">🖨 In phiếu</a>
                                            <button className="sf-btn ghost sm" disabled={busy} onClick={() => setDlg({ kind: 'void', p })}>Hủy phiếu</button></>}
                                    </div></td>
                                </tr>); })}
                            </tbody>
                        </table>
                        {data && data.items.length === 0 && <div className="sf-empty">Không có phiếu thu nào trong mục này.</div>}
                    </div>

                    {data && <div className="sf-pager">
                        <span>{data.meta.total.toLocaleString('vi-VN')} phiếu · trang {data.meta.page}/{Math.max(data.meta.last_page, 1)}</span>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button className="sf-btn ghost sm" disabled={data.meta.page <= 1} onClick={() => set({ page: data.meta.page - 1 })}>‹ Trước</button>
                            <button className="sf-btn ghost sm" disabled={data.meta.page >= data.meta.last_page} onClick={() => set({ page: data.meta.page + 1 })}>Sau ›</button>
                        </div></div>}
                </div>
            </div>

            {dlg?.kind === 'reject' && <ReasonDialog title={`Từ chối phiếu ${dlg.p.receipt_code}`} hint={`Phiếu ${fmtMoney(dlg.p.amount)} của ${dlg.p.full_name} sẽ không được tính vào công nợ.`}
                                                     confirmLabel="Từ chối phiếu" danger busy={busy} onClose={() => setDlg(null)} onSubmit={(r) => run(() => actionsApi.reject(dlg.p.id, r), 'Đã từ chối phiếu thu')} />}
            {dlg?.kind === 'void' && <ReasonDialog title={`Hủy phiếu ${dlg.p.receipt_code}`} hint="Hủy phiếu đã xác nhận sẽ làm công nợ tăng lại. Nếu phiếu thu từ ví học sinh, tiền sẽ được hoàn vào ví."
                                                   confirmLabel="Hủy phiếu" danger busy={busy} onClose={() => setDlg(null)} onSubmit={(r) => run(() => actionsApi.void(dlg.p.id, r), 'Đã hủy phiếu thu')} />}
        </div>
    );
}