'use client';

import { useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Modal } from '@/modules/admin/categories/components/ui';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../cashbook.module.css';
import { cashApi, errorMessage, fieldErrors } from '../cashApi';
import { moneyInput, nowLocalInput, parseMoney, toInput, vnd } from '../format';
import type { Direction, Lookups, StudentLite, Voucher, VoucherInput } from '../types';
import CIcon from './CIcon';
import { AccountSelect } from './Bits';

interface Props { open: boolean; lookups: Lookups; editing: Voucher | null; initialDirection?: Direction; onClose: () => void; onSaved: (v: Voucher) => void }

const DIRS: { v: Direction; l: string; icon: string; cls: string }[] = [
    { v: 'in', l: 'Phiếu thu', icon: 'arrowIn', cls: s.dirIn }, { v: 'out', l: 'Phiếu chi', icon: 'arrowOut', cls: s.dirOut }, { v: 'transfer', l: 'Chuyển quỹ', icon: 'swap', cls: s.dirTr },
];

export default function VoucherForm({ open, lookups, editing, initialDirection = 'in', onClose, onSaved }: Props) {
    const fb = useFeedback();
    const [dir, setDir] = useState<Direction>('in');
    const [acc, setAcc] = useState<number | ''>('');
    const [to, setTo] = useState<number | ''>('');
    const [cat, setCat] = useState<number | ''>('');
    const [amount, setAmount] = useState('');
    const [at, setAt] = useState(nowLocalInput());
    const [who, setWho] = useState('');
    const [desc, setDesc] = useState('');
    const [ref, setRef] = useState('');
    const [stu, setStu] = useState<StudentLite | null>(null);
    const [q, setQ] = useState('');
    const [found, setFound] = useState<StudentLite[]>([]);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const dq = useDebounce(q, 300);

    useEffect(() => {
        if (!open) return;
        setErrors({}); setQ(''); setFound([]);
        if (editing) {
            setDir(editing.direction); setAcc(editing.account_id); setTo(editing.to_account_id ?? ''); setCat(editing.category_id ?? ''); setAmount(moneyInput(String(editing.amount)));
            setAt(toInput(editing.voucher_at)); setWho(editing.counterparty ?? ''); setDesc(editing.description); setRef(editing.reference ?? '');
            setStu(editing.student_id ? { id: editing.student_id, code: editing.student_code ?? '', full_name: editing.student_name ?? '' } : null);
        } else {
            const first = lookups.accounts.find((a) => a.is_active);
            setDir(initialDirection); setAcc(first?.id ?? ''); setTo(''); setCat(''); setAmount(''); setAt(nowLocalInput()); setWho(''); setDesc(''); setRef(''); setStu(null);
        }
    }, [open, editing, initialDirection, lookups.accounts]);

    useEffect(() => {
        if (dq.trim().length < 2) { setFound([]); return; }
        cashApi.students(dq).then(setFound).catch(() => setFound([]));
    }, [dq]);

    const cats = lookups.categories.filter((k) => k.is_active && k.direction === (dir === 'in' ? 'in' : 'out') && k.code !== 'HOC_PHI');
    useEffect(() => { if (cat && !cats.some((k) => k.id === cat)) setCat(''); }, [dir]); // eslint-disable-line react-hooks/exhaustive-deps

    const account = lookups.accounts.find((a) => a.id === acc);
    const amt = parseMoney(amount);
    const short = dir !== 'in' && account && amt > account.balance;

    const submit = async (mode: 'draft' | 'submit' | 'post') => {
        setErrors({});
        const body: VoucherInput = {
            direction: dir, account_id: Number(acc), to_account_id: dir === 'transfer' ? Number(to) || null : null, category_id: dir === 'transfer' ? null : Number(cat) || null,
            amount: amt, voucher_at: at.replace('T', ' ') + ':00', counterparty: who || null, student_id: stu?.id ?? null, description: desc, reference: ref || null, mode,
        };
        setBusy(true);
        try {
            const r = editing ? await cashApi.updateVoucher(editing.id, body) : await cashApi.createVoucher(body);
            fb.success(mode === 'post' ? 'Đã ghi sổ' : mode === 'submit' ? 'Đã gửi duyệt' : 'Đã lưu bản nháp', r.voucher.code);
            r.warnings.forEach((w) => fb.warning('Vượt hạn mức chi', w));
            onSaved(r.voucher);
        } catch (e) {
            setErrors(fieldErrors(e));
            fb.error('Không lưu được phiếu', errorMessage(e));
        } finally { setBusy(false); }
    };

    const err = (k: string) => errors[k] && <small style={{ color: '#dc2626' }}>{errors[k]}</small>;

    return (
        <Modal open={open} title={editing ? `Sửa phiếu ${editing.code}` : 'Lập phiếu mới'} onClose={onClose} wide>
            <div className={s.dirPick}>
                {DIRS.map((d) => (
                    <button key={d.v} type="button" disabled={!!editing} className={`${s.dirBtn} ${dir === d.v ? d.cls : ''}`} onClick={() => setDir(d.v)}><CIcon name={d.icon} size={22} />{d.l}</button>
                ))}
            </div>

            <div className={c.formGrid} style={{ marginTop: 16 }}>
                <div className={c.field}><label>{dir === 'transfer' ? 'Từ quỹ' : dir === 'in' ? 'Vào quỹ' : 'Chi từ quỹ'} <em>*</em></label>
                    <AccountSelect accounts={lookups.accounts} value={acc} onChange={setAcc} />
                    {account && <small className={s.muted}>Số dư hiện tại: <b>{vnd(account.balance)}</b></small>}{err('account_id')}</div>
                {dir === 'transfer' ? (
                    <div className={c.field}><label>Sang quỹ <em>*</em></label><AccountSelect accounts={lookups.accounts} value={to} onChange={setTo} all="— Chọn quỹ nhận —" exclude={Number(acc) || undefined} />{err('to_account_id')}</div>
                ) : (
                    <div className={c.field}><label>Hạng mục {dir === 'in' ? 'thu' : 'chi'} <em>*</em></label>
                        <select value={cat} onChange={(e) => setCat(e.target.value ? Number(e.target.value) : '')}><option value="">— Chọn hạng mục —</option>{cats.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>{err('category_id')}</div>
                )}
                <div className={c.field}><label>Số tiền (₫) <em>*</em></label>
                    <input inputMode="numeric" value={amount} onChange={(e) => setAmount(moneyInput(e.target.value))} placeholder="0" style={{ fontSize: 20, fontWeight: 800 }} />{err('amount')}
                    {short && <small style={{ color: '#dc2626' }}>Vượt số dư quỹ ({vnd(account?.balance)}).</small>}</div>
                <div className={c.field}><label>Ngày giờ chứng từ <em>*</em></label><input type="datetime-local" value={at} max={nowLocalInput()} onChange={(e) => setAt(e.target.value)} />{err('voucher_at')}</div>
                {dir !== 'transfer' && <div className={c.field}><label>{dir === 'in' ? 'Người nộp' : 'Người nhận / đơn vị'}</label><input value={who} onChange={(e) => setWho(e.target.value)} maxLength={150} /></div>}
                <div className={c.field}><label>Số chứng từ gốc</label><input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={80} placeholder="Hóa đơn, ủy nhiệm chi, quyết định…" /></div>
                <div className={`${c.field} ${c.fieldWide}`}><label>Diễn giải <em>*</em></label><textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} />{err('description')}</div>
                {dir !== 'transfer' && (
                    <div className={`${c.field} ${c.fieldWide}`}>
                        <label>Liên kết học sinh (tuỳ chọn)</label>
                        {stu ? (
                            <div className={s.actionRow}><span className={`${s.pill} ${s.pillTr}`}>{stu.full_name} · {stu.code}</span><button type="button" className={c.btnGhost} onClick={() => setStu(null)}>Bỏ liên kết</button></div>
                        ) : (
                            <>
                                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gõ tên hoặc mã học sinh…" />
                                {found.length > 0 && <div className={s.rowList} style={{ border: '1px solid #d3e3ef', borderRadius: 12, marginTop: 6 }}>{found.map((x) => (
                                    <button key={x.id} type="button" className={s.rowItem} onClick={() => { setStu(x); setQ(''); setFound([]); }}><div><b>{x.full_name}</b><small>{x.code}</small></div></button>
                                ))}</div>}
                            </>
                        )}
                    </div>
                )}
            </div>

            <div className={c.dialogActions}>
                <button className={c.btnGhost} onClick={onClose}>Hủy</button>
                <button className={c.btnSoft} disabled={busy} onClick={() => submit('draft')}>Lưu nháp</button>
                <button className={c.btnSoft} disabled={busy} onClick={() => submit('submit')}><CIcon name="stamp" size={16} /> Gửi duyệt</button>
                <button className={c.btnPrimary} disabled={busy || !!short} onClick={() => submit('post')}><CIcon name="check" size={16} /> Ghi sổ ngay</button>
            </div>
        </Modal>
    );
}