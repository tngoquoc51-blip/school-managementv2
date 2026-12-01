'use client';

import { useState } from 'react';
import { api } from './api';
import { KIND, vndShort } from './format';
import type { TabProps } from './types';
import { Badge, Empty, ErrorBox, Field, Icon, Loading, Modal, SearchBox, Seg, Select, useFetch, useUi } from './ui';

export default function CatalogTab({ meta, version, bump, reloadMeta }: TabProps) {
    const [sub, setSub] = useState<'categories' | 'suppliers'>('categories');
    return (
        <>
            <div className="as-toolbar"><Seg value={sub} onChange={setSub} options={[{ value: 'categories', label: 'Loại tài sản' }, { value: 'suppliers', label: 'Nhà cung cấp' }]} /></div>
            {sub === 'categories' ? <Categories version={version} bump={bump} reloadMeta={reloadMeta} meta={meta} /> : <Suppliers version={version} bump={bump} reloadMeta={reloadMeta} />}
        </>
    );
}

function Categories({ version, bump, reloadMeta }: { version: number; bump: () => void; reloadMeta: () => void; meta: TabProps['meta'] }) {
    const { toast, error, confirm } = useUi();
    const [form, setForm] = useState<any | 'new' | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get<any[]>('categories'), [version]);
    const refresh = () => { reload(); reloadMeta(); bump(); };
    const remove = async (c: any) => {
        const r = await confirm({ title: 'Xóa loại “' + c.name + '”?', danger: true, confirmText: 'Xóa' });
        if (r.ok) { try { await api.del(`categories/${c.id}`); toast('ok', 'Đã xóa loại tài sản'); refresh(); } catch (e) { error(e); } }
    };
    return (
        <>
            <div className="as-toolbar"><span className="grow" /><button className="as-btn as-btn-primary" onClick={() => setForm('new')}><Icon name="plus" size={16} />Thêm loại</button></div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    <table className="as-table">
                        <thead><tr><th>Mã</th><th>Tên loại</th><th>Nhóm</th><th className="r">Thời gian khấu hao</th><th className="r">Số tài sản</th><th>Trạng thái</th><th /></tr></thead>
                        <tbody>
                        {(data || []).map((c) => (
                            <tr key={c.id}>
                                <td><span className="as-code">{c.code}</span></td>
                                <td><span className="as-sw" style={{ background: c.color }} /> <b>{c.name}</b></td>
                                <td><Badge tone={c.kind === 'fixed' ? 'info' : c.kind === 'tool' ? 'warn' : 'violet'}>{KIND[c.kind]}</Badge></td>
                                <td className="r">{c.kind === 'supply' ? '—' : `${c.useful_life_months} tháng`}</td><td className="r">{c.asset_count}</td>
                                <td><Badge tone={c.is_active ? 'ok' : 'mute'}>{c.is_active ? 'Đang dùng' : 'Tắt'}</Badge></td>
                                <td className="act"><button className="as-icon-btn" onClick={() => setForm(c)} title="Sửa"><Icon name="edit" size={16} /></button><button className="as-icon-btn danger" onClick={() => remove(c)} title="Xóa"><Icon name="trash" size={16} /></button></td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            )}
            {form && <CategoryForm item={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
        </>
    );
}

function CategoryForm({ item, onClose, onSaved }: { item: any | null; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>(item ? { ...item, is_active: !!item.is_active } : { code: '', name: '', kind: 'fixed', useful_life_months: 60, color: '#0369a1', is_active: true });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        if (!d.code.trim() || !d.name.trim()) return toast('warn', 'Thiếu thông tin', 'Hãy nhập mã và tên loại.');
        setBusy(true);
        try {
            const body = { code: d.code.trim(), name: d.name, kind: d.kind, useful_life_months: d.kind === 'supply' ? 0 : Number(d.useful_life_months) || 0, color: d.color, is_active: !!d.is_active };
            if (item) await api.put(`categories/${item.id}`, body); else await api.post('categories', body);
            toast('ok', 'Đã lưu loại tài sản'); onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal small title={item ? 'Sửa loại tài sản' : 'Thêm loại tài sản'} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}>Lưu</button></>}>
            <div className="as-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Mã loại" req><input className="as-input" value={d.code} onChange={(e) => set('code', e.target.value.toUpperCase())} /></Field>
                <Field label="Tên loại" req><input className="as-input" value={d.name} onChange={(e) => set('name', e.target.value)} /></Field>
                <Field label="Nhóm"><Select value={d.kind} onChange={(v) => set('kind', v)} options={Object.entries(KIND).map(([k, v]) => ({ value: k, label: v }))} /></Field>
                {d.kind !== 'supply' && <Field label="Thời gian khấu hao mặc định (tháng)"><input type="number" min={1} className="as-input" value={d.useful_life_months} onChange={(e) => set('useful_life_months', e.target.value)} /></Field>}
                <Field label="Màu hiển thị"><input type="color" className="as-input" style={{ padding: '.2em', height: '2.6em' }} value={d.color} onChange={(e) => set('color', e.target.value)} /></Field>
                {item && <label style={{ display: 'flex', gap: '.5em', alignItems: 'center' }}><input type="checkbox" checked={d.is_active} onChange={(e) => set('is_active', e.target.checked)} />Đang sử dụng</label>}
            </div>
        </Modal>
    );
}

function Suppliers({ version, bump, reloadMeta }: { version: number; bump: () => void; reloadMeta: () => void }) {
    const { toast, error, confirm } = useUi();
    const [q, setQ] = useState('');
    const [form, setForm] = useState<any | 'new' | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get<any[]>('suppliers', { q }), [q, version]);
    const refresh = () => { reload(); reloadMeta(); bump(); };
    const remove = async (s: any) => {
        const r = await confirm({ title: 'Xóa nhà cung cấp “' + s.name + '”?', danger: true, confirmText: 'Xóa' });
        if (r.ok) { try { await api.del(`suppliers/${s.id}`); toast('ok', 'Đã xóa nhà cung cấp'); refresh(); } catch (e) { error(e); } }
    };
    return (
        <>
            <div className="as-toolbar"><SearchBox value={q} onChange={setQ} placeholder="Tìm nhà cung cấp…" /><span className="grow" /><button className="as-btn as-btn-primary" onClick={() => setForm('new')}><Icon name="plus" size={16} />Thêm nhà cung cấp</button></div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {(data || []).length === 0 ? <Empty icon="building" title="Chưa có nhà cung cấp" /> : (
                        <table className="as-table">
                            <thead><tr><th>Mã</th><th>Nhà cung cấp</th><th>Liên hệ</th><th className="r">Tài sản</th><th className="r">Tổng giá trị mua</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {(data || []).map((s) => (
                                <tr key={s.id}>
                                    <td><span className="as-code">{s.code}</span></td>
                                    <td><div className="as-cell-main"><b>{s.name}</b><small>{s.tax_code ? `MST ${s.tax_code}` : ''}{s.address ? ` · ${s.address}` : ''}</small></div></td>
                                    <td><div className="as-cell-main"><b>{s.contact || '—'}</b><small>{[s.phone, s.email].filter(Boolean).join(' · ')}</small></div></td>
                                    <td className="r">{s.asset_count}</td><td className="r">{vndShort(s.total_spent)}</td>
                                    <td><Badge tone={s.is_active ? 'ok' : 'mute'}>{s.is_active ? 'Đang hợp tác' : 'Ngừng'}</Badge></td>
                                    <td className="act"><button className="as-icon-btn" onClick={() => setForm(s)} title="Sửa"><Icon name="edit" size={16} /></button><button className="as-icon-btn danger" onClick={() => remove(s)} title="Xóa"><Icon name="trash" size={16} /></button></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {form && <SupplierForm item={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
        </>
    );
}

function SupplierForm({ item, onClose, onSaved }: { item: any | null; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>(item ? { ...item, is_active: !!item.is_active } : { code: '', name: '', tax_code: '', contact: '', phone: '', email: '', address: '', note: '', is_active: true });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        if (!d.code.trim() || !d.name.trim()) return toast('warn', 'Thiếu thông tin', 'Hãy nhập mã và tên nhà cung cấp.');
        setBusy(true);
        try {
            const body: any = { code: d.code.trim(), name: d.name, is_active: !!d.is_active };
            ['tax_code', 'contact', 'phone', 'email', 'address', 'note'].forEach((k) => (body[k] = d[k] || null));
            if (item) await api.put(`suppliers/${item.id}`, body); else await api.post('suppliers', body);
            toast('ok', 'Đã lưu nhà cung cấp'); onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal title={item ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp'} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}>Lưu</button></>}>
            <div className="as-form">
                <Field label="Mã" req><input className="as-input" value={d.code} onChange={(e) => set('code', e.target.value.toUpperCase())} /></Field>
                <Field label="Mã số thuế"><input className="as-input" value={d.tax_code || ''} onChange={(e) => set('tax_code', e.target.value)} /></Field>
                <Field label="Tên nhà cung cấp" req wide><input className="as-input" value={d.name} onChange={(e) => set('name', e.target.value)} /></Field>
                <Field label="Người liên hệ"><input className="as-input" value={d.contact || ''} onChange={(e) => set('contact', e.target.value)} /></Field>
                <Field label="Điện thoại"><input className="as-input" value={d.phone || ''} onChange={(e) => set('phone', e.target.value)} /></Field>
                <Field label="Email"><input className="as-input" type="email" value={d.email || ''} onChange={(e) => set('email', e.target.value)} /></Field>
                <Field label="Địa chỉ"><input className="as-input" value={d.address || ''} onChange={(e) => set('address', e.target.value)} /></Field>
                <Field label="Ghi chú" wide><input className="as-input" value={d.note || ''} onChange={(e) => set('note', e.target.value)} /></Field>
                {item && <label style={{ display: 'flex', gap: '.5em', alignItems: 'center' }}><input type="checkbox" checked={d.is_active} onChange={(e) => set('is_active', e.target.checked)} />Đang hợp tác</label>}
            </div>
        </Modal>
    );
}