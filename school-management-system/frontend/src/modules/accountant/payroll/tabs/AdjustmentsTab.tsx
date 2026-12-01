'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Card, Chip, Empty, ErrorBox, Field, Icon, Modal, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { fmtD, monthLabel, vnd } from '../format';
import type { Adjustments } from '../types';

export default function AdjustmentsTab() {
    const pay = usePay(); const toast = useToast(); const st = useAsync<Adjustments>(); const [add, setAdd] = useState(false);
    const load = () => st.run(() => payApi.adjustments(pay.month));
    useEffect(() => { load(); }, [pay.month, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = st.data;
    const del = async (id: number, name: string) => {
        if (!window.confirm(`Xóa khoản "${name}"?`)) return;
        try { const r = await payApi.delAdjustment(id); toast('ok', r.message); pay.reload(); } catch (e) { toast('err', errorMessage(e)); }
    };
    return (
        <div className={s.stack}>
            {d?.locked && <div className={s.infoLine}><Icon name="lock" size={15} /> Bảng lương tháng {monthLabel(pay.month)} đã được duyệt nên không thể thêm hoặc xóa khoản nào. Hiệu trưởng cần mở lại bảng lương trước.</div>}
            {d && <div className={s.stats3}><div className={s.statPlain}><em>Thưởng và cộng thêm</em><b className={s.pos}>{vnd(d.bonus)}</b></div><div className={s.statPlain}><em>Khấu trừ sau thuế</em><b className={s.neg}>{vnd(d.deduct)}</b></div><div className={s.statPlain}><em>Số khoản</em><b>{d.items.length}</b></div></div>}
            <Card title={`Thưởng, truy lĩnh và khấu trừ tháng ${monthLabel(pay.month)}`} sub="Thưởng/truy lĩnh được cộng vào thu nhập; khấu trừ (tạm ứng, nộp phạt…) trừ vào thực lĩnh sau thuế. Sau khi thay đổi, hãy tính lại bảng lương."
                  right={pay.me.can_write && !d?.locked ? <button className={`${s.btn} ${s.primary}`} onClick={() => setAdd(true)}><Icon name="plus" size={15} /> Thêm khoản</button> : undefined}>
                {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={240} /> : d.items.length === 0 ? <Empty icon="coin" title="Chưa có khoản điều chỉnh nào" hint="Dùng nút Thêm khoản để ghi nhận thưởng thi đua, truy lĩnh hoặc tạm ứng." /> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Giáo viên</th><th>Nội dung</th><th>Loại</th><th className={s.r}>Số tiền</th><th>Người nhập</th><th /></tr></thead>
                        <tbody>{d.items.map((r) => (
                            <tr key={r.id}>
                                <td><b>{r.full_name}</b><small className={s.sub}>{r.code}</small></td><td>{r.name}{r.note && <small className={s.sub}>{r.note}</small>}</td>
                                <td><Chip tone={r.kind === 'bonus' ? 'ok' : 'danger'}>{r.kind === 'bonus' ? (r.taxable ? 'Cộng (chịu thuế)' : 'Cộng (miễn thuế)') : 'Khấu trừ'}</Chip></td>
                                <td className={`${s.r} ${r.kind === 'bonus' ? s.pos : s.neg}`}><b>{r.kind === 'bonus' ? '+' : '−'}{vnd(r.amount)}</b></td><td>{r.created_by}<small className={s.sub}>{fmtD(r.created_at)}</small></td>
                                <td className={s.actions}>{pay.me.can_write && !d.locked && <button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => del(r.id, r.name)}>Xóa</button>}</td>
                            </tr>))}</tbody>
                    </table></div>
                )}
            </Card>
            {add && <AddDialog onClose={() => setAdd(false)} onDone={() => { setAdd(false); pay.reload(); }} />}
        </div>
    );
}

function AddDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
    const pay = usePay(); const toast = useToast();
    const [tid, setTid] = useState(''); const [kind, setKind] = useState('bonus'); const [name, setName] = useState(''); const [amount, setAmount] = useState(''); const [taxable, setTaxable] = useState(true); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => {
        const a = Number(amount.replace(/[^\d]/g, ''));
        if (!tid) { setErr('Hãy chọn giáo viên'); return; } if (name.trim().length < 3) { setErr('Nội dung cần ít nhất 3 ký tự'); return; } if (!a) { setErr('Hãy nhập số tiền'); return; }
        setBusy(true); setErr('');
        try { const r = await payApi.addAdjustment({ month: pay.month, teacher_id: Number(tid), kind, name: name.trim(), amount: a, taxable, note: note.trim() }); toast('ok', r.message); onDone(); } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    return (
        <Modal title="Thêm khoản điều chỉnh" sub={`Áp dụng cho bảng lương tháng ${monthLabel(pay.month)}`} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang lưu…' : 'Lưu khoản'}</button></>}>
            <Field label="Giáo viên"><select className={s.input} value={tid} onChange={(e) => setTid(e.target.value)}><option value="">— Chọn giáo viên —</option>{pay.lk.teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name} ({t.code})</option>)}</select></Field>
            <div className={s.formGrid}>
                <Field label="Loại"><select className={s.input} value={kind} onChange={(e) => setKind(e.target.value)}><option value="bonus">Thưởng / truy lĩnh (cộng)</option><option value="deduct">Khấu trừ (tạm ứng, nộp phạt…)</option></select></Field>
                <Field label="Số tiền (đồng)"><input className={s.input} inputMode="numeric" value={amount ? Number(amount.replace(/[^\d]/g, '')).toLocaleString('vi-VN') : ''} onChange={(e) => setAmount(e.target.value)} /></Field>
            </div>
            <Field label="Nội dung"><input className={s.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="VD: Thưởng giáo viên chủ nhiệm giỏi" /></Field>
            <Field label="Ghi chú"><input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} /></Field>
            {kind === 'bonus' && <label className={s.chk}><input type="checkbox" checked={taxable} onChange={(e) => setTaxable(e.target.checked)} /><span>Khoản này chịu thuế thu nhập cá nhân</span></label>}
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}