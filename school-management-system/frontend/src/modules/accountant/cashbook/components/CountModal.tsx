'use client';

import { useEffect, useMemo, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Modal } from '@/modules/admin/categories/components/ui';
import s from '../cashbook.module.css';
import { cashApi, errorMessage, fieldErrors } from '../cashApi';
import { moneyInput, parseMoney, signed, vnd } from '../format';
import type { Account, Lookups, Shift } from '../types';
import CIcon from './CIcon';
import { AccountSelect } from './Bits';

interface Props { open: boolean; lookups: Lookups; shift?: Shift | null; accountId?: number; onClose: () => void; onDone: () => void }

/** Đếm tiền theo mệnh giá để chốt ca hoặc kiểm kê độc lập. */
export default function CountModal({ open, lookups, shift, accountId, onClose, onDone }: Props) {
    const fb = useFeedback();
    const [acc, setAcc] = useState<number | ''>('');
    const [den, setDen] = useState<Record<number, string>>({});
    const [manual, setManual] = useState('');
    const [note, setNote] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        setDen({}); setManual(''); setNote(''); setErrors({});
        setAcc(shift?.account_id ?? accountId ?? lookups.accounts.find((a) => a.is_active && a.type === 'cash')?.id ?? lookups.accounts.find((a) => a.is_active)?.id ?? '');
    }, [open, shift, accountId, lookups.accounts]);

    const account: Account | undefined = lookups.accounts.find((a) => a.id === acc);
    const isCash = account?.type === 'cash';
    const byDen = useMemo(() => lookups.denominations.reduce((a, d) => a + d * (Number(den[d]) || 0), 0), [den, lookups.denominations]);
    const counted = isCash && Object.values(den).some((v) => Number(v) > 0) ? byDen : parseMoney(manual);
    const system = shift?.live_balance ?? account?.balance ?? 0;
    const diff = counted - system;

    const submit = async () => {
        setErrors({});
        const denoms = isCash ? Object.fromEntries(Object.entries(den).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])) : undefined;
        setBusy(true);
        try {
            if (shift) await cashApi.closeShift(shift.id, { counted_amount: counted, denominations: denoms, note: note || undefined });
            else await cashApi.createCount({ account_id: Number(acc), counted_amount: counted, denominations: denoms, note: note || undefined });
            fb.success(shift ? 'Đã chốt ca' : 'Đã lưu biên bản kiểm kê', diff === 0 ? 'Quỹ khớp sổ.' : `Chênh lệch ${signed(diff)}`);
            onDone();
        } catch (e) { setErrors(fieldErrors(e)); fb.error('Không lưu được', errorMessage(e)); } finally { setBusy(false); }
    };

    return (
        <Modal open={open} title={shift ? `Chốt ca · ${shift.account_name}` : 'Kiểm kê quỹ'} onClose={onClose} wide>
            <div className={c.formGrid}>
                <div className={c.field}><label>Quỹ</label>{shift ? <input value={shift.account_name} readOnly /> : <AccountSelect accounts={lookups.accounts} value={acc} onChange={setAcc} />}</div>
                <div className={c.field}><label>Số dư theo sổ</label><input value={vnd(system)} readOnly style={{ fontWeight: 800 }} /></div>
            </div>
            {isCash ? (
                <>
                    <div className={s.sectionTitle}><CIcon name="calc" size={18} /> Đếm theo mệnh giá</div>
                    <div className={s.denomGrid}>
                        {lookups.denominations.map((d) => (
                            <label key={d} className={s.denom}><b>{d.toLocaleString('vi-VN')}</b>×
                                <input inputMode="numeric" value={den[d] ?? ''} onChange={(e) => setDen((p) => ({ ...p, [d]: e.target.value.replace(/\D/g, '') }))} placeholder="0" />
                                <span>{vnd(d * (Number(den[d]) || 0))}</span></label>
                        ))}
                    </div>
                </>
            ) : null}
            <div className={c.formGrid} style={{ marginTop: 14 }}>
                <div className={c.field}><label>{isCash ? 'Hoặc nhập tổng tiền đếm được' : 'Số dư thực tế (đối chiếu sao kê / ứng dụng)'} (₫)</label>
                    <input inputMode="numeric" value={isCash && byDen > 0 ? moneyInput(String(byDen)) : manual} readOnly={isCash && byDen > 0} onChange={(e) => setManual(moneyInput(e.target.value))} style={{ fontSize: 20, fontWeight: 800 }} />{errors.counted_amount && <small style={{ color: '#dc2626' }}>{errors.counted_amount}</small>}</div>
                <div className={c.field}><label>Chênh lệch so với sổ</label><input readOnly value={signed(diff)} style={{ fontWeight: 800, color: diff === 0 ? '#059669' : '#dc2626' }} /></div>
                <div className={`${c.field} ${c.fieldWide}`}><label>Ghi chú {diff !== 0 && <em>* bắt buộc khi lệch</em>}</label><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />{errors.note && <small style={{ color: '#dc2626' }}>{errors.note}</small>}</div>
            </div>
            <div className={diff === 0 ? s.okBox : s.warnBox} style={{ marginTop: 10 }}><CIcon name={diff === 0 ? 'check' : 'alert'} /> {diff === 0 ? 'Số liệu đếm khớp với sổ quỹ.' : diff < 0 ? `Thiếu ${vnd(-diff)} so với sổ.` : `Thừa ${vnd(diff)} so với sổ.`}</div>
            <div className={c.dialogActions}>
                <button className={c.btnGhost} onClick={onClose}>Hủy</button>
                <button className={c.btnPrimary} disabled={busy || acc === ''} onClick={submit}>{shift ? 'Chốt ca' : 'Lưu kiểm kê'}</button>
            </div>
        </Modal>
    );
}