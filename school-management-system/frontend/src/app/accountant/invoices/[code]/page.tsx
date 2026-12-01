'use client';
// Đặt tại: frontend/src/app/accountant/invoices/[code]/page.tsx
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import '@/modules/accountant/studentFinance/studentFinance.css';
import '@/modules/accountant/invoices/invoices.css';
import { ToastHost, toast } from '@/modules/accountant/studentFinance/Toast';
import { Badge, Modal, TopBar } from '@/modules/accountant/studentFinance/ui';
import { AdjustInvoiceDialog, CollectDialog, ReasonDialog } from '@/modules/accountant/studentFinance/ActionDialogs';
import { actionsApi } from '@/modules/accountant/studentFinance/actions.service';
import { errMsg, studentFinanceApi } from '@/modules/accountant/studentFinance/service';
import { fmtDate, fmtDateTime, fmtMoney, METHOD_LABEL, TERM_LABEL } from '@/modules/accountant/studentFinance/types';
import { ReplyDialog, SendDialog } from '@/modules/accountant/invoices/Dialogs';
import { invoiceApi } from '@/modules/accountant/invoices/service';
import { InvDetail, STATE_LABEL } from '@/modules/accountant/invoices/types';

type Dlg = null | 'collect' | 'adjust' | 'cancel' | 'send' | { reply: number } | { reject: number } | { void: number };
const PAY: Record<string, ['ok' | 'warn' | 'bad' | 'mut', string]> = { confirmed: ['ok', 'Đã xác nhận'], pending: ['warn', 'Chờ xác nhận'], rejected: ['bad', 'Từ chối'], cancelled: ['mut', 'Đã hủy'] };
const TL_ICON: Record<string, string> = { issue: '🧾', create: '🧾', payment: '💵', pending: '⏳', rejected: '⛔', cancelled: '🚫', cancel: '🚫', dispute: '❗', reply: '💬', send: '✉️', print: '🖨️', adjust: '✎' };

