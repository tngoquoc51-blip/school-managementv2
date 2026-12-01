'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Chip, ErrorBox, Field, Icon, Modal, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { BANKS, KIND_LABEL, PSTATUS, fmtDT, monthLabel, vnd } from '../format';
import type { StaffDetail, StaffInput } from '../types';

const RANKS = ['Giáo viên THPT hạng III', 'Giáo viên THPT hạng II', 'Giáo viên THPT hạng I', 'Nhân viên hợp đồng'];

export default function StaffDialog({ teacherId, onClose }: { teacherId: number; onClose: () => void }) {
    const pay = usePay(); const toast = useToast(); const st = useAsync<StaffDetail>();
    const [f, setF] = useState<StaffInput | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    useEffect(() => {
        st.run(async () => {
            const d = await payApi.staffOne(teacherId, pay.yearId);
            setF({ rank_code: d.rank_code, step: d.step, coefficient: d.coefficient, seniority_years: d.seniority_years, position_coef: d.position_coef, dependents: d.dependents, employment: d.employment,
                bank_name: d.bank_name ?? '', bank_no: d.bank_no ?? '', active: d.active, note: d.note ?? '', allowances: d.allowances.map((a) => ({ type_id: a.type_id, value: a.value })) });
            return d;
        });
    }, [teacherId]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = st.data; const can = pay.me.can_write;
    const set = <K extends keyof StaffInput>(k: K, v: StaffInput[K]) => setF((p) => (p ? { ...p, [k]: v } : p));
    const num = (v: string) => (v === '' ? 0 : Number(v.replace(',', '.')));
    const toggle = (typeId: number, on: boolean) => setF((p) => (p ? { ...p, allowances: on ? [...p.allowances, { type_id: typeId, value: null }] : p.allowances.filter((a) => a.type_id !== typeId) } : p));
    const setVal = (typeId: number, v: string) => setF((p) => (p ? { ...p, allowances: p.allowances.map((a) => (a.type_id === typeId ? { ...a, value: v === '' ? null : Number(v) } : a)) } : p));
    const save = async () => {
        if (!f) return; setBusy(true); setErr('');
        try { const r = await payApi.saveStaff(teacherId, f); toast('ok', r.message); pay.reloadAll(); onClose(); } catch (e) { setErr(errorMessage(e)); setBusy(false); }
    };
    const types = pay.lk.allowance_types.filter((t) => t.active || f?.allowances.some((a) => a.type_id === t.id));
    return (
        <Modal wide title={d ? d.full_name : 'Hồ sơ lương'} sub={d ? `${d.code} · ${d.subject ?? '—'}${d.homeroom ? ` · GVCN lớp ${d.homeroom}` : ''}` : undefined} onClose={onClose}
               foot={<><button className={s.btn} onClick={onClose}>Đóng</button>{can && <button className={`${s.btn} ${s.primary}`} disabled={busy || !f} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu hồ sơ'}</button>}</>}>
            {st.error ? <ErrorBox message={st.error} /> : !d || !f ? <Skeleton h={360} /> : (
                <div className={s.stack}>
                    {!d.verified && <div className={s.infoLine}><Icon name="alert" size={15} /> Hồ sơ đang là giá trị mặc định. Kế toán hãy đối chiếu với quyết định lương của giáo viên rồi bấm Lưu hồ sơ để đánh dấu đã đối chiếu.</div>}
                    <fieldset disabled={!can} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
                        <div className={s.formGrid}>
                            <Field label="Ngạch / hạng chức danh"><input className={s.input} list="ranks" value={f.rank_code} onChange={(e) => set('rank_code', e.target.value)} /><datalist id="ranks">{RANKS.map((r) => <option key={r} value={r} />)}</datalist></Field>
                            <Field label="Diện nhân sự"><select className={s.input} value={f.employment} onChange={(e) => set('employment', e.target.value)}><option value="official">Viên chức (biên chế)</option><option value="contract">Hợp đồng</option></select></Field>
                            <Field label="Bậc lương"><input className={s.input} inputMode="numeric" value={f.step} onChange={(e) => set('step', Math.round(num(e.target.value)))} /></Field>
                            <Field label="Hệ số lương" hint="Theo bảng lương nhà giáo, VD 2,34 – 4,98"><input className={s.input} inputMode="decimal" value={f.coefficient} onChange={(e) => set('coefficient', num(e.target.value))} /></Field>
                            <Field label="Thâm niên nhà giáo (năm)"><input className={s.input} inputMode="numeric" value={f.seniority_years} onChange={(e) => set('seniority_years', Math.round(num(e.target.value)))} /></Field>
                            <Field label="Hệ số phụ cấp chức vụ" hint="VD: tổ trưởng chuyên môn 0,25"><input className={s.input} inputMode="decimal" value={f.position_coef} onChange={(e) => set('position_coef', num(e.target.value))} /></Field>
                            <Field label="Số người phụ thuộc" hint="Đã đăng ký giảm trừ gia cảnh"><input className={s.input} inputMode="numeric" value={f.dependents} onChange={(e) => set('dependents', Math.round(num(e.target.value)))} /></Field>
                            <Field label="Đang hưởng lương"><select className={s.input} value={f.active ? '1' : '0'} onChange={(e) => set('active', e.target.value === '1')}><option value="1">Có</option><option value="0">Tạm dừng (không tính lương)</option></select></Field>
                            <Field label="Ngân hàng"><input className={s.input} list="banks" value={f.bank_name} onChange={(e) => set('bank_name', e.target.value)} /><datalist id="banks">{BANKS.map((b) => <option key={b} value={b} />)}</datalist></Field>
                            <Field label="Số tài khoản"><input className={s.input} inputMode="numeric" value={f.bank_no} onChange={(e) => set('bank_no', e.target.value.replace(/[^\d ]/g, ''))} maxLength={30} /></Field>
                        </div>
                        <Field label="Ghi chú"><input className={s.input} value={f.note} onChange={(e) => set('note', e.target.value)} maxLength={250} /></Field>
                        <h4 className={s.h4}>Phụ cấp áp dụng riêng</h4>
                        {types.length === 0 ? <p className={s.muted}>Chưa có loại phụ cấp nào. Thêm ở tab Phụ cấp.</p> : types.map((t) => {
                            const a = f.allowances.find((x) => x.type_id === t.id);
                            return (
                                <div key={t.id} className={s.rowLine}>
                                    <label className={s.chk}><input type="checkbox" checked={!!a} onChange={(e) => toggle(t.id, e.target.checked)} /><span><b>{t.name}</b><small className={s.sub}>{KIND_LABEL[t.kind]} · mặc định {t.amount}{t.auto_homeroom ? ' · tự áp dụng cho GVCN' : ''}{t.active ? '' : ' · đang tắt'}</small></span></label>
                                    {a && <input className={s.input} style={{ width: 150 }} inputMode="decimal" placeholder={`Mặc định ${t.amount}`} value={a.value ?? ''} onChange={(e) => setVal(t.id, e.target.value)} aria-label={`Giá trị ${t.name}`} />}
                                </div>
                            );
                        })}
                    </fieldset>
                    {d.teaching && <div className={s.infoLine}>Năm học này dạy {d.teaching.periods} tiết/tuần (định mức {d.teaching.quota}) tại {d.teaching.classes} lớp{d.teaching.diff > 0 ? ` — vượt ${d.teaching.diff} tiết, được tính tiền dạy vượt giờ.` : '.'}</div>}
                    {d.history.length > 0 && (<><h4 className={s.h4}>Lịch sử lương gần đây</h4>
                        <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Tháng</th><th className={s.r}>Tổng thu nhập</th><th className={s.r}>Thực lĩnh</th><th>Trạng thái</th></tr></thead>
                            <tbody>{d.history.map((h) => <tr key={h.slip_id} className={s.click} onClick={() => { onClose(); pay.openSlip(h.slip_id); }}><td>{monthLabel(h.month)}</td><td className={s.r}>{vnd(h.gross)}</td><td className={s.r}><b>{vnd(h.net)}</b></td><td><Chip tone={h.status === 'paid' ? 'ok' : PSTATUS[h.period_status].tone}>{h.status === 'paid' ? 'Đã chi' : PSTATUS[h.period_status].label}</Chip></td></tr>)}</tbody></table></div></>)}
                    {d.updated_at && <small className={s.muted}>Cập nhật lần cuối {fmtDT(d.updated_at)} bởi {d.updated_by}</small>}
                    {err && <div className={s.errLine}>{err}</div>}
                </div>
            )}
        </Modal>
    );
}