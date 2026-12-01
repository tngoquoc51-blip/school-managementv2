'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Card, Chip, Empty, ErrorBox, Field, Icon, Modal, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { KIND_LABEL, vnd } from '../format';
import type { AllowType } from '../types';

export default function AllowancesTab() {
    const pay = usePay(); const toast = useToast(); const st = useAsync<AllowType[]>(); const [edit, setEdit] = useState<AllowType | 'new' | null>(null);
    const load = () => st.run(() => payApi.types());
    useEffect(() => { load(); }, [pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const del = async (t: AllowType) => {
        if (!window.confirm(`Xóa loại phụ cấp "${t.name}"?`)) return;
        try { const r = await payApi.delType(t.id); toast('ok', r.message); pay.reloadAll(); } catch (e) { toast('err', errorMessage(e)); }
    };
    const fmtDefault = (t: AllowType) => (t.kind === 'fixed' ? vnd(t.amount) : t.kind === 'coef' ? `${String(t.amount).replace('.', ',')} × lương cơ sở` : `${t.amount}%`);
    return (
        <div className={s.stack}>
            <div className={s.infoLine}><Icon name="info" size={15} /> Phụ cấp ưu đãi theo nghề, phụ cấp thâm niên và phụ cấp chức vụ tính tự động theo hồ sơ và cấu hình lương (tab Cài đặt). Các loại phụ cấp dưới đây là khoản bổ sung, gán riêng cho từng giáo viên trong Hồ sơ lương.</div>
            <Card title="Loại phụ cấp bổ sung" sub="Tạo loại phụ cấp rồi gán cho giáo viên; giá trị riêng của giáo viên (nếu có) sẽ thay cho giá trị mặc định"
                  right={pay.me.can_write ? <button className={`${s.btn} ${s.primary}`} onClick={() => setEdit('new')}><Icon name="plus" size={15} /> Thêm loại phụ cấp</button> : undefined}>
                {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !st.data ? <Skeleton h={220} /> : st.data.length === 0 ? <Empty icon="gift" title="Chưa có loại phụ cấp" /> : (
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr><th>Mã</th><th>Tên phụ cấp</th><th>Cách tính</th><th className={s.r}>Mặc định</th><th>Thuế</th><th>Áp dụng</th><th>Trạng thái</th><th /></tr></thead>
                        <tbody>{st.data.map((t) => (
                            <tr key={t.id}>
                                <td><b>{t.code}</b></td><td>{t.name}{t.note && <small className={s.sub}>{t.note}</small>}</td><td>{KIND_LABEL[t.kind]}</td><td className={s.r}>{fmtDefault(t)}</td>
                                <td><Chip tone={t.taxable ? 'info' : 'ok'}>{t.taxable ? 'Chịu thuế' : 'Không chịu thuế'}</Chip></td>
                                <td>{t.auto_homeroom ? 'Tự áp dụng cho GVCN' : `${t.used} giáo viên`}</td><td><Chip tone={t.active ? 'ok' : 'mute'}>{t.active ? 'Đang dùng' : 'Đã tắt'}</Chip></td>
                                <td className={s.actions}>{pay.me.can_write && <><button className={s.btnSm} onClick={() => setEdit(t)}>Sửa</button><button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => del(t)}>Xóa</button></>}</td>
                            </tr>))}</tbody>
                    </table></div>
                )}
            </Card>
            {edit && <TypeDialog type={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); pay.reloadAll(); }} />}
        </div>
    );
}

function TypeDialog({ type, onClose, onDone }: { type: AllowType | null; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const [code, setCode] = useState(type?.code ?? ''); const [name, setName] = useState(type?.name ?? ''); const [kind, setKind] = useState<AllowType['kind']>(type?.kind ?? 'fixed');
    const [amount, setAmount] = useState(String(type?.amount ?? 0)); const [taxable, setTaxable] = useState(type?.taxable ?? true); const [auto, setAuto] = useState(type?.auto_homeroom ?? false);
    const [active, setActive] = useState(type?.active ?? true); const [note, setNote] = useState(type?.note ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => {
        if (!code.trim() || !name.trim()) { setErr('Hãy nhập mã và tên phụ cấp'); return; }
        const a = Number(amount.replace(',', '.')); if (Number.isNaN(a) || a < 0) { setErr('Giá trị mặc định không hợp lệ'); return; }
        setBusy(true); setErr('');
        try { const r = await payApi.saveType(type?.id ?? null, { code: code.trim().toUpperCase(), name: name.trim(), kind, amount: a, taxable, auto_homeroom: auto, active, note: note.trim() || null }); toast('ok', r.message); onDone(); } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    return (
        <Modal title={type ? 'Sửa loại phụ cấp' : 'Thêm loại phụ cấp'} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang lưu…' : 'Lưu'}</button></>}>
            <div className={s.formGrid}>
                <Field label="Mã"><input className={s.input} value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, ''))} maxLength={20} /></Field>
                <Field label="Tên phụ cấp"><input className={s.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></Field>
                <Field label="Cách tính"><select className={s.input} value={kind} onChange={(e) => setKind(e.target.value as AllowType['kind'])}>{Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <Field label="Giá trị mặc định" hint={kind === 'fixed' ? 'Số tiền mỗi tháng (đồng)' : kind === 'coef' ? 'Hệ số, VD 0,2' : 'Phần trăm, VD 10'}><input className={s.input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
            </div>
            <Field label="Ghi chú"><input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} /></Field>
            <label className={s.chk}><input type="checkbox" checked={taxable} onChange={(e) => setTaxable(e.target.checked)} /><span>Chịu thuế thu nhập cá nhân</span></label>
            <label className={s.chk}><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /><span>Tự áp dụng cho giáo viên chủ nhiệm (theo danh sách GVCN của năm học)</span></label>
            <label className={s.chk}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /><span>Đang sử dụng</span></label>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}