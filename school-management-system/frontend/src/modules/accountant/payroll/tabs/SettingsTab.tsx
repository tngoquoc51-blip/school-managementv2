'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Card, Chip, ErrorBox, Field, Icon, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { ROLE_LABEL, fmtDT, num } from '../format';
import type { LogRow, Settings } from '../types';

const GROUPS: { title: string; sub: string; fields: { k: string; label: string; hint?: string }[] }[] = [
    { title: 'Lương và giờ dạy', sub: 'Căn cứ tính lương theo hệ số và tiền dạy vượt giờ', fields: [
            { k: 'base_salary', label: 'Mức lương cơ sở (đồng)', hint: 'Theo quy định hiện hành của Chính phủ' }, { k: 'std_days', label: 'Ngày công chuẩn / tháng' },
            { k: 'quota_week', label: 'Định mức tiết dạy / tuần' }, { k: 'homeroom_reduce', label: 'Giảm tiết cho giáo viên chủ nhiệm' },
            { k: 'weeks_per_month', label: 'Số tuần dạy / tháng', hint: 'Dùng đổi tiết vượt tuần sang tháng' }, { k: 'ot_factor', label: 'Hệ số tiền dạy vượt giờ', hint: '1 = đơn giá chuẩn' }] },
    { title: 'Phụ cấp tự động', sub: 'Phụ cấp ưu đãi theo nghề và phụ cấp thâm niên nhà giáo', fields: [
            { k: 'preferential_pct', label: 'Phụ cấp ưu đãi theo nghề (%)', hint: 'Tính trên lương + chức vụ + thâm niên' }, { k: 'seniority_start', label: 'Thâm niên bắt đầu hưởng (năm)' },
            { k: 'seniority_pct', label: 'Mức thâm niên ban đầu (%)' }, { k: 'seniority_step', label: 'Tăng thêm mỗi năm (%)' }] },
    { title: 'Bảo hiểm', sub: 'Tỷ lệ phần người lao động đóng và phần đơn vị đóng', fields: [
            { k: 'bhxh', label: 'BHXH người lao động (%)' }, { k: 'bhyt', label: 'BHYT người lao động (%)' }, { k: 'bhtn', label: 'BHTN người lao động (%)' }, { k: 'ins_cap_coef', label: 'Trần đóng bảo hiểm (× lương cơ sở)' },
            { k: 'emp_bhxh', label: 'BHXH đơn vị đóng (%)' }, { k: 'emp_bhyt', label: 'BHYT đơn vị đóng (%)' }, { k: 'emp_bhtn', label: 'BHTN đơn vị đóng (%)' }, { k: 'emp_union', label: 'Kinh phí công đoàn đơn vị (%)' }] },
    { title: 'Thuế thu nhập cá nhân', sub: 'Mức giảm trừ gia cảnh theo tháng', fields: [{ k: 'personal_deduction', label: 'Giảm trừ bản thân (đồng)' }, { k: 'dependent_deduction', label: 'Giảm trừ mỗi người phụ thuộc (đồng)' }] },
];

type Bracket = { cap: string; rate: string };
const parseBrackets = (v: string): Bracket[] => { try { return (JSON.parse(v) as [number | null, number][]).map((b) => ({ cap: b[0] === null ? '' : String(b[0]), rate: String(b[1]) })); } catch { return [{ cap: '', rate: '5' }]; } };

