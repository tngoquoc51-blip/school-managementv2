'use client';

import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/modules/homeroom/awards/components/Overlay';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Avatar, Field } from '@/modules/homeroom/awards/components/ui';
import { cx, useDebounced } from '@/modules/homeroom/awards/utils';
import { errMsg, refundApi } from '../refundService';
import type { FormState, Meta, Refundable, StudentHit } from '../types';
import R from './ricons';
import { vnd } from './shared';

export const emptyForm = (preset?: Partial<FormState>): FormState => ({
    student: null, source: 'invoice', invoice_id: null, reason: 'overpaid', amount: 0, payout_method: 'cash',
    bank_name: '', bank_account_no: '', bank_account_name: '', offset_invoice_id: null, note: '', evidence: '', ...preset,
});

export default function CreateWizard({ meta, initial, onClose, onSaved }: { meta: Meta; initial: FormState | null; onClose: () => void; onSaved: () => void }) {
    const toast = useToast();
    const [f, setF] = useState<FormState>(emptyForm());
    const [step, setStep] = useState(1);
    const [q, setQ] = useState('');
    const dq = useDebounced(q, 300);
    const [hits, setHits] = useState<StudentHit[]>([]);
    const [info, setInfo] = useState<Refundable | null>(null);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!initial) return;
        setF(initial); setQ(''); setHits([]); setInfo(null);
        setStep(initial.id || (initial.student && initial.invoice_id) ? 3 : initial.student ? 2 : 1);
    }, [initial]);

    useEffect(() => {
        if (!initial || dq.trim().length < 2) { setHits([]); return; }
        refundApi.searchStudents(dq.trim()).then(setHits).catch(() => undefined);
    }, [dq, initial]);

    useEffect(() => {
        if (!f.student) { setInfo(null); return; }
        refundApi.refundable(f.student.id).then(setInfo).catch((e) => toast.error('Không tải được công nợ học sinh', errMsg(e)));
    }, [f.student?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const set = (p: Partial<FormState>) => setF((s) => ({ ...s, ...p }));
    const editing = !!f.id;
    const inv = info?.invoices.find((i) => i.id === f.invoice_id) ?? null;
    // khi sửa phiếu: cộng lại phần đã giữ chỗ của chính phiếu này
    const maxAmount = f.source === 'wallet' ? (info?.wallet.available ?? 0) + (editing ? f.amount : 0) : (inv ? inv.excess + (editing ? f.amount : 0) : 0);
    const offsetOptions = useMemo(() => (info?.invoices ?? []).filter((i) => i.outstanding > 0 && i.id !== f.invoice_id), [info, f.invoice_id]);
    const needEvidence = f.amount >= meta.settings.evidence_required_over;

    const pickInvoice = (id: number) => {
        const i = info!.invoices.find((x) => x.id === id)!;
        set({ source: 'invoice', invoice_id: id, amount: i.excess, reason: i.status === 'cancelled' ? 'invoice_cancelled' : 'overpaid', payout_method: f.payout_method === 'wallet' || f.payout_method === 'cash' || f.payout_method === 'bank_transfer' || f.payout_method === 'offset' ? f.payout_method : 'cash' });
        setStep(3);
    };
    const pickWallet = () => { set({ source: 'wallet', invoice_id: null, amount: info!.wallet.available, reason: 'wallet', payout_method: f.payout_method === 'wallet' ? 'cash' : f.payout_method }); setStep(3); };

    const problem = (): string | null => {
        if (f.amount <= 0) return 'Nhập số tiền hoàn lớn hơn 0.';
        if (f.amount > maxAmount) return `Số tiền vượt mức còn hoàn được (${vnd(maxAmount)}).`;
        if (f.amount > meta.settings.max_single_refund) return `Vượt trần một phiếu (${vnd(meta.settings.max_single_refund)}).`;
        if (f.payout_method === 'bank_transfer' && (!f.bank_name.trim() || !f.bank_account_no.trim() || !f.bank_account_name.trim())) return 'Nhập đủ thông tin tài khoản nhận.';
        if (f.payout_method === 'offset' && !f.offset_invoice_id) return 'Chọn hóa đơn nhận khoản bù trừ.';
        if (f.payout_method === 'offset') { const o = offsetOptions.find((x) => x.id === f.offset_invoice_id); if (o && f.amount > o.outstanding) return `Bù trừ tối đa ${vnd(o.outstanding)} cho hóa đơn này.`; }
        if (needEvidence && !f.evidence.trim()) return `Phiếu từ ${vnd(meta.settings.evidence_required_over)} trở lên cần ghi minh chứng.`;
        return null;
    };

    const save = async (submit: boolean) => {
        const p = problem();
        if (p) { toast.warning('Chưa hợp lệ', p); return; }
        setSaving(true);
        const body = {
            source: f.source, invoice_id: f.invoice_id, reason: f.reason, amount: f.amount, payout_method: f.payout_method,
            bank_name: f.bank_name, bank_account_no: f.bank_account_no, bank_account_name: f.bank_account_name,
            offset_invoice_id: f.payout_method === 'offset' ? f.offset_invoice_id : null, note: f.note, evidence: f.evidence,
        };
        try {
            if (editing) { await refundApi.update(f.id!, body); if (submit) await refundApi.submit(f.id!); }
            else await refundApi.create({ ...body, student_id: f.student!.id, submit });
            toast.success(submit ? 'Đã gửi duyệt' : 'Đã lưu nháp', `${f.student?.full_name} · ${vnd(f.amount)}`);
            onSaved();
        } catch (e) { toast.error('Không lưu được phiếu', errMsg(e)); }
        finally { setSaving(false); }
    };

    if (!initial) return null;
    const titles = ['Chọn học sinh', 'Chọn khoản cần hoàn', 'Thông tin hoàn trả', 'Xác nhận'];

    return (
        <Modal open onClose={onClose} width={760} title={editing ? 'Sửa đề nghị hoàn trả' : 'Lập đề nghị hoàn trả'} subtitle={`Bước ${step}/4 · ${titles[step - 1]}`}
               footer={<>
                   {step > 1 && !(editing && step === 3) && <button className="emu-btn" style={{ marginRight: 'auto' }} onClick={() => setStep(step - 1)}><R name="left" size={15} /> Quay lại</button>}
                   <button className="emu-btn" onClick={onClose}>Hủy</button>
                   {step === 3 && <button className="emu-btn primary" onClick={() => { const p = problem(); p ? toast.warning('Chưa hợp lệ', p) : setStep(4); }}>Tiếp tục</button>}
                   {step === 4 && <><button className="emu-btn" disabled={saving} onClick={() => save(false)}><R name="save" size={15} /> Lưu nháp</button><button className="emu-btn primary" disabled={saving} onClick={() => save(true)}><R name="send" size={15} /> Gửi duyệt</button></>}
               </>}>
            <div className="rf-steps">{[1, 2, 3, 4].map((n) => <i key={n} className={cx('rf-step', step >= n && 'on')} />)}</div>

            {step === 1 && (
                <>
                    <div className="emu-search"><R name="search" size={16} /><input className="emu-input" autoFocus placeholder="Gõ mã hoặc tên học sinh (tối thiểu 2 ký tự)…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                    <div className="emu-col" style={{ gap: 8 }}>
                        {hits.map((h) => (
                            <button key={h.id} className="rf-pick" onClick={() => { set({ student: h, invoice_id: null }); setStep(2); }}>
                                <Avatar name={h.full_name} size="sm" /><div style={{ flex: 1 }}><b>{h.full_name}</b><div className="emu-muted" style={{ fontSize: 12 }}>{h.code} · lớp {h.class_name ?? '—'}</div></div><R name="right" size={16} />
                            </button>
                        ))}
                        {dq.trim().length >= 2 && hits.length === 0 && <div className="emu-empty">Không tìm thấy học sinh.</div>}
                    </div>
                </>
            )}

            {step === 2 && f.student && (
                <>
                    <div className="emu-row"><Avatar name={f.student.full_name} size="sm" /><b>{f.student.full_name}</b><span className="emu-muted">{f.student.code}</span><button className="emu-btn ghost sm" style={{ marginLeft: 'auto' }} onClick={() => setStep(1)}>Đổi học sinh</button></div>
                    {!info && <div className="emu-skel" style={{ height: 120 }} />}
                    {info && (
                        <div className="emu-col" style={{ gap: 8 }}>
                            <b style={{ fontSize: 13 }}>Hóa đơn có tiền nộp thừa</b>
                            {info.invoices.filter((i) => i.excess > 0).map((i) => (
                                <button key={i.id} className="rf-pick" onClick={() => pickInvoice(i.id)}>
                                    <div className="emu-kpi-ic" style={{ width: 38, height: 38, borderRadius: 11, background: 'var(--info-soft)', color: 'var(--info)' }}><R name="receipt" size={17} /></div>
                                    <div style={{ flex: 1, minWidth: 0 }}><b>{i.code}</b> {i.status === 'cancelled' && <span className="emu-badge bad">Đã hủy</span>}<div className="emu-muted emu-clip" style={{ fontSize: 12 }}>{i.title} · đã nộp {vnd(i.paid)} / phải nộp {vnd(i.status === 'cancelled' ? 0 : i.total)}</div></div>
                                    <div style={{ textAlign: 'right' }}><div className="emu-muted" style={{ fontSize: 11 }}>Hoàn được</div><b className="rf-money" style={{ color: 'var(--ok)' }}>{vnd(i.excess)}</b></div>
                                </button>
                            ))}
                            {info.invoices.every((i) => i.excess <= 0) && <div className="emu-muted" style={{ fontSize: 13 }}>Không có hóa đơn nào đang nộp thừa.</div>}
                            <b style={{ fontSize: 13, marginTop: 8 }}>Số dư ví học sinh</b>
                            <button className="rf-pick" disabled={info.wallet.available <= 0} onClick={pickWallet}>
                                <div className="emu-kpi-ic" style={{ width: 38, height: 38, borderRadius: 11, background: 'var(--violet-soft)', color: 'var(--violet)' }}><R name="wallet" size={17} /></div>
                                <div style={{ flex: 1 }}><b>Rút số dư ví</b><div className="emu-muted" style={{ fontSize: 12 }}>Số dư {vnd(info.wallet.balance)}{info.wallet.reserved ? ` · đang giữ chỗ ${vnd(info.wallet.reserved)}` : ''}</div></div>
                                <b className="rf-money">{vnd(info.wallet.available)}</b>
                            </button>
                        </div>
                    )}
                </>
            )}

            {step === 3 && (
                <>
                    <div className="emu-card" style={{ padding: 12, background: 'var(--panel-2)' }}>
                        <div className="emu-row"><Avatar name={f.student!.full_name} size="sm" /><b>{f.student!.full_name}</b><span className="emu-muted">{f.student!.code}</span><span className="emu-spacer" />
                            <span className="emu-muted" style={{ fontSize: 12 }}>{f.source === 'wallet' ? 'Nguồn: số dư ví' : `Nguồn: ${inv?.code ?? '…'}`} · tối đa <b className="rf-money">{vnd(maxAmount)}</b></span></div>
                    </div>
                    <div className="emu-grid emu-g2">
                        <Field label="Lý do hoàn trả"><select className="emu-select" value={f.reason} onChange={(e) => set({ reason: e.target.value })}>{Object.entries(meta.reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                        <Field label="Số tiền hoàn (đ)" hint={`Tối đa ${vnd(maxAmount)}`}><input type="number" className="emu-input" min={1} max={maxAmount} value={f.amount || ''} onChange={(e) => set({ amount: Math.max(0, Number(e.target.value)) })} /></Field>
                    </div>
                    <Field label="Hình thức chi">
                        <div className="rf-chip-row">
                            {Object.entries(meta.methods).filter(([k]) => !(f.source === 'wallet' && k === 'wallet')).map(([k, v]) => <button key={k} className={cx('rf-chip', f.payout_method === k && 'on')} onClick={() => set({ payout_method: k })}>{v}</button>)}
                        </div>
                    </Field>
                    {f.payout_method === 'bank_transfer' && (
                        <div className="emu-grid emu-g3">
                            <Field label="Ngân hàng"><input className="emu-input" value={f.bank_name} onChange={(e) => set({ bank_name: e.target.value })} placeholder="Vietcombank" /></Field>
                            <Field label="Số tài khoản"><input className="emu-input" value={f.bank_account_no} onChange={(e) => set({ bank_account_no: e.target.value })} /></Field>
                            <Field label="Chủ tài khoản"><input className="emu-input" value={f.bank_account_name} onChange={(e) => set({ bank_account_name: e.target.value.toUpperCase() })} /></Field>
                        </div>
                    )}
                    {f.payout_method === 'offset' && (
                        <Field label="Bù trừ vào hóa đơn còn nợ" hint={offsetOptions.length ? undefined : 'Học sinh không còn hóa đơn nào đang nợ'}>
                            <select className="emu-select" value={f.offset_invoice_id ?? ''} onChange={(e) => set({ offset_invoice_id: e.target.value ? Number(e.target.value) : null })}>
                                <option value="">— Chọn hóa đơn —</option>{offsetOptions.map((o) => <option key={o.id} value={o.id}>{o.code} · còn nợ {vnd(o.outstanding)}</option>)}
                            </select>
                        </Field>
                    )}
                    <Field label={needEvidence ? 'Minh chứng (bắt buộc)' : 'Minh chứng (không bắt buộc)'} hint="Số biên lai, văn bản xin hoàn, quyết định miễn giảm…"><input className="emu-input" maxLength={500} value={f.evidence} onChange={(e) => set({ evidence: e.target.value })} /></Field>
                    <Field label="Ghi chú"><textarea className="emu-textarea" maxLength={500} value={f.note} onChange={(e) => set({ note: e.target.value })} /></Field>
                </>
            )}

            {step === 4 && (
                <>
                    <div className="emu-card" style={{ padding: 18, textAlign: 'center' }}>
                        <div className="emu-muted">Hoàn trả cho {f.student!.full_name}</div>
                        <div className="rf-money" style={{ fontSize: 32, color: 'var(--brand)', margin: '4px 0' }}>{vnd(f.amount)}</div>
                        <span className="emu-badge brand">{meta.reasons[f.reason]}</span>
                    </div>
                    <dl className="rf-kv">
                        <dt>Nguồn tiền</dt><dd>{f.source === 'wallet' ? 'Số dư ví học sinh' : `Hóa đơn ${inv?.code}`}</dd>
                        <dt>Hình thức chi</dt><dd>{meta.methods[f.payout_method]}</dd>
                        {f.payout_method === 'bank_transfer' && <><dt>Tài khoản nhận</dt><dd>{f.bank_account_name} · {f.bank_account_no} · {f.bank_name}</dd></>}
                        {f.offset_invoice_id && <><dt>Bù trừ vào</dt><dd>{offsetOptions.find((o) => o.id === f.offset_invoice_id)?.code}</dd></>}
                        {f.evidence && <><dt>Minh chứng</dt><dd>{f.evidence}</dd></>}
                    </dl>
                    <div className="rf-alert"><R name="shield" /> {f.amount >= meta.settings.approval_threshold ? 'Phiếu này cần Hiệu trưởng / Phó hiệu trưởng duyệt.' : 'Phiếu sẽ do người có thẩm quyền khác với người lập duyệt.'}</div>
                </>
            )}
        </Modal>
    );
}