'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { ACC_LINKS, actionLabel, fmtDT, fmtDate, fmtMoney, fmtTime } from './constants';
import { CatBadge, EventLine, MarkBadge, SevBadge } from './parts';
import type { Ev, Meta } from './types';
import { Badge, Drawer, Field, Icon, SkelRows, useUI } from './ui';

const METHOD: Record<string, string> = { cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ', ewallet: 'Ví điện tử' };
const KV = ({ rows }: { rows: [string, React.ReactNode][] }) => (
    <dl className="au-kv">{rows.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
);

export default function EventDrawer({ uid, meta, onClose, onChanged, openEvent, goTab }: {
    uid: string; meta: Meta; onClose: () => void; onChanged: () => void; openEvent: (uid: string) => void; goTab: (t: string, f?: Record<string, string>) => void;
}) {
    const { toast } = useUI();
    const [d, setD] = useState<{ event: Ev; detail: any; related: Ev[]; around: Ev[] } | null>(null);
    const [note, setNote] = useState('');
    const [mode, setMode] = useState<null | 'flagged' | 'reviewed'>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => { setD(null); auditService.event(uid).then(setD).catch((e) => { toast('error', 'Không tải được chi tiết', errMsg(e)); onClose(); }); }, [uid]);
    useEffect(() => { load(); setMode(null); setNote(''); }, [load]);

    if (!d) return <Drawer title="Chi tiết hoạt động" onClose={onClose}><SkelRows n={9} /></Drawer>;
    const e = d.event; const x = d.detail;

    const save = async (status: 'flagged' | 'reviewed') => {
        setBusy(true);
        try { const r = await auditService.mark(e.uid, status, note); toast(status === 'flagged' ? 'warn' : 'success', r.message); setMode(null); setNote(''); onChanged(); load(); }
        catch (er) { toast('error', 'Không lưu được', errMsg(er)); } finally { setBusy(false); }
    };
    const clear = async () => { try { await auditService.unmark(e.uid); toast('info', 'Đã bỏ đánh dấu'); onChanged(); load(); } catch (er) { toast('error', 'Thất bại', errMsg(er)); } };

    const link = e.entity_type && e.entity_code ? ACC_LINKS[e.entity_type] : null;

    return (
        <Drawer title={actionLabel(e.action)} onClose={onClose}
                sub={<div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center', flexWrap: 'wrap' }}><SevBadge s={e.severity} /><CatBadge c={e.category} /><MarkBadge s={e.mark_status} /></div>}
                footer={<>
                    {meta.permissions.mark && <>
                        <button className="au-btn ok" onClick={() => { setMode('reviewed'); setNote(e.mark_note ?? ''); }}><Icon n="check" />Đã rà soát</button>
                        <button className="au-btn danger" onClick={() => { setMode('flagged'); setNote(e.mark_note ?? ''); }}><Icon n="flag" />Cần theo dõi</button>
                        {e.mark_status && <button className="au-btn ghost" onClick={clear}>Bỏ đánh dấu</button>}</>}
                    {link && <a className="au-btn" href={link.href(e.entity_code!)}><Icon n="ext" />{link.label}</a>}
                    {e.entity_code && <button className="au-btn ghost" onClick={() => { goTab('events', { entity_code: e.entity_code! }); onClose(); }}>Lịch sử đối tượng</button>}
                </>}>
            <section className="au-card"><div className="au-card-b">
                <p style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.45 }}>{e.summary}</p>
                {e.amount != null && <p className="au-money" style={{ fontSize: 22, marginTop: 8, color: 'var(--brand-d)' }}>{fmtMoney(e.amount)}</p>}
                <dl className="au-kv" style={{ marginTop: 14 }}>
                    <dt>Thời gian</dt><dd className="au-mono">{fmtDT(e.occurred_at)} ({fmtTime(e.occurred_at)})</dd>
                    <dt>Người thực hiện</dt><dd>{e.actor_name} <small style={{ color: 'var(--muted)' }}>({e.actor_role})</small></dd>
                    <dt>Kết quả</dt><dd>{e.status === 'success' ? <Badge tone="ok">Thành công</Badge> : <Badge tone="bad">Thất bại</Badge>}</dd>
                    {e.entity_code && <><dt>Mã đối tượng</dt><dd className="au-mono">{e.entity_code}</dd></>}
                    {e.ip && <><dt>Địa chỉ IP</dt><dd className="au-mono">{e.ip}</dd></>}
                    <dt>Mã sự kiện</dt><dd className="au-mono">{e.uid}</dd>
                </dl>
            </div></section>

            {e.mark_status && <div className={`au-note ${e.mark_status === 'flagged' ? 'bad' : 'info'}`}>
                <b>{e.mark_status === 'flagged' ? 'Cần theo dõi' : 'Đã rà soát'}</b> bởi {e.marked_by} · {fmtDT(e.marked_at)}{e.mark_note ? <><br />{e.mark_note}</> : null}</div>}

            {mode && (
                <section className="au-card" style={{ borderColor: mode === 'flagged' ? 'var(--bad)' : 'var(--ok)' }}>
                    <div className="au-card-h"><h3>{mode === 'flagged' ? 'Đánh dấu cần theo dõi' : 'Đánh dấu đã rà soát'}</h3></div>
                    <div className="au-card-b" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <Field label={mode === 'flagged' ? 'Lý do cần theo dõi *' : 'Ghi chú (không bắt buộc)'}><textarea className="au-textarea" value={note} maxLength={255} onChange={(ev) => setNote(ev.target.value)} autoFocus /></Field>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                            <button className="au-btn" onClick={() => setMode(null)}>Đóng</button>
                            <button className={`au-btn ${mode === 'flagged' ? 'danger' : 'ok'}`} disabled={busy || (mode === 'flagged' && !note.trim())} onClick={() => save(mode)}>Lưu đánh dấu</button>
                        </div>
                    </div>
                </section>)}

            {/* ---------- chi tiết theo loại nguồn ---------- */}
            {x?.type === 'payment' && (() => { const p = x.payment; const pct = p.invoice_total ? Math.min(100, Math.round((x.paid_total / p.invoice_total) * 100)) : 0; return (
                <section className="au-card"><div className="au-card-h"><h3>Phiếu thu {p.receipt_code}</h3></div><div className="au-card-b">
                    <KV rows={[['Học sinh', p.student_name ? `${p.student_name} (${p.student_code})` : null], ['Hóa đơn', p.invoice_code ? `${p.invoice_code} – ${p.invoice_title}` : null],
                        ['Số tiền', fmtMoney(p.amount)], ['Hình thức', METHOD[p.method] ?? p.method], ['Mã tham chiếu', p.reference && <span className="au-mono">{p.reference}</span>], ['Ghi chú', p.payer_note],
                        ['Ngày thanh toán', fmtDT(p.paid_at)], ['Người xác nhận', p.confirmed_by], ['Lý do từ chối', p.reject_reason], ['Đối soát', x.recon ? `${x.recon.reconciled_by} · ${fmtDT(x.recon.reconciled_at)}` : 'Chưa đối soát']]} />
                    {p.invoice_total > 0 && <div style={{ marginTop: 14 }}>
                        <small style={{ color: 'var(--muted)' }}>Đã thu {fmtMoney(x.paid_total)} / hóa đơn {fmtMoney(p.invoice_total)} ({pct}%)</small>
                        <div className="au-risk-bar" style={{ width: '100%', height: 8, marginTop: 6 }}><i style={{ width: `${pct}%`, background: x.paid_total > p.invoice_total ? 'var(--bad)' : 'var(--ok)' }} /></div>
                        {x.paid_total > p.invoice_total && <div className="au-note bad" style={{ marginTop: 10 }}>Tổng đã thu vượt số tiền hóa đơn {fmtMoney(x.paid_total - p.invoice_total)}.</div>}</div>}
                    {x.logs.length > 0 && <ul className="au-timeline" style={{ margin: '14px 0 0' }}>{x.logs.map((l: any) => <li key={l.id}><b>{l.action}</b> – {l.detail}<small>{l.actor} · {fmtDT(l.created_at)}</small></li>)}</ul>}
                </div></section>); })()}

            {x?.type === 'invoice' && x.invoice && <section className="au-card"><div className="au-card-h"><h3>Hóa đơn {x.invoice.code}</h3></div><div className="au-card-b">
                <KV rows={[['Học sinh', x.invoice.student_name], ['Nội dung', x.invoice.title], ['Tổng tiền', fmtMoney(x.invoice.total)], ['Giảm trừ', fmtMoney(x.invoice.discount)], ['Đã thu', fmtMoney(x.paid_total)],
                    ['Ngày lập', fmtDate(x.invoice.issue_date)], ['Hạn nộp', fmtDate(x.invoice.due_date)], ['Trạng thái', x.invoice.status], ['Ghi chú', x.invoice.note]]} /></div></section>}

            {x?.type === 'period' && x.period && <section className="au-card"><div className="au-card-h"><h3>Đợt thu {x.period.code}</h3></div><div className="au-card-b">
                <KV rows={[['Tên', x.period.name], ['Học kỳ', x.period.term], ['Khối', x.period.grade ?? 'Toàn trường'], ['Mở thu', fmtDate(x.period.open_date)], ['Hạn nộp', fmtDate(x.period.due_date)], ['Trạng thái', x.period.status]]} />
                <ul className="au-timeline" style={{ margin: '14px 0 0' }}>{x.logs.map((l: any) => <li key={l.id}><b>{l.action}</b> {l.detail}<small>{l.actor} · {fmtDT(l.created_at)}</small></li>)}</ul></div></section>}

            {x?.type === 'waiver' && x.waiver && <section className="au-card"><div className="au-card-h"><h3>Miễn giảm</h3></div><div className="au-card-b">
                <KV rows={[['Học sinh', x.waiver.student_name], ['Đối tượng', x.waiver.label], ['Mức giảm', x.waiver.percent + '%'], ['Người duyệt', x.waiver.approved_by], ['Ghi chú', x.waiver.note]]} /></div></section>}

            {x?.type === 'dispute' && x.dispute && <section className="au-card"><div className="au-card-h"><h3>Khiếu nại hóa đơn {x.dispute.invoice_code}</h3></div><div className="au-card-b">
                <KV rows={[['Người gửi', x.dispute.student_name], ['Nội dung', x.dispute.message], ['Phản hồi', x.dispute.reply], ['Người phản hồi', x.dispute.replied_by], ['Trạng thái', x.dispute.status]]} /></div></section>}

            {x?.type === 'fee' && x.fee && <section className="au-card"><div className="au-card-b"><KV rows={[['Hành động', x.fee.action], ['Chi tiết', x.fee.detail], ['Khoản thu', '#' + x.fee.fee_item_id]]} /></div></section>}

            {x?.type === 'syslog' && (() => { const l = x.log; const keys = [...new Set([...Object.keys(l.old_values ?? {}), ...Object.keys(l.new_values ?? {})])]; return (
                <>
                    <section className="au-card"><div className="au-card-h"><h3>Thông tin yêu cầu</h3></div><div className="au-card-b">
                        <KV rows={[['Phân hệ', l.module], ['Đối tượng', l.entity_label ?? l.entity_id], ['Phương thức', l.method && <span className="au-mono">{l.method} {l.path}</span>], ['Thời lượng', l.duration_ms != null ? l.duration_ms + ' ms' : null],
                            ['Trình duyệt', l.user_agent], ['Mã yêu cầu', l.request_id && <span className="au-mono">{l.request_id}</span>]]} /></div></section>
                    {keys.length > 0 && <section className="au-card"><div className="au-card-h"><h3>Thay đổi dữ liệu</h3></div><div className="au-card-b" style={{ padding: 0 }}>
                        <table className="au-diff"><thead><tr><th>Trường</th><th>Trước</th><th>Sau</th></tr></thead><tbody>
                        {keys.map((k) => { const a = l.old_values?.[k]; const b = l.new_values?.[k]; const same = JSON.stringify(a) === JSON.stringify(b);
                            return <tr key={k}><td className="au-mono">{k}</td><td className={same ? '' : 'old'}>{a == null ? '—' : String(typeof a === 'object' ? JSON.stringify(a) : a)}</td><td className={same ? '' : 'new'}>{b == null ? '—' : String(typeof b === 'object' ? JSON.stringify(b) : b)}</td></tr>; })}
                        </tbody></table></div></section>}
                    {l.row_hash && <section className="au-card"><div className="au-card-h"><h3><Icon n="hash" className="" /> Dấu vết chống sửa đổi</h3></div><div className="au-card-b">
                        <p className="au-hash"><b>prev_hash</b> {l.prev_hash}</p><p className="au-hash" style={{ marginTop: 6 }}><b>row_hash</b> {l.row_hash}</p></div></section>}
                    {x.same_request.length > 0 && <section className="au-card"><div className="au-card-h"><h3>Cùng yêu cầu</h3></div><div className="au-list">{x.same_request.map((s: any) => <div key={s.id} className="au-item click" onClick={() => openEvent('log:' + s.id)}><div className="grow">{s.summary}<small>{actionLabel(s.action)} · {fmtDT(s.occurred_at)}</small></div></div>)}</div></section>}
                </>); })()}

            {d.related.length > 0 && <section className="au-card"><div className="au-card-h"><h3>Lịch sử của {e.entity_code}</h3></div><div className="au-list">{d.related.map((r) => <EventLine key={r.uid} e={r} onOpen={openEvent} />)}</div></section>}
            {d.around.length > 0 && <section className="au-card"><div className="au-card-h"><h3>Cùng người thực hiện (±30 phút)</h3></div><div className="au-list">{d.around.map((r) => <EventLine key={r.uid} e={r} onOpen={openEvent} />)}</div></section>}
        </Drawer>
    );
}