export default function SettingsTab() {
    const pay = usePay(); const toast = useToast(); const st = useAsync<Settings>(); const lg = useAsync<LogRow[]>();
    const [v, setV] = useState<Settings>({}); const [br, setBr] = useState<Bracket[]>([]); const [busy, setBusy] = useState(false);
    const load = () => { st.run(async () => { const r = await payApi.settings(); setV(r); setBr(parseBrackets(r.tax_brackets)); return r; }); lg.run(() => payApi.logs()); };
    useEffect(() => { load(); }, [pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const can = pay.me.can_write; const set = (k: string, x: string) => setV((p) => ({ ...p, [k]: x }));
    const save = async () => {
        const json = JSON.stringify(br.map((b, i) => [i === br.length - 1 ? null : Number(b.cap), Number(b.rate)]));
        setBusy(true);
        try { const r = await payApi.saveSettings({ ...v, tax_brackets: json }); toast('ok', r.message); setV(r.data); setBr(parseBrackets(r.data.tax_brackets)); pay.reloadAll(); } catch (e) { toast('err', errorMessage(e)); } finally { setBusy(false); }
    };
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    if (!st.data) return <div className={s.stack}><Skeleton h={200} /><Skeleton h={200} /></div>;
    return (
        <div className={s.stack}>
            <div className={s.infoLine}><Icon name="alert" size={15} /> Các mức mặc định (lương cơ sở, phụ cấp ưu đãi, giảm trừ gia cảnh, biểu thuế, tỷ lệ bảo hiểm) chỉ là giá trị khởi tạo theo quy định khi xây dựng hệ thống. Kế toán cần đối chiếu với văn bản mới nhất của Nhà nước và của Sở trước khi tính lương chính thức. Thay đổi chỉ áp dụng cho bảng lương tính sau đó.</div>
            <Card title="Thông tin trường" sub="Hiển thị trên phiếu lương và báo cáo"><div className={s.formGrid}><Field label="Tên trường"><input className={s.input} disabled={!can} value={v.school_name ?? ''} onChange={(e) => set('school_name', e.target.value)} maxLength={120} /></Field></div></Card>
            {GROUPS.map((g) => (
                <Card key={g.title} title={g.title} sub={g.sub}>
                    <div className={s.formGrid}>{g.fields.map((f) => <Field key={f.k} label={f.label} hint={f.hint}><input className={s.input} inputMode="decimal" disabled={!can} value={v[f.k] ?? ''} onChange={(e) => set(f.k, e.target.value.replace(',', '.'))} /></Field>)}</div>
                </Card>
            ))}
            <Card title="Biểu thuế lũy tiến từng phần" sub="Thu nhập tính thuế theo tháng; bậc cuối không có mức trần">
                <div className={s.tableWrap}><table className={s.table}>
                    <thead><tr><th>Bậc</th><th className={s.r}>Thu nhập tính thuế đến (đồng)</th><th className={s.r}>Thuế suất (%)</th><th /></tr></thead>
                    <tbody>{br.map((b, i) => {
                        const last = i === br.length - 1;
                        return (
                            <tr key={i}><td>{i + 1}</td>
                                <td className={s.r}>{last ? <Chip tone="mute">Trên mức bậc trước</Chip> : <input className={s.input} style={{ width: 170, textAlign: 'right' }} disabled={!can} inputMode="numeric" value={b.cap} onChange={(e) => setBr((p) => p.map((x, j) => (j === i ? { ...x, cap: e.target.value.replace(/\D/g, '') } : x)))} aria-label={`Mức trần bậc ${i + 1}`} />}{!last && b.cap && <small className={s.sub}>{num(Number(b.cap))}đ</small>}</td>
                                <td className={s.r}><input className={s.input} style={{ width: 90, textAlign: 'right' }} disabled={!can} inputMode="decimal" value={b.rate} onChange={(e) => setBr((p) => p.map((x, j) => (j === i ? { ...x, rate: e.target.value.replace(',', '.') } : x)))} aria-label={`Thuế suất bậc ${i + 1}`} /></td>
                                <td className={s.actions}>{can && br.length > 2 && <button className={`${s.btnSm} ${s.btnDanger}`} onClick={() => setBr((p) => p.filter((_, j) => j !== i))}>Xóa</button>}</td></tr>);
                    })}</tbody>
                </table></div>
                {can && <div className={s.btnRow}><button className={s.btn} onClick={() => setBr((p) => [...p.slice(0, -1), { cap: '', rate: '0' }, p[p.length - 1]])}><Icon name="plus" size={15} /> Thêm bậc</button></div>}
            </Card>
            {can && <div className={s.btnRow} style={{ justifyContent: 'flex-end' }}><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={save}><Icon name="check" size={15} /> {busy ? 'Đang lưu…' : 'Lưu cấu hình lương'}</button></div>}
            <Card title="Nhật ký thao tác" sub="80 thao tác gần nhất trong phân hệ lương" flush>
                {!lg.data ? <Skeleton h={160} /> : lg.data.length === 0 ? <p className={s.muted} style={{ padding: 16 }}>Chưa có thao tác nào.</p> : (
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Nội dung</th></tr></thead>
                        <tbody>{lg.data.map((r) => <tr key={r.id}><td>{fmtDT(r.created_at)}</td><td>{r.actor}</td><td>{r.summary}</td></tr>)}</tbody></table></div>
                )}
            </Card>
            <small className={s.muted}>Bạn đang đăng nhập với vai trò {ROLE_LABEL[pay.me.user.role] ?? pay.me.user.role}{pay.me.can_approve ? ' (được duyệt bảng lương)' : ''}.</small>
        </div>
    );
}