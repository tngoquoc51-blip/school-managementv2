'use client';
import React, { useEffect, useState } from 'react';
import { api } from '../_lib/cs';
import { Card, ErrorBox, Field, Loading, Toast, useApi, useToast } from '../../periods/_components/ui';
import { ClosingNav, Crumb } from '../_components/Nav';

export default function ClosingSettings() {
    const toast = useToast(); const { data, err, loading, reload } = useApi<any>('closing/settings');
    const [f, setF] = useState<any>(null); const [busy, setBusy] = useState(false);
    useEffect(() => { if (data) setF(data.settings); }, [data]);
    if (loading && !data) return <div className="cs"><Loading /></div>;
    if (err || !data || !f) return <div className="cs"><ErrorBox msg={err || ''} retry={reload} /></div>;
    const edit = data.can_edit; const set = (k: string, v: string) => setF((o: any) => ({ ...o, [k]: v }));
    const save = async () => { setBusy(true); try { await api('closing/settings', { method: 'PUT', body: f }); toast.ok('Đã lưu cấu hình khóa sổ'); reload(); } catch (e: any) { toast.fail(e.message); } finally { setBusy(false); } };
    const Toggle = ({ k, label, hint }: { k: string; label: string; hint: string }) => (
        <label className="cs-toggle"><input type="checkbox" disabled={!edit} checked={f[k] === '1'} onChange={(e) => set(k, e.target.checked ? '1' : '0')} /><span className="sw" /><span><b>{label}</b><small>{hint}</small></span></label>
    );
    return (
        <div className="cs">
            <header className="pd-head"><div><Crumb items={['Kế toán', ['Khóa sổ kỳ kế toán', '/accountant/closing'], 'Cấu hình']} /><h1>Cấu hình khóa sổ</h1><p>Quy định chặt hay lỏng của nhà trường. Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị được thay đổi; mọi thay đổi được ghi nhật ký.</p></div></header>
            <ClosingNav />
            {!edit && <div className="pd-alert info">Bạn chỉ được xem cấu hình. Hãy nhờ Ban giám hiệu thay đổi nếu cần.</div>}
            <div className="cs-two even">
                <Card title="Quy tắc kiểm soát">
                    <Toggle k="close_sequential" label="Khóa tuần tự" hint="Phải khóa kỳ trước mới được khóa kỳ sau (khuyến nghị bật)." />
                    <Toggle k="close_require_recon" label="Bắt buộc đối soát chuyển khoản" hint="Nếu bật, còn phiếu chuyển khoản chưa đối soát sao kê thì không được khóa sổ; nếu tắt chỉ cảnh báo." />
                </Card>
                <Card title="Thời hạn & phân quyền">
                    <Field label="Số ngày chờ sau khi hết tháng mới được khóa" hint="0 = khóa được ngay ngày đầu tháng sau"><input className="pd-in" type="number" min={0} max={31} disabled={!edit} value={f.close_grace_days} onChange={(e) => set('close_grace_days', e.target.value)} /></Field>
                    <Field label="Cảnh báo quá hạn sau (ngày)" hint="Kỳ hết tháng mà quá số ngày này chưa khóa sẽ báo đỏ"><input className="pd-in" type="number" min={1} max={60} disabled={!edit} value={f.close_overdue_days} onChange={(e) => set('close_overdue_days', e.target.value)} /></Field>
                    <Field label="Ai được bấm Khóa sổ"><select className="pd-in" disabled={!edit} value={f.close_who} onChange={(e) => set('close_who', e.target.value)}><option value="accountant">Kế toán và Ban giám hiệu</option><option value="principal">Chỉ Ban giám hiệu</option></select></Field>
                </Card>
            </div>
            {edit && <div className="cs-save"><button className="pd-btn" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu cấu hình'}</button></div>}
            <Card title="Khóa cứng ở mức cơ sở dữ liệu (tùy chọn)"><p className="pd-muted">Chạy file <code>accounting_close_lock_triggers.sql</code> để CSDL tự từ chối mọi lệnh thêm/sửa/xóa phiếu thu thuộc kỳ đã khóa, kể cả khi có người sửa trực tiếp bằng công cụ khác. Mở lại kỳ sẽ tự mở khóa cho kỳ đó.</p></Card>
            <Toast t={toast.t} clear={toast.clear} />
        </div>
    );
}