export default function InvoiceDetailPage() {
    const { code } = useParams<{ code: string }>();
    const [d, setD] = useState<InvDetail | null>(null);
    const [err, setErr] = useState('');
    const [dlg, setDlg] = useState<Dlg>(null);
    const [busy, setBusy] = useState(false);
    const [origin, setOrigin] = useState('');
    useEffect(() => setOrigin(window.location.origin), []);

    const load = useCallback(async () => {
        try { setD((await invoiceApi.detail(code)).data); setErr(''); } catch (e) { setErr(errMsg(e)); toast.error('Không tải được hóa đơn', errMsg(e)); }
    }, [code]);
    useEffect(() => { load(); }, [load]);

    const run = async (fn: () => Promise<{ message?: string }>, title: string) => {
        setBusy(true);
        try { const r = await fn(); toast.success(title, r.message); setDlg(null); await load(); }
        catch (e) { toast.error('Thao tác thất bại', errMsg(e)); } finally { setBusy(false); }
    };
    const back = { href: '/accountant/invoices', label: 'Danh sách' };
    if (err && !d) return <div className="sf-root"><ToastHost /><TopBar title="Hóa đơn" back={back} /><div className="sf-empty">{err}</div></div>;
    if (!d) return <div className="sf-root"><ToastHost /><TopBar title="Hóa đơn" back={back} /><div className="sf-wrap"><div className="sf-card" style={{ padding: 24 }}><div className="sf-skel" style={{ height: 80 }} /></div></div></div>;

    const i = d.invoice; const st = STATE_LABEL[i.state]; const cancelled = i.state === 'cancelled';
    const link = `${origin}${d.verify.path}`;
    const copyLink = async () => { try { await navigator.clipboard.writeText(link); toast.success('Đã sao chép liên kết tra cứu'); } catch { toast.info('Liên kết tra cứu', link); } };
    const printNow = () => { window.open(`/accountant/print/invoice/${i.code}`, '_blank'); invoiceApi.logEvent({ ids: [i.id], type: 'print' }).then(load).catch(() => {}); };
    const openDisputes = d.disputes.filter((x) => x.status === 'open');

    return (
        <div className="sf-root">
            <ToastHost />
            <TopBar title="Hóa đơn / Biên lai điện tử" sub={`${i.code} · ${d.student.full_name}`} back={back} />
            <div className="sf-wrap">
                <div className="sf-hero">
                    <div className="sf-av lg" style={{ borderRadius: 16 }}>🧾</div>
                    <div>
                        <h2>{i.code} <Badge kind={st.kind}>{st.label}</Badge> {i.pending > 0 && <Badge kind="warn">Có {fmtMoney(i.pending)} chờ xác nhận</Badge>} {openDisputes.length > 0 && <Badge kind="bad">{openDisputes.length} khiếu nại</Badge>}</h2>
                        <div className="meta"><span>{i.title}</span><span>{TERM_LABEL[i.term] || i.term} · Năm học {d.year_label}</span>{d.period && <span>Đợt thu: <b>{d.period.name}</b></span>}</div>
                        <div className="meta"><span>Học sinh: <Link href={`/accountant/students/${d.student.code}`}><b>{d.student.full_name}</b></Link> ({d.student.code})</span><span>Lớp: <b>{d.class?.name ?? '—'}</b></span>
                            <span>Lập {fmtDate(i.issue_date)} · hạn {fmtDate(i.due_date)}</span></div>
                    </div>
                    <div className="act">
                        {!cancelled && i.balance > 0 && <button className="sf-btn" onClick={() => setDlg('collect')}>💵 Thu tiền</button>}
                        <button className="sf-btn ghost" onClick={printNow}>🖨 In hóa đơn</button>
                        <button className="sf-btn ghost" onClick={() => setDlg('send')}>✉ Gửi phụ huynh</button>
                        {!cancelled && <button className="sf-btn ghost" onClick={() => setDlg('adjust')}>✎ Điều chỉnh</button>}
                        {!cancelled && <button className="sf-btn danger" onClick={() => setDlg('cancel')}>Hủy hóa đơn</button>}
                    </div>
                </div>

                <div className="sf-kpis">
                    {[['Tổng phải thu', fmtMoney(i.total), `Tiền hàng ${fmtMoney(i.subtotal)} · giảm ${fmtMoney(i.discount)}`, '#12327a'],
                        ['Đã thu', fmtMoney(i.paid), `${i.total ? Math.round((i.paid / i.total) * 100) : 0}% giá trị hóa đơn`, '#16a34a'],
                        ['Còn lại', fmtMoney(i.balance), i.state === 'overdue' ? 'Đã quá hạn' : `Hạn ${fmtDate(i.due_date)}`, i.balance ? '#d97706' : '#16a34a'],
                        ['Chờ xác nhận', fmtMoney(i.pending), `${d.payments.filter((p) => p.status === 'pending').length} phiếu`, '#7c3aed']].map(([l, v, s, c]) => (
                        <div key={l} className="sf-kpi" style={{ ['--c' as any]: c }}><span>{l}</span><b>{v}</b><em>{s}</em></div>))}
                </div>

                <div className="iv-layout">
                    <div style={{ display: 'grid', gap: 16 }}>
                        <div className="sf-card"><div className="sf-pane">
                            <h3 style={{ margin: '0 0 10px', color: '#12327a' }}>Chi tiết khoản thu</h3>
                            <div className="sf-tbl-wrap"><table className="sf-tbl" style={{ minWidth: 0 }}>
                                <thead><tr><th>#</th><th>Khoản thu</th><th className="r">SL</th><th className="r">Đơn giá</th><th className="r">Giảm</th><th className="r">Thành tiền</th></tr></thead>
                                <tbody>{i.lines.map((l, n) => <tr key={l.id} style={{ cursor: 'default' }}><td>{n + 1}</td><td>{l.description}</td><td className="r">{l.quantity}</td><td className="r">{fmtMoney(l.unit_price)}</td><td className="r">{fmtMoney(l.discount)}</td><td className="r"><b>{fmtMoney(l.amount)}</b></td></tr>)}</tbody></table></div>
                            <div style={{ maxWidth: 360, marginLeft: 'auto', marginTop: 10 }}>
                                <div className="iv-total"><span>Tổng tiền hàng</span><b>{fmtMoney(i.subtotal)}</b></div>
                                <div className="iv-total"><span>Giảm giá / miễn giảm</span><b>− {fmtMoney(i.discount)}</b></div>
                                <div className="iv-total big"><span>Tổng phải thu</span><span>{fmtMoney(i.total)}</span></div></div>
                            {i.note && <div className="sf-badge warn" style={{ borderRadius: 10, padding: '8px 12px', whiteSpace: 'normal', marginTop: 10 }}>Ghi chú: {i.note}</div>}
                        </div></div>

                        <div className="sf-card"><div className="sf-pane">
                            <h3 style={{ margin: '0 0 10px', color: '#12327a' }}>Biên lai / phiếu thu ({d.payments.length})</h3>
                            {d.payments.length === 0 ? <div className="sf-empty">Chưa có giao dịch thanh toán.</div> : <div className="sf-tbl-wrap"><table className="sf-tbl" style={{ minWidth: 640 }}>
                                <thead><tr><th>Biên lai</th><th>Ngày</th><th>Hình thức</th><th className="r">Số tiền</th><th>Trạng thái</th><th style={{ minWidth: 190 }}>Thao tác</th></tr></thead>
                                <tbody>{d.payments.map((p) => { const b = PAY[p.status] || ['mut', p.status]; return (
                                    <tr key={p.id} style={{ cursor: 'default' }}><td><b>{p.receipt_code}</b>{p.reference && <div style={{ fontSize: 12, color: '#64748b' }}>{p.reference}</div>}</td>
                                        <td>{fmtDateTime(p.paid_at)}</td><td>{METHOD_LABEL[p.method] || p.method}</td><td className="r"><b>{fmtMoney(p.amount)}</b></td>
                                        <td><Badge kind={b[0]}>{b[1]}</Badge>{p.reject_reason && <div style={{ fontSize: 12, color: '#dc2626' }}>{p.reject_reason}</div>}</td>
                                        <td><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                            {p.status === 'pending' && <><button className="sf-btn sm" disabled={busy} onClick={() => confirm(`Xác nhận đã nhận ${fmtMoney(p.amount)}?`) && run(() => actionsApi.confirm(p.id), 'Đã xác nhận phiếu thu')}>✓ Xác nhận</button>
                                                <button className="sf-btn danger sm" onClick={() => setDlg({ reject: p.id })}>Từ chối</button></>}
                                            {p.status === 'confirmed' && <><a className="sf-btn ghost sm" href={`/accountant/print/receipt/${p.id}`} target="_blank" rel="noreferrer">🖨 In biên lai</a>
                                                <button className="sf-btn ghost sm" onClick={() => setDlg({ void: p.id })}>Hủy phiếu</button></>}</div></td></tr>); })}</tbody></table></div>}
                        </div></div>

                        {d.disputes.length > 0 && <div className="sf-card"><div className="sf-pane">
                            <h3 style={{ margin: '0 0 10px', color: '#12327a' }}>Khiếu nại ({d.disputes.length})</h3>
                            {d.disputes.map((x) => <div key={x.id} className="sf-inv"><div className="sf-inv-h" style={{ cursor: 'default' }}>
                                <div className="grow"><div>{x.message}</div><small style={{ color: '#64748b' }}>{fmtDateTime(x.created_at)}</small>{x.reply && <div style={{ color: '#12327a', marginTop: 6 }}>↳ {x.replied_by}: {x.reply}</div>}</div>
                                {x.status === 'open' ? <><Badge kind="warn">Chưa trả lời</Badge><button className="sf-btn sm" onClick={() => setDlg({ reply: x.id })}>Trả lời</button></> : <Badge kind="ok">Đã trả lời</Badge>}</div></div>)}
                        </div></div>}
                    </div>

                    <div className="iv-side">
                        <div className="iv-verify">
                            <b>Tra cứu tính hợp lệ</b>
                            <p style={{ margin: '6px 0 10px', opacity: .85, fontSize: 13 }}>Phụ huynh nhập số hóa đơn và mã xác thực để kiểm tra hóa đơn do nhà trường phát hành.</p>
                            <div>Số hóa đơn: <code>{d.verify.code}</code></div><div style={{ marginTop: 6 }}>Mã xác thực: <code>{d.verify.sig}</code></div>
                            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                                <button className="sf-btn sm" onClick={copyLink}>📋 Sao chép liên kết</button>
                                <a className="sf-btn sm" href={d.verify.path} target="_blank" rel="noreferrer">Mở trang tra cứu ↗</a></div>
                        </div>
                        <div className="sf-card"><div className="sf-pane">
                            <h3 style={{ margin: '0 0 12px', color: '#12327a' }}>Lịch sử hóa đơn</h3>
                            <div className="sf-tl">{d.timeline.map((t, n) => (
                                <div key={n} className="sf-tl-i"><b>{TL_ICON[t.type] || '•'} {t.title}</b>{t.detail && <div style={{ fontSize: 13 }}>{t.detail}</div>}
                                    <div style={{ color: '#64748b', fontSize: 12 }}>{fmtDateTime(t.t)}{t.by ? ` · ${t.by}` : ''}</div></div>))}</div>
                        </div></div>
                        <div className="sf-card"><div className="sf-pane" style={{ display: 'grid', gap: 8 }}>
                            <h3 style={{ margin: 0, color: '#12327a' }}>Liên kết nhanh</h3>
                            <Link className="sf-btn ghost" href={`/accountant/students/${d.student.code}`}>👤 Hồ sơ tài chính học sinh</Link>
                            <Link className="sf-btn ghost" href="/accountant/students/payments">💳 Phiếu thu & xác nhận</Link>
                            <Link className="sf-btn ghost" href="/accountant/students/reminders">🔔 Nhắc nợ hàng loạt</Link>
                        </div></div>
                    </div>
                </div>
            </div>

            {dlg === 'collect' && <CollectDialog invoices={[i]} walletBalance={0} presetInvoiceId={i.id} busy={busy} onClose={() => setDlg(null)} onSubmit={(b) => run(() => actionsApi.collect(d.student.code, b), 'Đã ghi nhận thu tiền')} />}
            {dlg === 'adjust' && <AdjustInvoiceDialog invoice={i} busy={busy} onClose={() => setDlg(null)} onSubmit={(b) => run(() => actionsApi.adjustInvoice(i.id, b), 'Đã điều chỉnh hóa đơn')} />}
            {dlg === 'cancel' && <ReasonDialog title={`Hủy hóa đơn ${i.code}`} confirmLabel="Hủy hóa đơn" danger busy={busy} hint="Chỉ hủy được hóa đơn chưa có phiếu thu nào (đã xác nhận hoặc đang chờ)." onClose={() => setDlg(null)} onSubmit={(r) => run(() => actionsApi.cancelInvoice(i.id, r), 'Đã hủy hóa đơn')} />}
            {dlg === 'send' && <SendDialog d={d} origin={origin} busy={busy} onClose={() => setDlg(null)} onSubmit={(c, n) => run(() => invoiceApi.logEvent({ ids: [i.id], type: 'send', channel: c, note: n }), 'Đã ghi nhận gửi hóa đơn')} />}
            {dlg && typeof dlg === 'object' && 'reply' in dlg && <ReplyDialog busy={busy} context={d.disputes.find((x) => x.id === dlg.reply)?.message} onClose={() => setDlg(null)} onSubmit={(t) => run(() => studentFinanceApi.replyDispute(dlg.reply, t), 'Đã trả lời khiếu nại')} />}
            {dlg && typeof dlg === 'object' && 'reject' in dlg && <ReasonDialog title="Từ chối phiếu thu" confirmLabel="Từ chối" danger busy={busy} onClose={() => setDlg(null)} onSubmit={(r) => run(() => actionsApi.reject(dlg.reject, r), 'Đã từ chối phiếu thu')} />}
            {dlg && typeof dlg === 'object' && 'void' in dlg && <ReasonDialog title="Hủy phiếu thu" confirmLabel="Hủy phiếu" danger busy={busy} hint="Công nợ sẽ tăng lại. Nếu phiếu thu từ ví học sinh, tiền được hoàn vào ví." onClose={() => setDlg(null)} onSubmit={(r) => run(() => actionsApi.void(dlg.void, r), 'Đã hủy phiếu thu')} />}
        </div>
    );
}