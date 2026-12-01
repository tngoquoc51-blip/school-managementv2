'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn, Card, Empty, Field, Icon, Skeleton, Toggle, useConfirm, useToast } from '../../admin/settings/ui';
import { dgApi, errMsg, money, PageProps, ROLE, useData } from './api';
import { Dialog } from './shared';

function RoleBox({ roles, value, onChange, disabled }: { roles: string[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
    return <div className="dg-rolebox">{roles.map((r) => <button type="button" key={r} disabled={disabled} className={value.includes(r) ? 'on' : ''} onClick={() => onChange(value.includes(r) ? value.filter((x) => x !== r) : [...value, r])}>{ROLE[r] || r}</button>)}</div>;
}

function Settings({ meta, refresh }: { meta: any; refresh: () => void }) {
    const toast = useToast();
    const { data: d, loading, err } = useData(() => dgApi.settings(), []);
    const [v, setV] = useState<any>(null); const [busy, setBusy] = useState(false);
    useEffect(() => { if (d) setV(d.settings); }, [d]);
    const can = meta.me.is_manager;
    if (loading && !d) return <Skeleton rows={2} />;
    if (err || !v) return <div className="st-alert bad"><Icon name="alert" /> {err}</div>;
    const set = (p: any) => setV({ ...v, ...p });
    const save = () => { setBusy(true); dgApi.saveSettings(v).then(() => { toast('ok', 'Đã lưu quy tắc ủy quyền'); refresh(); }).catch((e) => toast('err', 'Không lưu được', errMsg(e))).finally(() => setBusy(false)); };
    return (
        <Card icon="key" title="Quy tắc của trường" desc={can ? 'Áp dụng ngay cho mọi ủy quyền tạo mới' : 'Chỉ Hiệu trưởng / quản trị được thay đổi'} actions={can ? <Btn kind="pri" icon="check" className="sm" busy={busy} onClick={save}>Lưu quy tắc</Btn> : undefined}>
            <div className="dg-row2">
                <Field label="Thời hạn tối đa mỗi ủy quyền (ngày)"><input type="number" min={1} max={365} disabled={!can} className="st-in" value={v.max_days} onChange={(e) => set({ max_days: Number(e.target.value) })} /></Field>
                <Field label="Cảnh báo trước khi hết hạn (ngày)"><input type="number" min={0} max={30} disabled={!can} className="st-in" value={v.expiry_warn_days} onChange={(e) => set({ expiry_warn_days: Number(e.target.value) })} /></Field>
                <Field label="Số ủy quyền trùng thời gian tối đa / người"><input type="number" min={1} max={10} disabled={!can} className="st-in" value={v.max_active_per_delegator} onChange={(e) => set({ max_active_per_delegator: Number(e.target.value) })} /></Field>
            </div>
            <div className="dg-switch-row"><div><b>Bắt buộc ghi lý do</b><small>Người tạo phải nhập nội dung ủy quyền</small></div><Toggle on={!!v.require_reason} onChange={(x) => can && set({ require_reason: x ? 1 : 0 })} /></div>
            <div className="dg-switch-row"><div><b>Cho phép ủy quyền cho nhiều người cùng lúc</b><small>Tắt: một người không thể ủy quyền cùng phạm vi cho hai người trong cùng thời gian</small></div><Toggle on={!!v.allow_overlap} onChange={(x) => can && set({ allow_overlap: x ? 1 : 0 })} /></div>
            <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
                <Field label="Vai trò được phép ủy quyền"><RoleBox roles={d.roles} value={v.delegator_roles} disabled={!can} onChange={(x) => set({ delegator_roles: x })} /></Field>
                <Field label="Vai trò được nhận ủy quyền"><RoleBox roles={d.roles} value={v.delegate_roles} disabled={!can} onChange={(x) => set({ delegate_roles: x })} /></Field>
                <Field label="Loại hồ sơ KHÔNG được phép ủy quyền" hint="Ví dụ: chuyển trường hoặc ký ban hành thông báo luôn do Hiệu trưởng trực tiếp quyết định">
                    <RoleBox roles={d.types.map((t: any) => t.code)} value={v.locked_types} disabled={!can} onChange={(x) => set({ locked_types: x })} />
                    <div className="dg-note" style={{ marginTop: 6 }}>{d.types.map((t: any) => `${t.code} = ${t.name}`).join(' · ')}</div>
                </Field>
            </div>
        </Card>
    );
}

function TemplateForm({ meta, init, onClose, onSaved }: { meta: any; init: any; onClose: () => void; onSaved: () => void }) {
    const [v, setV] = useState<any>({ name: '', description: '', reason_code: 'business', scope_mode: 'all', types: [], days: 3, note: '', ...init, amount_limit: init.amount_limit ?? '', is_active: init.is_active == null ? true : !!Number(init.is_active) });
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const set = (p: any) => setV({ ...v, ...p });
    const save = () => { setBusy(true); setErr(''); dgApi.saveTemplate({ ...v, amount_limit: v.amount_limit === '' ? null : Number(v.amount_limit) }, init.id).then(onSaved).catch((e) => setErr(errMsg(e))).finally(() => setBusy(false)); };
    return (
        <Dialog title={init.id ? 'Sửa mẫu ủy quyền' : 'Thêm mẫu ủy quyền'} onClose={onClose} footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="pri" icon="check" busy={busy} onClick={save}>Lưu mẫu</Btn></>}>
            {err && <div className="st-alert bad"><Icon name="alert" /> {err}</div>}
            <Field label="Tên mẫu *"><input className="st-in" value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
            <Field label="Mô tả"><input className="st-in" value={v.description || ''} onChange={(e) => set({ description: e.target.value })} /></Field>
            <div className="dg-row2">
                <Field label="Lý do mặc định"><select className="st-in" value={v.reason_code || 'other'} onChange={(e) => set({ reason_code: e.target.value })}>{Object.entries(meta.reasons).map(([k, l]) => <option key={k} value={k}>{l as string}</option>)}</select></Field>
                <Field label="Số ngày mặc định"><input type="number" min={1} className="st-in" value={v.days} onChange={(e) => set({ days: Number(e.target.value) })} /></Field>
            </div>
            <Field label="Phạm vi"><div className="dg-seg" style={{ width: 'fit-content' }}><button type="button" className={v.scope_mode === 'all' ? 'on' : ''} onClick={() => set({ scope_mode: 'all' })}>Toàn bộ</button><button type="button" className={v.scope_mode === 'types' ? 'on' : ''} onClick={() => set({ scope_mode: 'types' })}>Chọn loại</button></div></Field>
            {v.scope_mode === 'types' && <RoleBox roles={meta.types.map((t: any) => t.code)} value={v.types} onChange={(x) => set({ types: x })} />}
            {v.scope_mode === 'types' && <div className="dg-note">{meta.types.map((t: any) => `${t.code} = ${t.name}`).join(' · ')}</div>}
            <div className="dg-row2">
                <Field label="Hạn mức (đ)"><input type="number" min={0} className="st-in" value={v.amount_limit} onChange={(e) => set({ amount_limit: e.target.value })} placeholder="Không giới hạn" /></Field>
                <Field label="Ghi chú mặc định"><input className="st-in" value={v.note || ''} onChange={(e) => set({ note: e.target.value })} /></Field>
            </div>
            <div className="dg-switch-row"><div><b>Đang sử dụng</b><small>Tắt để ẩn mẫu khỏi màn hình tạo ủy quyền</small></div><Toggle on={v.is_active} onChange={(x) => set({ is_active: x })} /></div>
        </Dialog>
    );
}

export default function Rules({ meta, tick, refresh }: PageProps) {
    const toast = useToast(); const confirm = useConfirm();
    const { data: t, loading } = useData(() => dgApi.templates(), [tick]);
    const [form, setForm] = useState<any>(null);
    const can = meta.me.is_manager;
    const del = async (x: any) => {
        if (!(await confirm({ title: `Xóa mẫu “${x.name}”?`, okText: 'Xóa', danger: true }))) return;
        dgApi.delTemplate(x.id).then(() => { toast('ok', 'Đã xóa mẫu'); refresh(); }).catch((e) => toast('err', 'Không xóa được', errMsg(e)));
    };
    return (
        <>
            <Settings meta={meta} refresh={refresh} />
            <div style={{ height: 16 }} />
            <Card icon="star" title="Mẫu ủy quyền" desc="Chọn nhanh khi tạo ủy quyền: tự điền lý do, phạm vi, hạn mức và số ngày" flush actions={can ? <Btn kind="pri" icon="plus" className="sm" onClick={() => setForm({})}>Thêm mẫu</Btn> : undefined}>
                {loading && !t ? <div style={{ padding: 14 }}><Skeleton rows={2} /></div> : !t || t.length === 0 ? <Empty icon="star" text="Chưa có mẫu nào" /> : (
                    <div className="st-tw"><table className="st-table dg-tbl"><thead><tr><th>Tên mẫu</th><th>Phạm vi</th><th>Số ngày</th><th>Hạn mức</th><th>Trạng thái</th>{can && <th />}</tr></thead><tbody>
                    {t.map((x: any) => (
                        <tr key={x.id}><td><b>{x.name}</b><br /><small className="dg-note">{x.description}</small></td>
                            <td>{x.scope_mode === 'all' ? <span className="dg-chip all">Toàn bộ</span> : <span className="dg-chip">{x.types.length} loại hồ sơ</span>}</td><td>{x.days}</td><td>{money(x.amount_limit != null ? Number(x.amount_limit) : null)}</td>
                            <td>{Number(x.is_active) ? <Badge kind="ok">Đang dùng</Badge> : <Badge>Đã ẩn</Badge>}</td>
                            {can && <td><div className="dg-acts-btn"><Btn className="sm" icon="edit" onClick={() => setForm(x)} /><Btn className="sm" kind="danger" icon="trash" onClick={() => del(x)} /></div></td>}</tr>))}
                    </tbody></table></div>)}
            </Card>
            {form && <TemplateForm meta={meta} init={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); toast('ok', 'Đã lưu mẫu'); refresh(); }} />}
        </>
    );
}