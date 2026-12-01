'use client';
// Đặt tại: frontend/src/app/accountant/students/[id]/page.tsx   (nhận id số hoặc mã HS...)
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import '@/modules/accountant/studentFinance/studentFinance.css';
import { ToastHost, toast } from '@/modules/accountant/studentFinance/Toast';
import { Avatar, Badge, Field, INVOICE_STATE, Modal, Progress, TopBar } from '@/modules/accountant/studentFinance/ui';
import { errMsg, studentFinanceApi as api } from '@/modules/accountant/studentFinance/service';
import { actionsApi } from '@/modules/accountant/studentFinance/actions.service';
import { AdjustInvoiceDialog, CollectDialog, ReasonDialog } from '@/modules/accountant/studentFinance/ActionDialogs';
import {
    CHANNEL_LABEL, fmtDate, fmtDateTime, fmtMoney, Invoice, Meta, METHOD_LABEL, Payment, StudentDetail, TERM_LABEL,
} from '@/modules/accountant/studentFinance/types';

type Tab = 'overview' | 'invoices' | 'payments' | 'wallet' | 'waivers' | 'debt' | 'reminders' | 'disputes';
type Dlg = null | 'note' | 'promise' | 'waiver' | 'reminder' | { dispute: number }
    | { collect: number | null } | { adjust: Invoice } | { cancelInvoice: Invoice } | { reject: Payment } | { void: Payment };

const PAY_BADGE: Record<string, ['ok' | 'warn' | 'bad' | 'mut', string]> = {
    confirmed: ['ok', 'Đã xác nhận'], pending: ['warn', 'Chờ xác nhận'], rejected: ['bad', 'Từ chối'], cancelled: ['mut', 'Đã hủy'],
};

