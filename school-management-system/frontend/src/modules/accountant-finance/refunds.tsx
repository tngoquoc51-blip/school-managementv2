'use client';

import Link from 'next/link';
import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { errMsg, get, send } from './api';
import { fdate, fdt, METHOD_LABEL, num, REFUND_LOG_LABEL, vnd, vndWords } from './format';
import { ReasonModal } from './modals';
import { useSession } from './session';
import { BASE, notifyChanged } from './Shell';
import { useToast } from './Toast';
import type { Refund, RefundCandidate, RefundDetail, RefundVoucher, StudentLite } from './types';
import { Empty, Field, Icon, Modal, MoneyInput, RefundChip, Skeleton, Spinner } from './ui';

function Foot({ onClose, form, busy, label, tone = 'pri', disabled }: { onClose: () => void; form: string; busy: boolean; label: ReactNode; tone?: string; disabled?: boolean }) {
    return (
        <>
            <button type="button" className="fx-btn" onClick={onClose}>Hủy</button>
            <button type="submit" form={form} className={`fx-btn ${tone}`} disabled={busy || disabled}>{busy && <Spinner />} {label}</button>
        </>
    );
}

/* ====================== Tạo yêu cầu hoàn trả ====================== */
export function CreateRefundModal({ student, paymentId, onClose, onDone }: {
    student?: StudentLite | null; paymentId?: number | null; onClose: () => void; onDone: (id: number) => void;
}) {
    const { meta, user } = useSession();
    const toast = useToast();
    const [stu, setStu] = useState<StudentLite | null>(student || null);
    const [q, setQ] = useState('');
    const [found, setFound] = useState<StudentLite[]>([]);
    const [searching, setSearching] = useState(false);
    const [cands, setCands] = useState<RefundCandidate[] | null>(null);
    const [pay, setPay] = useState<RefundCandidate | null>(null);
    const [amount, setAmount] = useState<number | ''>('');
    const [reason, setReason] = useState('overpaid');
    const [reasonNote, setReasonNote] = useState('');
    const [method, setMethod] = useState('cash');
    const [bankName, setBankName] = useState('');
    const [bankAcc, setBankAcc] = useState('');
    const [holder, setHolder] = useState('');
    const [cancelInv, setCancelInv] = useState(false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const seq = useRef(0);

    // tìm học sinh (chờ 300ms)
    useEffect(() => {
        if (stu || q.trim().length < 2) { setFound([]); return; }
        const my = ++seq.current; setSearching(true);
        const t = setTimeout(() => {
            get<StudentLite[]>('/refunds/lookup/students', { q: q.trim() })
                .then((r) => my === seq.current && setFound(r)).catch(() => undefined).finally(() => my === seq.current && setSearching(false));
        }, 300);
        return () => clearTimeout(t);
    }, [q, stu]);

    // nạp các phiếu thu của học sinh
    useEffect(() => {
        if (!stu) { setCands(null); setPay(null); return; }
        setCands(null);
        get<RefundCandidate[]>(`/refunds/lookup/students/${stu.id}/payments`).then((r) => {
            setCands(r);
            const pre = paymentId ? r.find((x) => x.id === paymentId && x.refundable > 0) : null;
            if (pre) pick(pre);
        }).catch((e) => setErr(errMsg(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stu]);

    const pick = (c: RefundCandidate) => { setPay(c); setAmount(c.refundable); setErr(''); };
    const needsApproval = typeof amount === 'number' && amount > meta.refund_self_limit && !['principal', 'vice_principal', 'super_admin', 'admin'].includes(user.role);

    const submit = async (e: FormEvent) => {
        e.preventDefault(); setErr('');
        if (!stu || !pay) return setErr('Chọn học sinh và phiếu thu cần hoàn.');
        if (!amount || amount < 1000) return setErr('Nhập số tiền hoàn (tối thiểu 1.000đ).');
        if (amount > pay.refundable) return setErr(`Số tiền vượt quá số còn hoàn được (${vnd(pay.refundable)}).`);
        if (reason === 'other' && !reasonNote.trim()) return setErr('Vui lòng ghi rõ lý do.');
        if (method === 'bank_transfer' && (!bankName.trim() || !bankAcc.trim() || !holder.trim())) return setErr('Nhập đủ ngân hàng, số tài khoản và chủ tài khoản nhận tiền.');
        setBusy(true);
        try {
            const r = await send<{ id: number; code: string }>('post', '/refunds', {
                student_id: stu.id, payment_id: pay.id, amount, reason, reason_note: reasonNote.trim() || null, method,
                bank_name: bankName.trim() || null, bank_account: bankAcc.trim() || null, account_holder: holder.trim() || null, cancel_invoice: cancelInv,
            });
            toast.success(r.message, `${vnd(amount)} · ${stu.full_name}`); notifyChanged(); onDone(r.data.id);
        } catch (ex) { setErr(errMsg(ex)); toast.error('Không tạo được yêu cầu', errMsg(ex)); } finally { setBusy(false); }
    };

    return (
        <Modal title="Tạo yêu cầu hoàn trả" size="xl" onClose={onClose}
               footer={<Foot onClose={onClose} form="refund-new" busy={busy} disabled={!pay} label={<><Icon name="send" size={16} /> Gửi yêu cầu</>} />}>
            <form id="refund-new" onSubmit={submit} className="fx-col">
                {/* 1. Học sinh */}
                <div className="fx-h2">1. Học sinh</div>
                {stu ? (
                    <div className="fx-item" style={{ alignItems: 'center' }}>
                        <div style={{ flex: 1 }}><b>{stu.full_name}</b><div className="fx-muted fx-small">{stu.code} · Lớp {stu.class_name || '—'}</div></div>
                        {!student && <button type="button" className="fx-btn sm" onClick={() => { setStu(null); setPay(null); setQ(''); }}>Đổi</button>}
                    </div>
                ) : (
                    <div className="fx-col" style={{ gap: 8 }}>
                        <div className="fx-search"><Icon name="search" /><input className="fx-in" autoFocus placeholder="Nhập tên hoặc mã học sinh (tối thiểu 2 ký tự)…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                        {searching && <div className="fx-muted fx-small"><Spinner /> Đang tìm…</div>}
                        {found.map((s) => <button type="button" key={s.id} className="fx-pick" onClick={() => setStu(s)}><div><b>{s.full_name}</b><div className="fx-muted fx-small">{s.code} · Lớp {s.class_name || '—'}</div></div></button>)}
                        {!searching && q.trim().length >= 2 && found.length === 0 && <div className="fx-muted fx-small">Không tìm thấy học sinh phù hợp.</div>}
                    </div>
                )}

                {/* 2. Phiếu thu */}
                {stu && (
                    <>
                        <div className="fx-h2">2. Chọn phiếu thu cần hoàn</div>
                        {!cands ? <Skeleton h={70} /> : cands.length === 0 ? <div className="fx-alert info"><Icon name="alert" /><div className="grow">Học sinh chưa có phiếu thu nào đã xác nhận để hoàn trả.</div></div> : (
                            <div className="fx-col" style={{ gap: 8 }}>
                                {cands.map((c) => (
                                    <button type="button" key={c.id} disabled={c.refundable <= 0} className={`fx-pick ${pay?.id === c.id ? 'on' : ''}`} onClick={() => pick(c)}>
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <b>{c.receipt_code}</b> <span className="fx-muted">· {c.invoice_code} · {c.year_label}</span>
                                            <div className="fx-muted fx-small">{c.invoice_title} · nộp {fdt(c.paid_at)} · {METHOD_LABEL[c.method] || c.method}</div>
                                            {c.invoice_status === 'cancelled' && <span className="fx-tag w">Hóa đơn đã hủy</span>}
                                        </div>
                                        <div className="fx-right"><b className="fx-num">{vnd(c.amount)}</b>
                                            <div className="fx-small" style={{ color: c.refundable > 0 ? 'var(--ok)' : 'var(--muted)' }}>{c.refundable > 0 ? `Còn hoàn được ${vnd(c.refundable)}` : 'Đã hoàn hết'}</div></div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </>
                )}

                {/* 3. Chi tiết hoàn */}
                {pay && (
                    <>
                        <div className="fx-h2">3. Thông tin hoàn trả</div>
                        <div className="fx-grid fx-g2">
                            <Field label="Số tiền hoàn" hint={amount ? vndWords(Number(amount)) : undefined}>
                                <MoneyInput value={amount} onChange={setAmount} />
                                <div className="fx-money-hint">
                                    <button type="button" className="fx-btn sm" onClick={() => setAmount(pay.refundable)}>Hoàn toàn bộ {num(pay.refundable)}</button>
                                    {pay.refundable >= 200000 && <button type="button" className="fx-btn sm" onClick={() => setAmount(Math.round(pay.refundable / 2 / 1000) * 1000)}>50%</button>}
                                </div>
                            </Field>
                            <Field label="Lý do hoàn trả">
                                <select className="fx-sel" value={reason} onChange={(e) => setReason(e.target.value)}>
                                    {Object.entries(meta.refund_reasons).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                                </select>
                            </Field>
                        </div>
                        <Field label={reason === 'other' ? 'Ghi rõ lý do (bắt buộc)' : 'Diễn giải thêm (không bắt buộc)'}><textarea className="fx-ta" value={reasonNote} onChange={(e) => setReasonNote(e.target.value)} maxLength={500} placeholder="Ví dụ: Gia đình chuyển nơi ở, có đơn xin chuyển trường kèm theo…" /></Field>
                        <Field label="Hình thức hoàn tiền">
                            <div className="fx-seg">{Object.entries(meta.refund_methods).map(([k, l]) => <button type="button" key={k} className={`fx-pill ${method === k ? 'on' : ''}`} onClick={() => setMethod(k)}>{l}</button>)}</div>
                        </Field>
                        {method === 'bank_transfer' && (
                            <div className="fx-grid fx-g3">
                                <Field label="Ngân hàng nhận"><input className="fx-in" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Vietcombank" maxLength={120} /></Field>
                                <Field label="Số tài khoản"><input className="fx-in" inputMode="numeric" value={bankAcc} onChange={(e) => setBankAcc(e.target.value.replace(/[^\d]/g, ''))} maxLength={40} /></Field>
                                <Field label="Chủ tài khoản"><input className="fx-in" value={holder} onChange={(e) => setHolder(e.target.value.toUpperCase())} maxLength={80} /></Field>
                            </div>
                        )}
                        {method === 'wallet' && <div className="fx-alert info"><Icon name="wallet" /><div className="grow">Khi chi tiền, số tiền sẽ được cộng ngay vào ví điện tử của học sinh.</div></div>}
                        <label className="fx-row" style={{ gap: 10, cursor: 'pointer' }}>
                            <input type="checkbox" checked={cancelInv} onChange={(e) => setCancelInv(e.target.checked)} />
                            <span>Hủy hóa đơn <b>{pay.invoice_code}</b> sau khi chi tiền <span className="fx-muted fx-small">(dùng khi học sinh chuyển trường / thôi học; chỉ hủy được khi đã hoàn hết số tiền đã thu của hóa đơn)</span></span>
                        </label>
                        <div className={`fx-alert ${needsApproval ? 'warn' : 'info'}`}>
                            <Icon name="shield" />
                            <div className="grow">{needsApproval
                                ? <>Khoản hoàn lớn hơn hạn mức kế toán tự duyệt ({vnd(meta.refund_self_limit)}), cần <b>Ban giám hiệu duyệt</b> trước khi chi.</>
                                : <>Sau khi gửi, yêu cầu ở trạng thái <b>Chờ duyệt</b>. Bạn có quyền duyệt khoản này (hạn mức tự duyệt {vnd(meta.refund_self_limit)}).</>}</div>
                        </div>
                    </>
                )}
                {err && <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div>}
            </form>
        </Modal>
    );
}

/* ====================== Duyệt ====================== */
function ApproveModal({ r, onClose, onSubmit }: { r: Refund; onClose: () => void; onSubmit: (note: string) => Promise<void> }) {
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const go = async (e: FormEvent) => { e.preventDefault(); setBusy(true); try { await onSubmit(note.trim()); } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); } };
    return (
        <Modal title={`Duyệt hoàn trả ${r.code}`} onClose={onClose} footer={<Foot onClose={onClose} form="refund-approve" busy={busy} tone="ok" label={<><Icon name="check" size={16} /> Duyệt hoàn trả</>} />}>
            <form id="refund-approve" onSubmit={go} className="fx-col">
                <div className="fx-item"><div><b>{r.student_name}</b> ({r.student_code})<div>Hoàn <b>{vnd(r.amount)}</b> · {r.reason_label} · {r.method_label}</div></div></div>
                <Field label="Ý kiến duyệt (không bắt buộc)" error={err}><textarea className="fx-ta" autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} /></Field>
            </form>
        </Modal>
    );
}

/* ====================== Chi tiền ====================== */
function PayModal({ r, onClose, onSubmit }: { r: Refund; onClose: () => void; onSubmit: (ref: string) => Promise<void> }) {
    const [ref, setRef] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const go = async (e: FormEvent) => {
        e.preventDefault();
        if (r.method === 'bank_transfer' && !ref.trim()) return setErr('Nhập mã giao dịch chuyển khoản.');
        setBusy(true); try { await onSubmit(ref.trim()); } catch (ex) { setErr(errMsg(ex)); } finally { setBusy(false); }
    };
    return (
        <Modal title={`Chi tiền hoàn trả ${r.code}`} onClose={onClose} footer={<Foot onClose={onClose} form="refund-pay" busy={busy} tone="ok" label={<><Icon name="wallet" size={16} /> Xác nhận đã chi</>} />}>
            <form id="refund-pay" onSubmit={go} className="fx-col">
                <div className="fx-wallet" style={{ padding: 18 }}><div style={{ opacity: .85 }}>Số tiền cần chi · {r.method_label}</div><b className="fx-num" style={{ fontSize: 28 }}>{vnd(r.amount)}</b><div style={{ opacity: .85, fontSize: 13, marginTop: 4 }}>{vndWords(r.amount)}</div></div>
                {r.method === 'bank_transfer' && (
                    <div className="fx-item"><div><div className="fx-muted fx-small">Chuyển tới</div><b>{r.account_holder}</b><div>{r.bank_name} · STK <b className="fx-num">{r.bank_account}</b></div></div></div>
                )}
                {r.method === 'wallet' && <div className="fx-alert info"><Icon name="wallet" /><div className="grow">Hệ thống sẽ cộng {vnd(r.amount)} vào ví của {r.student_name} và ghi giao dịch “Hoàn tiền”.</div></div>}
                {r.method !== 'wallet' && (
                    <Field label={r.method === 'bank_transfer' ? 'Mã giao dịch chuyển khoản (bắt buộc)' : 'Người nhận tiền (ký nhận)'} error={err}>
                        <input className="fx-in" autoFocus value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} placeholder={r.method === 'bank_transfer' ? 'Ví dụ: FT26123456789' : 'Họ tên người nhận'} />
                    </Field>
                )}
                {r.cancel_invoice && <div className="fx-alert warn"><Icon name="alert" /><div className="grow">Sau khi chi, hóa đơn <b>{r.invoice_code}</b> sẽ bị <b>hủy</b>.</div></div>}
                {r.method === 'wallet' && err && <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div>}
                <div className="fx-muted fx-small">Thao tác này ghi nhận tiền đã rời quỹ và cập nhật công nợ ngay, không hoàn tác được.</div>
            </form>
        </Modal>
    );
}

/* ====================== Phiếu chi in ====================== */
export function VoucherModal({ id, onClose }: { id: number; onClose: () => void }) {
    const [v, setV] = useState<RefundVoucher | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { get<RefundVoucher>(`/refunds/${id}/voucher`).then(setV).catch((e) => setErr(errMsg(e))); }, [id]);
    const r = v?.refund;
    return (
        <Modal title="Phiếu chi hoàn trả" size="lg" onClose={onClose}
               footer={<><button className="fx-btn" onClick={onClose}>Đóng</button><button className="fx-btn pri" disabled={!v} onClick={() => window.print()}><Icon name="print" size={16} /> In phiếu chi</button></>}>
            {err && <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div>}
            {!v && !err && <Skeleton h={300} />}
            {v && r && (
                <div className="fx-print-area"><div className="fx-voucher">
                    <div className="c"><b>{v.school.name}</b><br />{v.school.address}{v.school.hotline && ` · ĐT ${v.school.hotline}`}</div>
                    <h2>PHIẾU CHI HOÀN TRẢ</h2>
                    <div className="c">Số: <b>{r.code}</b> · Ngày lập {fdate(r.requested_at)}{r.status !== 'paid' && <b style={{ color: '#b91c1c' }}> · CHƯA CHI TIỀN</b>}</div>
                    <dl>
                        <dt>Học sinh</dt><dd>{r.student_name} ({r.student_code}) · Lớp {r.class_name || '—'}</dd>
                        <dt>Hoàn từ phiếu thu</dt><dd>{r.receipt_code} · Hóa đơn {r.invoice_code}</dd>
                        <dt>Lý do</dt><dd>{r.reason_label}{r.reason_note ? ` - ${r.reason_note}` : ''}</dd>
                        <dt>Số tiền</dt><dd>{vnd(r.amount)}</dd>
                        <dt>Bằng chữ</dt><dd><i>{vndWords(r.amount)}</i></dd>
                        <dt>Hình thức</dt><dd>{r.method_label}{r.method === 'bank_transfer' ? ` - ${r.account_holder}, STK ${r.bank_account}, ${r.bank_name}` : ''}</dd>
                        {r.paid_at && <><dt>Đã chi lúc</dt><dd>{fdt(r.paid_at)}{r.paid_reference ? ` · ${r.paid_reference}` : ''}</dd></>}
                    </dl>
                    <div className="sign">
                        <div><b>Người lập phiếu</b><br /><i>{r.requested_by}</i></div>
                        <div><b>Người duyệt</b><br /><i>{r.decided_by || ''}</i></div>
                        <div><b>{v.school.treasurer}</b><br /><i>{r.paid_by || ''}</i></div>
                        <div><b>Người nhận tiền</b><br /><i>(ký, ghi rõ họ tên)</i></div>
                    </div>
                </div></div>
            )}
        </Modal>
    );
}

/* ====================== Ngăn kéo chi tiết yêu cầu ====================== */
export function RefundDrawer({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
    const toast = useToast();
    const [d, setD] = useState<RefundDetail | null>(null);
    const [err, setErr] = useState('');
    const [mode, setMode] = useState<null | 'approve' | 'reject' | 'pay' | 'cancel' | 'print'>(null);

    const load = useCallback(() => { get<RefundDetail>(`/refunds/${id}`).then(setD).catch((e) => setErr(errMsg(e))); }, [id]);
    useEffect(() => { setD(null); setErr(''); load(); }, [load]);

    const after = (msg: string) => { toast.success(msg); setMode(null); notifyChanged(); onChanged(); load(); };
    const r = d?.refund; const ab = r?.abilities;

    const step = (key: 'create' | 'approve' | 'pay'): string => {
        if (!r) return '';
        const st = r.status;
        if (key === 'create') return 'done';
        if (key === 'approve') return st === 'pending' ? 'now' : st === 'rejected' ? 'bad' : st === 'cancelled' ? '' : 'done';
        return st === 'paid' ? 'done' : st === 'approved' ? 'now' : '';
    };

    return (
        <>
            <Modal drawer title={r ? `Hoàn trả ${r.code}` : 'Hoàn trả'} onClose={onClose}
                   footer={r && ab ? (
                       <>
                           {ab.print && <button className="fx-btn" onClick={() => setMode('print')}><Icon name="print" size={16} /> Phiếu chi</button>}
                           {ab.cancel && <button className="fx-btn bad" onClick={() => setMode('cancel')}>Hủy yêu cầu</button>}
                           {ab.reject && <button className="fx-btn bad" onClick={() => setMode('reject')}>Từ chối</button>}
                           {ab.approve && <button className="fx-btn ok" onClick={() => setMode('approve')}><Icon name="check" size={16} /> Duyệt</button>}
                           {ab.pay && <button className="fx-btn pri" onClick={() => setMode('pay')}><Icon name="wallet" size={16} /> Chi tiền</button>}
                       </>
                   ) : undefined}>
                {err && <div className="fx-alert bad"><Icon name="alert" /><div className="grow">{err}</div></div>}
                {!d && !err && <><Skeleton h={70} /><Skeleton h={160} /><Skeleton h={120} /></>}
                {d && r && (
                    <>
                        <div className="fx-between"><RefundChip s={r.status} /><b className="fx-num" style={{ fontSize: 24 }}>{vnd(r.amount)}</b></div>
                        <div className="fx-steps">
                            <div className={`fx-step ${step('create')}`}>Tạo yêu cầu</div>
                            <div className={`fx-step ${step('approve')}`}>{r.status === 'rejected' ? 'Bị từ chối' : 'Duyệt'}</div>
                            <div className={`fx-step ${step('pay')}`}>Chi tiền</div>
                        </div>
                        {r.status === 'cancelled' && <div className="fx-alert bad"><Icon name="x" /><div className="grow">Đã hủy bởi {r.cancelled_by} · {r.cancel_reason}</div></div>}
                        {r.status === 'rejected' && <div className="fx-alert bad"><Icon name="x" /><div className="grow">{r.decided_by} từ chối: {r.decision_note}</div></div>}
                        {r.status === 'pending' && !ab?.approve && <div className="fx-alert warn"><Icon name="clock" /><div className="grow">Khoản này vượt hạn mức kế toán tự duyệt ({vnd(d.self_approve_limit)}), đang chờ Ban giám hiệu.</div></div>}

                        <div className="fx-card fx-pad"><dl className="fx-dl">
                            <dt>Học sinh</dt><dd><Link href={`${BASE}/${r.student_id}`} style={{ color: 'var(--brand)' }}>{r.student_name}</Link> ({r.student_code}) · Lớp {r.class_name || '—'}</dd>
                            <dt>Lý do</dt><dd>{r.reason_label}{r.reason_note && <div className="fx-muted" style={{ fontWeight: 400 }}>{r.reason_note}</div>}</dd>
                            <dt>Phiếu thu gốc</dt><dd>{r.receipt_code} · {vnd(r.payment_amount)} ({METHOD_LABEL[r.payment_method] || r.payment_method})</dd>
                            <dt>Hóa đơn</dt><dd>{r.invoice_code}<div className="fx-muted" style={{ fontWeight: 400 }}>{r.invoice_title}</div></dd>
                            <dt>Hình thức hoàn</dt><dd>{r.method_label}{r.method === 'bank_transfer' && <div style={{ fontWeight: 400 }}>{r.account_holder} · {r.bank_account} · {r.bank_name}</div>}</dd>
                            <dt>Sau khi chi</dt><dd>{r.cancel_invoice ? <span className="fx-tag w">Hủy hóa đơn</span> : 'Giữ nguyên hóa đơn (công nợ tính lại theo số đã thu)'}</dd>
                            <dt>Đề nghị bởi</dt><dd>{r.requested_by}<div className="fx-muted" style={{ fontWeight: 400 }}>{fdt(r.requested_at)}</div></dd>
                            {r.decided_by && r.status !== 'rejected' && <><dt>Duyệt bởi</dt><dd>{r.decided_by}<div className="fx-muted" style={{ fontWeight: 400 }}>{fdt(r.decided_at)}{r.decision_note ? ` · ${r.decision_note}` : ''}</div></dd></>}
                            {r.paid_at && <><dt>Đã chi</dt><dd>{fdt(r.paid_at)} · {r.paid_by}{r.paid_reference && <div className="fx-muted" style={{ fontWeight: 400 }}>{r.paid_reference}</div>}</dd></>}
                        </dl></div>

                        {d.invoice && (
                            <div className="fx-grid fx-g3" style={{ gap: 10 }}>
                                <div className="fx-item"><div><div className="fx-muted fx-small">Tổng hóa đơn</div><b className="fx-num">{vnd(d.invoice.total)}</b></div></div>
                                <div className="fx-item"><div><div className="fx-muted fx-small">Đã thu (ròng)</div><b className="fx-num" style={{ color: 'var(--ok)' }}>{vnd(d.invoice.paid)}</b></div></div>
                                <div className="fx-item"><div><div className="fx-muted fx-small">Còn nợ</div><b className="fx-num" style={{ color: d.invoice.outstanding ? 'var(--bad)' : 'var(--ok)' }}>{vnd(d.invoice.outstanding)}</b></div></div>
                            </div>
                        )}
                        <div className="fx-h2">Lịch sử xử lý</div>
                        <div className="fx-tl">
                            {d.logs.map((l, i) => (
                                <div key={i} className="fx-ev"><i style={{ ['--c' as string]: l.action === 'reject' || l.action === 'cancel' ? '#e11d48' : l.action === 'pay' ? '#059669' : '#0a7ea4' }}><Icon name="check" size={13} /></i>
                                    <b>{REFUND_LOG_LABEL[l.action] || l.action}</b>{l.detail && <p>{l.detail}</p>}<small>{fdt(l.created_at)} · {l.actor}</small></div>
                            ))}
                        </div>
                    </>
                )}
            </Modal>
            {mode === 'approve' && r && <ApproveModal r={r} onClose={() => setMode(null)} onSubmit={async (note) => { const x = await send('post', `/refunds/${r.id}/approve`, { note: note || null }); after(x.message); }} />}
            {mode === 'reject' && r && <ReasonModal title={`Từ chối hoàn trả ${r.code}`} label="Lý do từ chối" confirm="Từ chối" onClose={() => setMode(null)} onSubmit={async (reason) => { const x = await send('post', `/refunds/${r.id}/reject`, { reason }); after(x.message); }} />}
            {mode === 'cancel' && r && <ReasonModal title={`Hủy yêu cầu ${r.code}`} label="Lý do hủy yêu cầu" confirm="Hủy yêu cầu" onClose={() => setMode(null)} onSubmit={async (reason) => { const x = await send('post', `/refunds/${r.id}/cancel`, { reason }); after(x.message); }} />}
            {mode === 'pay' && r && <PayModal r={r} onClose={() => setMode(null)} onSubmit={async (ref) => { const x = await send('post', `/refunds/${r.id}/pay`, { reference: ref || null }); after(x.message); }} />}
            {mode === 'print' && r && <VoucherModal id={r.id} onClose={() => setMode(null)} />}
        </>
    );
}

/* ====================== Tab "Hoàn trả" trong hồ sơ học sinh ====================== */
export function RefundsTab({ student, ver, onChanged }: { student: StudentLite; ver: number; onChanged: () => void }) {
    const { canWrite } = useSession();
    const [list, setList] = useState<Refund[] | null>(null);
    const [error, setError] = useState('');
    const [open, setOpen] = useState<number | null>(null);
    const [create, setCreate] = useState(false);

    const load = useCallback(() => {
        get<{ items: Refund[] }>('/refunds', { student_id: student.id, per_page: 100 }).then((r) => setList(r.items)).catch((e) => setError(errMsg(e)));
    }, [student.id]);
    useEffect(load, [load, ver]);

    const total = (list || []).filter((r) => r.status === 'paid').reduce((s, r) => s + r.amount, 0);
    return (
        <div className="fx-col fx-pane">
            <div className="fx-between">
                <div className="fx-muted">Các yêu cầu hoàn trả tiền đã nộp của học sinh. Tổng đã hoàn: <b style={{ color: 'var(--text)' }}>{vnd(total)}</b></div>
                {canWrite && <button className="fx-btn pri" onClick={() => setCreate(true)}><Icon name="plus" size={16} /> Tạo yêu cầu hoàn trả</button>}
            </div>
            {error ? <div className="fx-card"><Empty icon="alert" title="Không tải được dữ liệu" text={error} /></div> : !list ? <Skeleton h={120} /> : list.length === 0 ? (
                <div className="fx-card"><Empty icon="refund" title="Chưa có yêu cầu hoàn trả" text="Tạo yêu cầu khi học sinh nộp thừa, nộp trùng, chuyển trường hoặc thôi học." /></div>
            ) : (
                <div className="fx-card" style={{ overflow: 'hidden' }}><div className="fx-tw"><table className="fx-table">
                    <thead><tr><th>Mã</th><th>Phiếu thu gốc</th><th>Lý do</th><th>Hình thức</th><th className="fx-r">Số tiền</th><th>Trạng thái</th></tr></thead>
                    <tbody>{list.map((r) => (
                        <tr key={r.id} className="click" onClick={() => setOpen(r.id)}>
                            <td><b>{r.code}</b><div className="fx-muted fx-small">{fdate(r.requested_at)}</div></td><td>{r.receipt_code}<div className="fx-muted fx-small">{r.invoice_code}</div></td>
                            <td>{r.reason_label}</td><td>{r.method_label}</td><td className="fx-r fx-num fx-strong">{vnd(r.amount)}</td><td><RefundChip s={r.status} /></td>
                        </tr>))}</tbody></table></div></div>
            )}
            {open && <RefundDrawer id={open} onClose={() => setOpen(null)} onChanged={() => { load(); onChanged(); }} />}
            {create && <CreateRefundModal student={student} onClose={() => setCreate(false)} onDone={(id) => { setCreate(false); load(); onChanged(); setOpen(id); }} />}
        </div>
    );
}