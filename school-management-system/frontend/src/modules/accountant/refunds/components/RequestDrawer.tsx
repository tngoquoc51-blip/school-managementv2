'use client';

import { useCallback, useEffect, useState } from 'react';
import { Drawer, Modal, useConfirm } from '@/modules/homeroom/awards/components/Overlay';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Avatar, Field, Skel } from '@/modules/homeroom/awards/components/ui';
import { fmtDate, fmtDateTime } from '@/modules/homeroom/awards/utils';
import { errMsg, refundApi } from '../refundService';
import type { Ctx, RefundDetail } from '../types';
import R from './ricons';
import { ACTION_LABEL, StatusBadge, vnd } from './shared';

const EV_ICON: Record<string, { icon: Parameters<typeof R>[0]['name']; color: string }> = {
    create: { icon: 'plus', color: 'var(--brand)' }, submit: { icon: 'send', color: 'var(--info)' }, approve: { icon: 'check', color: 'var(--ok)' },
    reject: { icon: 'x', color: 'var(--danger)' }, pay: { icon: 'banknote', color: 'var(--ok)' }, cancel: { icon: 'trash', color: 'var(--ink-3)' }, edit: { icon: 'edit', color: 'var(--gold)' },
};

export default function RequestDrawer({ ctx, id, onClose }: { ctx: Ctx; id: number | null; onClose: () => void }) {
    const { meta, tick, refresh, editRequest } = ctx;
    const toast = useToast();
    const confirm = useConfirm();
    const [d, setD] = useState<RefundDetail | null>(null);
    const [busy, setBusy] = useState(false);
    const [dlg, setDlg] = useState<null | 'reject' | 'pay' | 'approve' | 'print'>(null);
    const [text, setText] = useState('');

    const load = useCallback(async () => {
        if (!id) { setD(null); return; }
        try { setD(await refundApi.show(id)); } catch (e) { toast.error('Không mở được phiếu', errMsg(e)); onClose(); }
    }, [id, toast, onClose]);
    useEffect(() => { load(); }, [load, tick]);

    const act = async (fn: () => Promise<unknown>, ok: string) => {
        setBusy(true);
        try { await fn(); toast.success(ok); setDlg(null); setText(''); refresh(); await load(); }
        catch (e) { toast.error('Không thực hiện được', errMsg(e)); }
        finally { setBusy(false); }
    };

    const needBgh = d && d.amount >= meta.settings.approval_threshold && !meta.actor.is_approver;
    const own = d && meta.actor.id !== null && d.requested_by_id === meta.actor.id && meta.actor.role !== 'super_admin';

    return (
        <Drawer open={!!id} onClose={onClose} width={620} title={d ? <span>Phiếu {d.code} <span style={{ marginLeft: 8 }}><StatusBadge meta={meta} status={d.status} /></span></span> : 'Phiếu hoàn trả'}
                subtitle={d ? `Lập bởi ${d.requested_by} · ${fmtDateTime(d.created_at)}` : ''}
                footer={d && (
                    <>
                        {d.status === 'paid' && <button className="emu-btn primary" onClick={() => setDlg('print')}><R name="printer" size={15} /> In phiếu chi</button>}
                        {(d.status === 'draft' || d.status === 'rejected') && <>
                            <button className="emu-btn" onClick={() => { editRequest(d); onClose(); }}><R name="edit" size={15} /> Sửa</button>
                            <button className="emu-btn primary" disabled={busy} onClick={() => act(() => refundApi.submit(d.id), 'Đã gửi duyệt')}><R name="send" size={15} /> Gửi duyệt</button>
                        </>}
                        {d.status === 'pending' && <>
                            <button className="emu-btn danger" disabled={busy || !!needBgh} onClick={() => { setText(''); setDlg('reject'); }}>Từ chối</button>
                            <button className="emu-btn gold" disabled={busy || !!needBgh || !!own} onClick={() => { setText(''); setDlg('approve'); }}><R name="shield" size={15} /> Duyệt chi</button>
                        </>}
                        {d.status === 'approved' && <button className="emu-btn primary" disabled={busy} onClick={() => { setText(''); setDlg('pay'); }}><R name="banknote" size={15} /> Chi tiền</button>}
                        {['draft', 'pending', 'approved'].includes(d.status) && <button className="emu-btn danger" disabled={busy} onClick={async () => { if (await confirm({ title: 'Hủy phiếu này?', message: `${d.code} · ${vnd(d.amount)}`, confirmText: 'Hủy phiếu', tone: 'danger' })) act(() => refundApi.cancel(d.id), 'Đã hủy phiếu'); }}>Hủy phiếu</button>}
                    </>
                )}>
            {!d && <><Skel h={100} /><Skel h={160} /><Skel h={140} /></>}
            {d && (
                <>
                    {d.status === 'pending' && needBgh && <div className="rf-alert"><R name="shield" /> Phiếu từ {vnd(meta.settings.approval_threshold)} trở lên cần Hiệu trưởng / Phó hiệu trưởng duyệt.</div>}
                    {d.status === 'pending' && own && <div className="rf-alert"><R name="alert" /> Bạn là người lập phiếu nên không được tự duyệt.</div>}
                    {d.status === 'rejected' && <div className="rf-alert bad"><R name="x" /> Bị từ chối: {d.decision_note}</div>}

                    <div className="emu-card" style={{ padding: 16, display: 'flex', gap: 14, alignItems: 'center' }}>
                        <Avatar name={d.student_name} size="lg" />
                        <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 16 }}>{d.student_name}</b><div className="emu-muted">{d.student_code} · lớp {d.class_name ?? '—'}</div></div>
                        <div style={{ textAlign: 'right' }}><div className="emu-muted" style={{ fontSize: 11.5 }}>Số tiền hoàn</div><div className="rf-money" style={{ fontSize: 22, color: 'var(--brand)' }}>{vnd(d.amount)}</div></div>
                    </div>

                    <dl className="rf-kv">
                        <dt>Lý do</dt><dd>{meta.reasons[d.reason] ?? d.reason}</dd>
                        <dt>Nguồn tiền</dt><dd>{d.source === 'wallet' ? 'Số dư ví học sinh' : `Hóa đơn ${d.invoice_code}`}</dd>
                        {d.invoice_title && <><dt>Nội dung hóa đơn</dt><dd>{d.invoice_title}</dd></>}
                        <dt>Hình thức chi</dt><dd>{meta.methods[d.payout_method] ?? d.payout_method}</dd>
                        {d.payout_method === 'bank_transfer' && <><dt>Tài khoản nhận</dt><dd>{d.bank_account_name} · {d.bank_account_no} · {d.bank_name}</dd></>}
                        {d.offset_invoice && <><dt>Bù trừ vào</dt><dd>{d.offset_invoice.code} (còn nợ {vnd(d.offset_invoice.outstanding)})</dd></>}
                        {d.evidence && <><dt>Minh chứng</dt><dd>{d.evidence}</dd></>}
                        {d.note && <><dt>Ghi chú</dt><dd>{d.note}</dd></>}
                        {d.approved_by && <><dt>Người duyệt</dt><dd>{d.approved_by} · {fmtDateTime(d.approved_at)}</dd></>}
                        {d.status === 'paid' && <><dt>Đã chi</dt><dd>{d.paid_by} · {fmtDateTime(d.paid_at)}</dd><dt>Phiếu chi / mã GD</dt><dd>{d.voucher_no}{d.payout_ref ? ` · ${d.payout_ref}` : ''}</dd></>}
                    </dl>

                    {d.invoice && (
                        <div className="emu-card" style={{ padding: 14 }}>
                            <b style={{ fontSize: 13 }}>Tình trạng hóa đơn {d.invoice.code}</b>
                            <div className="emu-grid emu-g4" style={{ marginTop: 10, gap: 10 }}>
                                {[['Phải nộp', d.invoice.status === 'cancelled' ? 0 : d.invoice.total], ['Đã nộp', d.invoice.paid], ['Đã/đang hoàn', d.invoice.refunded], ['Còn hoàn được', d.invoice.excess]].map(([k, v]) => <div key={String(k)}><div className="emu-muted" style={{ fontSize: 11.5 }}>{k}</div><b className="rf-money">{vnd(Number(v))}</b></div>)}
                            </div>
                            {d.invoice.status === 'cancelled' && <span className="emu-badge bad" style={{ marginTop: 8 }}>Hóa đơn đã hủy</span>}
                        </div>
                    )}
                    {d.wallet && <div className="emu-card" style={{ padding: 14 }}><b style={{ fontSize: 13 }}>Ví học sinh</b><div className="emu-row" style={{ marginTop: 8, gap: 22 }}><span>Số dư <b className="rf-money">{vnd(d.wallet.balance)}</b></span><span>Đang giữ chỗ <b className="rf-money">{vnd(d.wallet.reserved)}</b></span><span>Khả dụng <b className="rf-money">{vnd(d.wallet.available)}</b></span></div></div>}

                    <div><b>Dòng thời gian</b>
                        <div className="emu-tl" style={{ marginTop: 12 }}>
                            {d.events.map((e) => { const s = EV_ICON[e.action] ?? EV_ICON.edit; return (
                                <div key={e.id} className="emu-tl-item"><div className="emu-tl-dot" style={{ color: s.color, borderColor: s.color }}><R name={s.icon} size={11} /></div>
                                    <div><b>{ACTION_LABEL[e.action] ?? e.action}</b> · {e.actor}</div>{e.detail && <div style={{ fontSize: 13 }}>{e.detail}</div>}<div className="emu-muted" style={{ fontSize: 12 }}>{fmtDateTime(e.created_at)}</div></div>
                            ); })}
                        </div>
                    </div>
                </>
            )}

            <Modal open={dlg === 'approve'} onClose={() => setDlg(null)} width={460} title="Duyệt chi" subtitle={d ? `${d.code} · ${vnd(d.amount)}` : ''}
                   footer={<><button className="emu-btn" onClick={() => setDlg(null)}>Đóng</button><button className="emu-btn gold" disabled={busy} onClick={() => d && act(() => refundApi.approve(d.id, text), 'Đã duyệt chi')}>Xác nhận duyệt</button></>}>
                <Field label="Ghi chú duyệt (không bắt buộc)"><textarea className="emu-textarea" maxLength={255} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            </Modal>
            <Modal open={dlg === 'reject'} onClose={() => setDlg(null)} width={460} title="Từ chối phiếu" subtitle={d?.code}
                   footer={<><button className="emu-btn" onClick={() => setDlg(null)}>Đóng</button><button className="emu-btn danger solid" disabled={busy || !text.trim()} onClick={() => d && act(() => refundApi.reject(d.id, text.trim()), 'Đã từ chối phiếu')}>Xác nhận từ chối</button></>}>
                <Field label="Lý do từ chối (bắt buộc)"><textarea className="emu-textarea" maxLength={255} value={text} onChange={(e) => setText(e.target.value)} autoFocus /></Field>
            </Modal>
            <Modal open={dlg === 'pay'} onClose={() => setDlg(null)} width={480} title="Chi tiền & ghi sổ" subtitle={d ? `${d.code} · ${vnd(d.amount)} · ${meta.methods[d.payout_method]}` : ''}
                   footer={<><button className="emu-btn" onClick={() => setDlg(null)}>Đóng</button><button className="emu-btn primary" disabled={busy || (d?.payout_method === 'bank_transfer' && !text.trim())} onClick={() => d && act(() => refundApi.pay(d.id, text.trim()), 'Đã chi tiền và ghi sổ')}>Xác nhận đã chi</button></>}>
                <p className="emu-muted" style={{ margin: 0 }}>
                    {d?.payout_method === 'wallet' && 'Số tiền sẽ được cộng vào ví học sinh và ghi giao dịch.'}
                    {d?.payout_method === 'offset' && 'Hệ thống sẽ tạo một phiếu thu bù trừ vào hóa đơn đã chọn.'}
                    {d?.payout_method === 'cash' && 'Xác nhận đã trả tiền mặt cho phụ huynh / học sinh.'}
                    {d?.payout_method === 'bank_transfer' && 'Chuyển khoản trước, sau đó nhập mã giao dịch ngân hàng để đối soát.'}
                    {d?.source === 'wallet' && ' Số dư ví sẽ bị trừ tương ứng.'}
                </p>
                {d?.payout_method === 'bank_transfer' && <Field label="Mã giao dịch ngân hàng (bắt buộc)"><input className="emu-input" maxLength={80} value={text} onChange={(e) => setText(e.target.value)} placeholder="VD: FT26324123456" autoFocus /></Field>}
            </Modal>
            <Modal open={dlg === 'print'} onClose={() => setDlg(null)} width={720} title="Phiếu chi" subtitle="Xem trước bản in"
                   footer={<><button className="emu-btn" onClick={() => setDlg(null)}>Đóng</button><button className="emu-btn primary" onClick={() => window.print()}><R name="printer" size={15} /> In phiếu</button></>}>
                {d && (
                    <div className="rf-voucher-print"><div className="rf-voucher">
                        <h2>Phiếu chi hoàn trả</h2><div className="c">Số: {d.voucher_no} — Ngày {fmtDate(d.paid_at)}</div>
                        <div className="row"><b>Họ tên học sinh:</b><span>{d.student_name} ({d.student_code}) — lớp {d.class_name ?? '—'}</span></div>
                        <div className="row"><b>Số tiền:</b><span><b style={{ minWidth: 0 }}>{vnd(d.amount)}</b></span></div>
                        <div className="row"><b>Lý do:</b><span>{meta.reasons[d.reason]} {d.invoice_code ? `(hóa đơn ${d.invoice_code})` : '(số dư ví)'}</span></div>
                        <div className="row"><b>Hình thức:</b><span>{meta.methods[d.payout_method]}{d.payout_ref ? ` — mã ${d.payout_ref}` : ''}</span></div>
                        <div className="row"><b>Phiếu đề nghị:</b><span>{d.code} — duyệt bởi {d.approved_by}</span></div>
                        <div className="sign"><div><b>Người lập phiếu</b><br /><i>(ký, họ tên)</i><br /><br />{d.requested_by}</div><div><b>Kế toán chi</b><br /><i>(ký, họ tên)</i><br /><br />{d.paid_by}</div><div><b>Người duyệt</b><br /><i>(ký, họ tên)</i><br /><br />{d.approved_by}</div><div><b>Người nhận tiền</b><br /><i>(ký, họ tên)</i></div></div>
                    </div></div>
                )}
            </Modal>
        </Drawer>
    );
}