export default function StudentFinanceDetailPage() {
    const { id: code } = useParams<{ id: string }>();
    const sp = useSearchParams();
    const year = Number(sp.get('year') || sp.get('year_id')) || undefined;
    const [d, setD] = useState<StudentDetail | null>(null);
    const [meta, setMeta] = useState<Meta | null>(null);
    const TABS_OK = ['overview', 'invoices', 'payments', 'wallet', 'waivers', 'debt', 'reminders', 'disputes'];
    const [tab, setTab] = useState<Tab>((TABS_OK.includes(sp.get('tab') || '') ? sp.get('tab') : 'overview') as Tab);
    const [open, setOpen] = useState<Record<number, boolean>>({});
    const [dlg, setDlg] = useState<Dlg>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    const load = useCallback(async () => {
        try { setD((await api.detail(code, year)).data); setErr(''); }
        catch (e) { setErr(errMsg(e)); toast.error('Không tải được hồ sơ', errMsg(e)); }
    }, [code, year]);
    useEffect(() => { load(); api.meta(year).then((r) => setMeta(r.data)).catch(() => {}); }, [load, year]);
    // ?action=collect từ trang danh sách -> mở sẵn hộp thoại thu tiền
    const [auto, setAuto] = useState(false);
    useEffect(() => { if (d && !auto && sp.get('action') === 'collect' && d.summary.debt > 0) { setDlg({ collect: null }); setAuto(true); } }, [d]); // eslint-disable-line

    /** Chạy một thao tác ghi: khóa nút, báo toast, tải lại dữ liệu. */
    const run = async (fn: () => Promise<{ message?: string }>, okTitle: string) => {
        setBusy(true);
        try { const r = await fn(); toast.success(okTitle, r.message); setDlg(null); await load(); }
        catch (e) { toast.error('Thao tác thất bại', errMsg(e)); }
        finally { setBusy(false); }
    };

    if (err && !d) return <div className="sf-root"><ToastHost /><TopBar title="Hồ sơ tài chính" back={{ href: '/accountant/students', label: 'Danh sách' }} /><div className="sf-empty">{err}</div></div>;
    if (!d) return (
        <div className="sf-root"><ToastHost /><TopBar title="Hồ sơ tài chính" back={{ href: '/accountant/students', label: 'Danh sách' }} />
            <div className="sf-wrap"><div className="sf-card" style={{ padding: 24 }}><div className="sf-skel" style={{ height: 70 }} /></div></div></div>
    );

    const { student: s, summary: sm } = d;
    const openDisputes = d.disputes.filter((x) => x.status === 'open').length;
    const openPromises = d.notes.filter((n) => n.kind === 'promise' && n.status === 'open').length;
    const tabs: [Tab, string, number?][] = [
        ['overview', 'Tổng quan'], ['invoices', `Hóa đơn (${d.invoices.length})`], ['payments', `Thanh toán (${d.payments.length})`],
        ['wallet', 'Ví học sinh'], ['waivers', `Miễn giảm (${d.waivers.length})`], ['debt', 'Công nợ & liên hệ', openPromises],
        ['reminders', `Nhắc nợ (${d.reminders.length})`], ['disputes', 'Khiếu nại', openDisputes],
    ];
    const stat = sm.overdue > 0 ? <Badge kind="bad">Quá hạn {fmtMoney(sm.overdue)}</Badge> : sm.debt > 0 ? <Badge kind="warn">Còn nợ</Badge> : sm.billed > 0 ? <Badge kind="ok">Đã hoàn thành</Badge> : <Badge kind="mut">Chưa có hóa đơn</Badge>;

    return (
        <div className="sf-root">
            <ToastHost />
            <TopBar title="Hồ sơ tài chính học sinh" sub={`${s.full_name} · ${s.code}`} back={{ href: '/accountant/students', label: 'Danh sách' }} />
            <div className="sf-wrap">
                <div className="sf-hero">
                    <Avatar name={s.full_name} lg />
                    <div>
                        <h2>{s.full_name} {stat}</h2>
                        <div className="meta">
                            <span>Mã: <b>{s.code}</b></span><span>Lớp: <b>{d.class?.name ?? '—'}</b></span>
                            <span>{s.gender} · sinh {fmtDate(s.birth_date)}</span><span>Nhập học {s.admission_year}</span>
                            {d.profile?.father_name && <span>Cha: {d.profile.father_name}</span>}
                            {d.profile?.mother_name && <span>Mẹ: {d.profile.mother_name}</span>}
                        </div>
                    </div>
                    <div className="act">
                        <button className="sf-btn ghost" onClick={() => setDlg('note')}>📝 Ghi chú / liên hệ</button>
                        <button className="sf-btn ghost" onClick={() => setDlg('promise')}>🤝 Hẹn trả</button>
                        <button className="sf-btn" disabled={sm.debt <= 0} onClick={() => setDlg({ collect: null })}>💵 Thu tiền</button>
                        <button className="sf-btn ghost" disabled={sm.debt <= 0} onClick={() => setDlg('reminder')}>🔔 Gửi nhắc nợ</button>
                        <a className="sf-btn ghost" href={`/accountant/print/statement/${s.code}?year=${d.year_id}`} target="_blank" rel="noreferrer">🖨 In bảng kê</a>
                    </div>
                </div>

                <div className="sf-kpis">
                    {[['Tổng phải thu', fmtMoney(sm.billed), `${sm.invoice_count} hóa đơn · giảm ${fmtMoney(sm.discount)}`, '#12327a'],
                        ['Đã thanh toán', fmtMoney(sm.paid), `${sm.billed ? Math.round((sm.paid / sm.billed) * 100) : 0}% tổng phải thu`, '#16a34a'],
                        ['Còn nợ', fmtMoney(sm.debt), sm.oldest_due ? `Hạn cũ nhất ${fmtDate(sm.oldest_due)}` : 'Không có nợ quá hạn', sm.debt ? '#d97706' : '#16a34a'],
                        ['Số dư ví', fmtMoney(d.wallet.balance), 'Có thể dùng để đóng phí', '#2563eb']].map(([l, v, sub, c]) => (
                        <div key={l} className="sf-kpi" style={{ ['--c' as any]: c }}><span>{l}</span><b>{v}</b><em>{sub}</em></div>
                    ))}
                </div>

                <div className="sf-card">
                    <div className="sf-tabs">
                        {tabs.map(([k, l, n]) => <button key={k} className={`sf-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}{n ? <sup>{n}</sup> : null}</button>)}
                    </div>
                    <div className="sf-pane">

                        {tab === 'overview' && (
                            <div className="sf-grid2">
                                <div className="sf-sec"><h3>Lịch sử công nợ theo năm học</h3>
                                    {d.history.length === 0 && <div className="sf-empty">Chưa có dữ liệu.</div>}
                                    {d.history.map((h) => (
                                        <div key={h.id} style={{ marginBottom: 12 }}>
                                            <div className="sf-row"><b>{h.label}</b><span>{fmtMoney(h.paid)} / {fmtMoney(h.billed)}</span></div>
                                            <Progress paid={h.paid} billed={h.billed} />
                                            {h.debt > 0 && <small style={{ color: '#d97706' }}>Còn nợ {fmtMoney(h.debt)}</small>}
                                        </div>
                                    ))}
                                </div>
                                <div className="sf-sec"><h3>Cần chú ý</h3>
                                    {sm.overdue > 0 && <div className="sf-row"><span>Nợ quá hạn</span><b style={{ color: '#dc2626' }}>{fmtMoney(sm.overdue)}</b></div>}
                                    <div className="sf-row"><span>Lời hẹn trả đang mở</span><b>{openPromises}</b></div>
                                    <div className="sf-row"><span>Khiếu nại chưa trả lời</span><b>{openDisputes}</b></div>
                                    <div className="sf-row"><span>Phiếu thu chờ xác nhận</span><b>{d.payments.filter((p) => p.status === 'pending').length}</b></div>
                                    <div className="sf-row"><span>Diện miễn giảm</span><b>{d.waivers.length ? d.waivers.map((w) => `${w.percent}%`).join(', ') : 'Không'}</b></div>
                                    <div className="sf-row"><span>Liên hệ gần nhất</span><b>{fmtDate(d.notes.find((n) => n.kind !== 'note')?.created_at)}</b></div>
                                </div>
                                <div className="sf-sec" style={{ gridColumn: '1/-1' }}><h3>Hoạt động gần đây</h3>
                                    <div className="sf-tl">
                                        {[...d.payments.slice(0, 4).map((p) => ({ t: p.paid_at, x: `Thu ${fmtMoney(p.amount)} – ${p.invoice_code} (${METHOD_LABEL[p.method] || p.method})`, k: '' })),
                                            ...d.notes.slice(0, 4).map((n) => ({ t: n.created_at, x: `${n.kind === 'promise' ? 'Hẹn trả' : n.kind === 'contact' ? 'Liên hệ' : 'Ghi chú'}: ${n.note}`, k: n.kind })),
                                        ].sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 6).map((e, i) => (
                                            <div key={i} className={`sf-tl-i ${e.k}`}><b>{e.x}</b><div style={{ color: '#64748b', fontSize: 12 }}>{fmtDateTime(e.t)}</div></div>
                                        ))}
                                        {d.payments.length + d.notes.length === 0 && <div className="sf-empty">Chưa có hoạt động.</div>}
                                    </div>
                                </div>
                            </div>
                        )}

                        {tab === 'invoices' && (d.invoices.length === 0 ? <div className="sf-empty">Chưa có hóa đơn trong năm học này.</div> : d.invoices.map((i) => {
                            const st = INVOICE_STATE[i.state];
                            return (
                                <div key={i.id} className="sf-inv">
                                    <div className="sf-inv-h" onClick={() => setOpen((o) => ({ ...o, [i.id]: !o[i.id] }))}>
                                        <div className="grow"><b>{i.code}</b> · {TERM_LABEL[i.term] || i.term}<div style={{ color: '#64748b' }}>{i.title}</div></div>
                                        <div>Hạn: {fmtDate(i.due_date)}</div>
                                        <div style={{ textAlign: 'right' }}><b>{fmtMoney(i.total)}</b><div style={{ color: '#64748b', fontSize: 12 }}>Đã thu {fmtMoney(i.paid)}</div></div>
                                        <Badge kind={st.kind}>{st.label}</Badge><span>{open[i.id] ? '▲' : '▼'}</span>
                                    </div>
                                    {open[i.id] && (
                                        <div className="sf-inv-b">
                                            <table className="sf-tbl" style={{ minWidth: 0 }}><thead><tr><th>Khoản thu</th><th className="r">SL</th><th className="r">Đơn giá</th><th className="r">Giảm</th><th className="r">Thành tiền</th></tr></thead>
                                                <tbody>{i.lines.map((l) => <tr key={l.id} style={{ cursor: 'default' }}><td>{l.description}</td><td className="r">{l.quantity}</td><td className="r">{fmtMoney(l.unit_price)}</td><td className="r">{fmtMoney(l.discount)}</td><td className="r"><b>{fmtMoney(l.amount)}</b></td></tr>)}</tbody>
                                            </table>
                                            <div className="sf-row"><span>Còn phải thu</span><b style={{ color: i.balance ? '#d97706' : '#16a34a' }}>{fmtMoney(i.balance)}</b></div>
                                            {i.note && <small>Ghi chú: {i.note}</small>}
                                            <div style={{ marginTop: 6 }}><Link href={`/accountant/invoices/${i.code}`}>Mở hóa đơn điện tử ↗</Link></div>
                                            {i.status === 'issued' && (
                                                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                                                    {i.balance > 0 && <button className="sf-btn sm" onClick={() => setDlg({ collect: i.id })}>💵 Thu tiền hóa đơn này</button>}
                                                    <button className="sf-btn ghost sm" onClick={() => setDlg({ adjust: i })}>✎ Điều chỉnh</button>
                                                    <button className="sf-btn danger sm" onClick={() => setDlg({ cancelInvoice: i })}>Hủy hóa đơn</button>
                                                </div>)}
                                        </div>
                                    )}
                                </div>
                            );
                        }))}

                        {tab === 'payments' && (
                            <div className="sf-tbl-wrap"><div style={{ marginBottom: 12 }}><button className="sf-btn" disabled={sm.debt <= 0} onClick={() => setDlg({ collect: null })}>＋ Thu tiền</button>{' '}
                                <Link className="sf-btn ghost" href="/accountant/students/payments">Tất cả phiếu thu →</Link></div>
                                <table className="sf-tbl"><thead><tr><th>Số phiếu</th><th>Hóa đơn</th><th>Ngày thu</th><th>Hình thức</th><th>Mã tham chiếu</th><th className="r">Số tiền</th><th>Trạng thái</th><th>Người xác nhận</th><th style={{ minWidth: 210 }}>Thao tác</th></tr></thead>
                                    <tbody>{d.payments.map((p) => { const b = PAY_BADGE[p.status] || ['mut', p.status]; return (
                                        <tr key={p.id} style={{ cursor: 'default' }}><td><b>{p.receipt_code}</b></td><td>{p.invoice_code}</td><td>{fmtDateTime(p.paid_at)}</td><td>{METHOD_LABEL[p.method] || p.method}</td>
                                            <td>{p.reference || '—'}</td><td className="r"><b>{fmtMoney(p.amount)}</b></td><td><Badge kind={b[0]}>{b[1]}</Badge>{p.reject_reason && <div style={{ fontSize: 12, color: '#dc2626' }}>{p.reject_reason}</div>}</td><td>{p.confirmed_by || '—'}</td>
                                            <td><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                                                {p.status === 'pending' && <><button className="sf-btn sm" disabled={busy} onClick={() => confirm(`Xác nhận đã nhận ${fmtMoney(p.amount)}?`) && run(() => actionsApi.confirm(p.id), 'Đã xác nhận phiếu thu')}>✓ Xác nhận</button>
                                                    <button className="sf-btn danger sm" onClick={() => setDlg({ reject: p })}>Từ chối</button></>}
                                                {p.status === 'confirmed' && <><a className="sf-btn ghost sm" href={`/accountant/print/receipt/${p.id}`} target="_blank" rel="noreferrer">🖨 In phiếu</a>
                                                    <button className="sf-btn ghost sm" onClick={() => setDlg({ void: p })}>Hủy phiếu</button></>}
                                            </div></td></tr>); })}</tbody></table>
                                {d.payments.length === 0 && <div className="sf-empty">Chưa có giao dịch thanh toán.</div>}
                            </div>
                        )}

                        {tab === 'wallet' && (
                            <div>
                                <div className="sf-sec" style={{ marginBottom: 14 }}><h3>Số dư ví</h3><b style={{ fontSize: 28, color: '#2563eb' }}>{fmtMoney(d.wallet.balance)}</b></div>
                                <div className="sf-tbl-wrap"><table className="sf-tbl"><thead><tr><th>Thời gian</th><th>Loại</th><th>Nội dung</th><th>Cổng</th><th>Trạng thái</th><th className="r">Số tiền</th></tr></thead>
                                    <tbody>{d.wallet.transactions.map((t) => (
                                        <tr key={t.id} style={{ cursor: 'default' }}><td>{fmtDateTime(t.created_at)}</td><td>{{ topup: 'Nạp tiền', pay_fee: 'Đóng học phí', refund: 'Hoàn tiền' }[t.type] || t.type}</td>
                                            <td>{t.title || '—'}</td><td>{METHOD_LABEL[t.method || ''] || t.method || '—'}</td><td><Badge kind={t.status === 'success' || t.status === 'confirmed' ? 'ok' : 'mut'}>{t.status}</Badge></td>
                                            <td className="r"><b style={{ color: t.type === 'pay_fee' ? '#dc2626' : '#16a34a' }}>{t.type === 'pay_fee' ? '−' : '+'}{fmtMoney(Math.abs(t.amount))}</b></td></tr>))}</tbody></table>
                                    {d.wallet.transactions.length === 0 && <div className="sf-empty">Ví chưa có giao dịch.</div>}</div>
                            </div>
                        )}

                        {tab === 'waivers' && (
                            <div>
                                <div style={{ marginBottom: 12 }}><button className="sf-btn" onClick={() => setDlg('waiver')}>＋ Thêm diện miễn giảm</button></div>
                                {d.waivers.length === 0 && <div className="sf-empty">Học sinh chưa thuộc diện miễn giảm nào trong năm học này.</div>}
                                {d.waivers.map((w) => (
                                    <div key={w.id} className="sf-inv"><div className="sf-inv-h" style={{ cursor: 'default' }}>
                                        <div className="grow"><b>{w.label}</b><div style={{ color: '#64748b' }}>{w.note || '—'} · duyệt bởi {w.approved_by || '—'} · {fmtDate(w.created_at)}</div></div>
                                        <Badge kind="info">Giảm {w.percent}%</Badge>
                                        <button className="sf-btn danger sm" disabled={busy} onClick={() => confirm(`Gỡ diện "${w.label}"?`) && run(() => api.deleteWaiver(w.id), 'Đã gỡ miễn giảm')}>Gỡ</button>
                                    </div></div>
                                ))}
                                <small style={{ color: '#64748b' }}>Miễn giảm mới áp dụng cho các hóa đơn phát hành sau; hóa đơn đã phát hành giữ nguyên.</small>
                            </div>
                        )}

                        {tab === 'debt' && (
                            <div className="sf-tl">
                                {d.notes.length === 0 && <div className="sf-empty">Chưa có ghi chú hay lịch sử liên hệ.</div>}
                                {d.notes.map((n) => (
                                    <div key={n.id} className={`sf-tl-i ${n.kind}`}>
                                        <b>{n.kind === 'promise' ? '🤝 Hẹn trả' : n.kind === 'contact' ? `📞 Liên hệ (${CHANNEL_LABEL[n.channel || ''] || 'khác'})` : '📝 Ghi chú'}</b>{' '}
                                        {n.kind === 'promise' && <Badge kind={n.status === 'kept' ? 'ok' : n.status === 'broken' ? 'bad' : n.status === 'open' ? 'warn' : 'mut'}>{{ open: 'Đang chờ', kept: 'Đã giữ lời', broken: 'Thất hứa', cancelled: 'Đã hủy' }[n.status]}</Badge>}
                                        <div>{n.note}</div>
                                        {n.kind === 'promise' && <div style={{ color: '#64748b' }}>Hẹn {fmtMoney(n.promise_amount)} vào {fmtDate(n.promise_date)}</div>}
                                        <div style={{ color: '#64748b', fontSize: 12 }}>{n.created_by} · {fmtDateTime(n.created_at)}</div>
                                        {n.kind === 'promise' && n.status === 'open' && (
                                            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                                                <button className="sf-btn sm" disabled={busy} onClick={() => run(() => api.resolveNote(n.id, 'kept'), 'Đã ghi nhận giữ lời hẹn')}>Đã trả đúng hẹn</button>
                                                <button className="sf-btn danger sm" disabled={busy} onClick={() => run(() => api.resolveNote(n.id, 'broken'), 'Đã ghi nhận thất hứa')}>Thất hứa</button>
                                                <button className="sf-btn ghost sm" disabled={busy} onClick={() => run(() => api.resolveNote(n.id, 'cancelled'), 'Đã hủy lời hẹn')}>Hủy</button>
                                            </div>)}
                                    </div>
                                ))}
                            </div>
                        )}

                        {tab === 'reminders' && (
                            <div className="sf-tbl-wrap"><table className="sf-tbl"><thead><tr><th>Thời gian</th><th>Mức</th><th>Kênh</th><th>Tiêu đề</th><th className="r">Số nợ</th><th>Trạng thái</th><th>Người tạo</th></tr></thead>
                                <tbody>{d.reminders.map((r) => (
                                    <tr key={r.id} style={{ cursor: 'default' }}><td>{fmtDateTime(r.created_at)}</td><td>Mức {r.level}</td><td>{CHANNEL_LABEL[r.channel] || r.channel}</td><td>{r.subject}</td>
                                        <td className="r">{fmtMoney(r.debt_amount)}</td><td><Badge kind={r.status === 'read' ? 'ok' : r.status === 'sent' ? 'info' : r.status === 'queued' ? 'warn' : 'mut'}>{{ queued: 'Chờ gửi', sent: 'Đã gửi', read: 'Đã đọc', cancelled: 'Đã hủy' }[r.status] || r.status}</Badge></td><td>{r.created_by}</td></tr>))}</tbody></table>
                                {d.reminders.length === 0 && <div className="sf-empty">Chưa gửi nhắc nợ nào.</div>}</div>
                        )}

                        {tab === 'disputes' && (
                            <div>{d.disputes.length === 0 && <div className="sf-empty">Không có khiếu nại hóa đơn.</div>}
                                {d.disputes.map((x) => (
                                    <div key={x.id} className="sf-inv"><div className="sf-inv-h" style={{ cursor: 'default' }}>
                                        <div className="grow"><b>{x.invoice_code}</b> · {fmtDateTime(x.created_at)}<div>{x.message}</div>
                                            {x.reply && <div style={{ color: '#12327a', marginTop: 6 }}>↳ {x.replied_by}: {x.reply}</div>}</div>
                                        {x.status === 'open' ? <><Badge kind="warn">Chưa trả lời</Badge><button className="sf-btn sm" onClick={() => setDlg({ dispute: x.id })}>Trả lời</button></> : <Badge kind="ok">Đã trả lời</Badge>}
                                    </div></div>))}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {(dlg === 'note' || dlg === 'promise') && <NoteDialog promise={dlg === 'promise'} busy={busy} onClose={() => setDlg(null)}
                                                                  onSubmit={(b) => run(() => api.addNote(code, b), dlg === 'promise' ? 'Đã ghi nhận lời hẹn trả' : 'Đã lưu ghi chú')} />}
            {dlg === 'waiver' && <WaiverDialog meta={meta} busy={busy} onClose={() => setDlg(null)} onSubmit={(b) => run(() => api.addWaiver(code, { ...b, school_year_id: d.year_id }), 'Đã thêm miễn giảm')} />}
            {dlg === 'reminder' && <ReminderDialog meta={meta} d={d} busy={busy} onClose={() => setDlg(null)} onSubmit={(b) => run(() => api.addReminder(code, b), 'Đã tạo nhắc nợ')} />}
            {dlg && typeof dlg === 'object' && 'dispute' in dlg && <ReplyDialog busy={busy} onClose={() => setDlg(null)} onSubmit={(t) => run(() => api.replyDispute(dlg.dispute, t), 'Đã trả lời khiếu nại')} />}
            {dlg && typeof dlg === 'object' && 'collect' in dlg && <CollectDialog invoices={d.invoices} walletBalance={d.wallet.balance} presetInvoiceId={dlg.collect ?? undefined} busy={busy}
                                                                                  onClose={() => setDlg(null)} onSubmit={(b) => run(() => actionsApi.collect(code, b), 'Đã ghi nhận thu tiền')} />}
            {dlg && typeof dlg === 'object' && 'adjust' in dlg && <AdjustInvoiceDialog invoice={dlg.adjust} busy={busy} onClose={() => setDlg(null)}
                                                                                       onSubmit={(b) => run(() => actionsApi.adjustInvoice(dlg.adjust.id, b), 'Đã điều chỉnh hóa đơn')} />}
            {dlg && typeof dlg === 'object' && 'cancelInvoice' in dlg && <ReasonDialog title={`Hủy hóa đơn ${dlg.cancelInvoice.code}`} confirmLabel="Hủy hóa đơn" danger busy={busy}
                                                                                       hint="Chỉ hủy được hóa đơn chưa có phiếu thu nào (đã xác nhận hoặc đang chờ). Hóa đơn bị hủy sẽ không còn tính vào công nợ." onClose={() => setDlg(null)}
                                                                                       onSubmit={(r) => run(() => actionsApi.cancelInvoice(dlg.cancelInvoice.id, r), 'Đã hủy hóa đơn')} />}
            {dlg && typeof dlg === 'object' && 'reject' in dlg && <ReasonDialog title={`Từ chối phiếu ${dlg.reject.receipt_code}`} confirmLabel="Từ chối phiếu" danger busy={busy}
                                                                                onClose={() => setDlg(null)} onSubmit={(r) => run(() => actionsApi.reject(dlg.reject.id, r), 'Đã từ chối phiếu thu')} />}
            {dlg && typeof dlg === 'object' && 'void' in dlg && <ReasonDialog title={`Hủy phiếu ${dlg.void.receipt_code}`} confirmLabel="Hủy phiếu" danger busy={busy}
                                                                              hint="Công nợ sẽ tăng lại. Nếu phiếu thu từ ví học sinh, tiền được hoàn vào ví." onClose={() => setDlg(null)}
                                                                              onSubmit={(r) => run(() => actionsApi.void(dlg.void.id, r), 'Đã hủy phiếu thu')} />}
        </div>
    );
}

/* ----------------------------- Các hộp thoại ----------------------------- */
type DProps<T = Record<string, any>> = { busy: boolean; onClose: () => void; onSubmit: (b: T) => void };

function NoteDialog({ promise, busy, onClose, onSubmit }: DProps & { promise: boolean }) {
    const [kind, setKind] = useState(promise ? 'promise' : 'contact');
    const [channel, setChannel] = useState('phone');
    const [note, setNote] = useState('');
    const [date, setDate] = useState('');
    const [amount, setAmount] = useState('');
    const bad = !note.trim() || (kind === 'promise' && (!date || Number(amount) < 1000));
    return (
        <Modal title={promise ? 'Ghi nhận lời hẹn trả' : 'Ghi chú / liên hệ phụ huynh'} onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Hủy</button>
                   <button className="sf-btn" disabled={busy || bad} onClick={() => onSubmit({ kind, note, channel: kind === 'note' ? null : channel, promise_date: date || null, promise_amount: amount ? Number(amount) : null })}>Lưu</button></>}>
            {!promise && <Field label="Loại"><select className="sf-sel" value={kind} onChange={(e) => setKind(e.target.value)}><option value="contact">Đã liên hệ phụ huynh</option><option value="note">Ghi chú nội bộ</option></select></Field>}
            {kind !== 'note' && <Field label="Kênh liên hệ"><select className="sf-sel" value={channel} onChange={(e) => setChannel(e.target.value)}>{['phone', 'zalo', 'sms', 'direct', 'email', 'other'].map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}</select></Field>}
            {kind === 'promise' && <div className="sf-2c"><Field label="Ngày hẹn trả"><input type="date" className="sf-in" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} /></Field>
                <Field label="Số tiền hẹn trả (đ)"><input type="number" className="sf-in" value={amount} min={1000} step={1000} onChange={(e) => setAmount(e.target.value)} /></Field></div>}
            <Field label="Nội dung"><textarea className="sf-ta" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Nhập nội dung trao đổi..." /></Field>
        </Modal>
    );
}

function WaiverDialog({ meta, busy, onClose, onSubmit }: DProps & { meta: Meta | null }) {
    const [kind, setKind] = useState('');
    const [label, setLabel] = useState('');
    const [percent, setPercent] = useState('');
    const [note, setNote] = useState('');
    const pick = (k: string) => { setKind(k); const m = meta?.waiver_kinds.find((x) => x.kind === k); if (m) { setLabel(m.label); setPercent(String(m.percent)); } };
    const bad = !kind || !label.trim() || !(Number(percent) >= 1 && Number(percent) <= 100);
    return (
        <Modal title="Thêm diện miễn giảm" onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Hủy</button><button className="sf-btn" disabled={busy || bad} onClick={() => onSubmit({ kind, label, percent: Number(percent), note: note || null })}>Thêm</button></>}>
            <Field label="Diện chính sách"><select className="sf-sel" value={kind} onChange={(e) => pick(e.target.value)}>
                <option value="">— Chọn diện có sẵn —</option>
                {Array.from(new Map((meta?.waiver_kinds || []).map((w) => [w.kind, w])).values()).map((w) => <option key={w.kind} value={w.kind}>{w.label} ({w.percent}%)</option>)}
                <option value="other">Khác (tự nhập)</option></select></Field>
            <Field label="Tên diện miễn giảm"><input className="sf-in" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} /></Field>
            <Field label="Tỷ lệ giảm (%)"><input type="number" className="sf-in" min={1} max={100} value={percent} onChange={(e) => setPercent(e.target.value)} /></Field>
            <Field label="Ghi chú / căn cứ hồ sơ"><input className="sf-in" value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} /></Field>
        </Modal>
    );
}

function ReminderDialog({ meta, d, busy, onClose, onSubmit }: DProps & { meta: Meta | null; d: StudentDetail }) {
    const [level, setLevel] = useState(d.summary.overdue > 0 ? 2 : 1);
    const [channel, setChannel] = useState('inapp');
    const [subject, setSubject] = useState(`Nhắc nộp các khoản thu của học sinh ${d.student.full_name}`);
    const [body, setBody] = useState(`Kính gửi phụ huynh em ${d.student.full_name} (${d.student.code}), hiện còn ${fmtMoney(d.summary.debt)} chưa nộp. Kính mong quý phụ huynh sớm hoàn thành. Xin cảm ơn.`);
    const tpls = (meta?.reminder_templates || []).filter((t) => t.level === level);
    return (
        <Modal title={`Gửi nhắc nợ – còn ${fmtMoney(d.summary.debt)}`} onClose={onClose}
               footer={<><button className="sf-btn ghost" onClick={onClose}>Hủy</button><button className="sf-btn" disabled={busy || !subject.trim() || !body.trim()} onClick={() => onSubmit({ level, channel, subject, body })}>Tạo nhắc nợ</button></>}>
            <div className="sf-2c">
                <Field label="Mức nhắc"><select className="sf-sel" value={level} onChange={(e) => setLevel(Number(e.target.value))}><option value={1}>1 – Nhắc nhẹ</option><option value={2}>2 – Quá hạn</option><option value={3}>3 – Lần cuối</option></select></Field>
                <Field label="Kênh gửi"><select className="sf-sel" value={channel} onChange={(e) => setChannel(e.target.value)}>{['inapp', 'sms', 'zalo', 'print'].map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}</select></Field>
            </div>
            {tpls.length > 0 && <Field label="Dùng mẫu có sẵn"><select className="sf-sel" defaultValue="" onChange={(e) => { const t = tpls.find((x) => x.id === Number(e.target.value)); if (t) { setSubject(t.subject); setBody(t.body); } }}>
                <option value="">— Chọn mẫu —</option>{tpls.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
            <Field label="Tiêu đề"><input className="sf-in" maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
            <Field label="Nội dung"><textarea className="sf-ta" maxLength={1500} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        </Modal>
    );
}

function ReplyDialog({ busy, onClose, onSubmit }: Omit<DProps<string>, 'onSubmit'> & { onSubmit: (t: string) => void }) {
    const [t, setT] = useState('');
    return (
        <Modal title="Trả lời khiếu nại" onClose={onClose} footer={<><button className="sf-btn ghost" onClick={onClose}>Hủy</button><button className="sf-btn" disabled={busy || !t.trim()} onClick={() => onSubmit(t)}>Gửi trả lời</button></>}>
            <Field label="Nội dung trả lời"><textarea className="sf-ta" maxLength={1000} value={t} onChange={(e) => setT(e.target.value)} /></Field>
        </Modal>
    );
}