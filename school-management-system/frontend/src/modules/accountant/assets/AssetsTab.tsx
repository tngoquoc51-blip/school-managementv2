'use client';

import { useEffect, useState } from 'react';
import { api } from './api';
import { ASSET_STATUS, CONDITION, FUNDING, MOVE_KIND, MT_KIND, MT_STATUS, dmy, dmyHm, daysFrom, today, vnd } from './format';
import { MaintenanceForm } from './MaintenanceTab';
import { DisposalForm } from './ProcurementTab';
import type { Asset, Meta, TabProps } from './types';
import { Badge, Drawer, Empty, ErrorBox, Field, Icon, Loading, Modal, MoneyInput, Pager, SearchBox, Select, useFetch, useUi } from './ui';

const blank = (m: Meta) => ({
    name: '', category_id: '' as number | '', brand: '', model: '', serial_no: '', origin: '', supplier_id: '' as number | '', purchase_date: today(), purchase_cost: 0,
    useful_life_months: '' as number | '', salvage_value: 0, depreciation_start: '', warranty_until: '', condition_state: 'new', funding_source: 'budget',
    voucher_no: '', note: '', room_id: '' as number | '', department_id: '' as number | '', custodian_id: '' as number | '', custodian_name: '',
    _m: m,
});

export default function AssetsTab({ meta, version, bump, preset }: TabProps) {
    const { toast, error } = useUi();
    const [f, setF] = useState<Record<string, any>>({ q: '', category_id: '', status: '', room_id: '', department_id: '', unassigned: false, warranty_soon: false, page: 1, per_page: 15, sort: 'created_at', dir: 'desc', ...(preset || {}) });
    const [form, setForm] = useState<Asset | 'new' | null>(null);
    const [assign, setAssign] = useState<Asset | null>(null);
    const [openId, setOpenId] = useState<number | null>(null);
    const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v, page: k === 'page' ? v : 1 }));
    useEffect(() => { if (preset) setF((s) => ({ ...s, ...preset, page: 1 })); }, [preset]);

    const { data, loading, err, reload } = useFetch(() => api.get('assets', f), [JSON.stringify(f), version]);
    const refresh = () => { reload(); bump(); };

    const exportCsv = async () => { try { await api.download('export/assets', { category_id: f.category_id, status: f.status, room_id: f.room_id, department_id: f.department_id }); toast('ok', 'Đã xuất sổ tài sản'); } catch (e) { error(e); } };
    const sortBy = (k: string) => setF((s) => ({ ...s, sort: k, dir: s.sort === k && s.dir === 'asc' ? 'desc' : 'asc', page: 1 }));
    const arrow = (k: string) => (f.sort === k ? (f.dir === 'asc' ? ' ▲' : ' ▼') : '');

    return (
        <>
            <div className="as-toolbar">
                <SearchBox value={f.q} onChange={(v) => set('q', v)} placeholder="Tìm mã, tên, serial, người quản lý…" />
                <Select value={f.category_id} onChange={(v) => set('category_id', v)} placeholder="Mọi loại" options={meta.categories.filter((c) => c.kind !== 'supply').map((c) => ({ value: c.id, label: c.name }))} />
                <Select value={f.status} onChange={(v) => set('status', v)} placeholder="Mọi trạng thái" options={Object.entries(ASSET_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
                <Select value={f.room_id} onChange={(v) => set('room_id', v)} placeholder="Mọi phòng" options={meta.rooms.map((r) => ({ value: r.id, label: r.name }))} />
                <Select value={f.department_id} onChange={(v) => set('department_id', v)} placeholder="Mọi tổ bộ môn" options={meta.departments.map((d) => ({ value: d.id, label: d.name }))} />
                <span className="grow" />
                <button className="as-btn as-btn-ghost" onClick={exportCsv}><Icon name="download" size={16} />Xuất CSV</button>
                <button className="as-btn as-btn-primary" onClick={() => setForm('new')}><Icon name="plus" size={16} />Ghi tăng tài sản</button>
            </div>
            <div className="as-chip-row">
                <button className={`as-btn as-btn-sm ${f.unassigned ? 'as-btn-soft' : 'as-btn-ghost'}`} onClick={() => set('unassigned', !f.unassigned)}><Icon name="filter" size={14} />Chưa có nơi đặt</button>
                <button className={`as-btn as-btn-sm ${f.warranty_soon ? 'as-btn-soft' : 'as-btn-ghost'}`} onClick={() => set('warranty_soon', !f.warranty_soon)}><Icon name="clock" size={14} />Sắp hết bảo hành (30 ngày)</button>
                {data && <span className="as-chip">Nguyên giá <b>{vnd(data.sum_cost)}</b></span>}
                {data && <span className="as-chip">Còn lại <b>{vnd(data.sum_book)}</b></span>}
            </div>

            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading rows={8} /></div> : (
                <div className="as-tablewrap">
                    {data && data.items.length === 0 ? <Empty title="Không có tài sản phù hợp">Thử đổi bộ lọc, hoặc bấm “Ghi tăng tài sản” để thêm tài sản mới.</Empty> : (
                        <table className="as-table">
                            <thead><tr>
                                <th style={{ cursor: 'pointer' }} onClick={() => sortBy('code')}>Mã{arrow('code')}</th>
                                <th style={{ cursor: 'pointer' }} onClick={() => sortBy('name')}>Tài sản{arrow('name')}</th><th>Loại</th><th>Nơi đặt / Người quản lý</th>
                                <th className="r" style={{ cursor: 'pointer' }} onClick={() => sortBy('purchase_cost')}>Nguyên giá{arrow('purchase_cost')}</th><th className="r">Còn lại</th>
                                <th style={{ cursor: 'pointer' }} onClick={() => sortBy('status')}>Trạng thái{arrow('status')}</th><th />
                            </tr></thead>
                            <tbody>
                            {data?.items.map((a: Asset) => {
                                const wd = daysFrom(a.warranty_until);
                                return (
                                    <tr key={a.id} className="click" onClick={() => setOpenId(a.id)}>
                                        <td><span className="as-code">{a.code}</span></td>
                                        <td><div className="as-cell-main"><b>{a.name}</b><small>{[a.brand, a.model].filter(Boolean).join(' ') || '—'}{wd !== null && wd >= 0 && wd <= 30 ? ` · BH còn ${wd} ngày` : ''}</small></div></td>
                                        <td><span className="as-chip"><i style={{ background: a.category_color }} />{a.category_name}</span></td>
                                        <td><div className="as-cell-main"><b>{a.room_name || a.department_name || <span className="as-muted">Chưa có nơi đặt</span>}</b><small>{a.custodian_name || (a.room_name && a.department_name ? a.department_name : '')}</small></div></td>
                                        <td className="r">{vnd(a.purchase_cost)}</td><td className="r">{vnd(a.book_value)}</td>
                                        <td><Badge tone={ASSET_STATUS[a.status]?.tone} dot>{ASSET_STATUS[a.status]?.label}</Badge></td>
                                        <td className="act" onClick={(e) => e.stopPropagation()}>
                                            <button className="as-icon-btn" title="Cấp phát / điều chuyển" disabled={['liquidated', 'lost', 'repair'].includes(a.status)} onClick={() => setAssign(a)}><Icon name="swap" size={16} /></button>
                                            <button className="as-icon-btn" title="Sửa hồ sơ" disabled={a.status === 'liquidated'} onClick={() => setForm(a)}><Icon name="edit" size={16} /></button>
                                        </td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {data && <Pager page={data.page} per={data.per_page} total={data.total} onPage={(p) => set('page', p)} />}

            {form && <AssetForm meta={meta} asset={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
            {assign && <AssignForm meta={meta} asset={assign} onClose={() => setAssign(null)} onSaved={() => { setAssign(null); refresh(); }} />}
            {openId !== null && <AssetDrawer id={openId} onClose={() => setOpenId(null)} onChanged={refresh} onEdit={(a) => { setOpenId(null); setForm(a); }} onAssign={(a) => { setOpenId(null); setAssign(a); }} />}
        </>
    );
}

/* ===================== FORM GHI TĂNG / SỬA ===================== */
function AssetForm({ meta, asset, onClose, onSaved }: { meta: Meta; asset: Asset | null; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>(() => asset ? { ...blank(meta), ...asset, supplier_id: asset.supplier_id ?? '', useful_life_months: asset.useful_life_months, warranty_until: asset.warranty_until || '', depreciation_start: asset.depreciation_start || '', purchase_date: asset.purchase_date || '' } : blank(meta));
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const cat = meta.categories.find((c) => c.id === Number(d.category_id));
    const lockCost = !!asset && asset.accumulated_depr > 0;

    const save = async () => {
        if (!d.name.trim()) return toast('warn', 'Thiếu thông tin', 'Hãy nhập tên tài sản.');
        if (!d.category_id) return toast('warn', 'Thiếu thông tin', 'Hãy chọn loại tài sản.');
        setBusy(true);
        try {
            const body: any = { ...d };
            delete body._m;
            ['supplier_id', 'room_id', 'department_id', 'custodian_id', 'useful_life_months'].forEach((k) => { if (body[k] === '') body[k] = null; });
            ['purchase_date', 'depreciation_start', 'warranty_until'].forEach((k) => { if (!body[k]) body[k] = null; });
            if (asset) await api.put(`assets/${asset.id}`, body); else await api.post('assets', body);
            toast('ok', asset ? 'Đã cập nhật hồ sơ' : 'Đã ghi tăng tài sản', d.name);
            onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };

    return (
        <Modal wide title={asset ? `Sửa hồ sơ ${asset.code}` : 'Ghi tăng tài sản mới'} sub="Nguyên giá, thời gian khấu hao và nơi đặt sẽ dùng để lập sổ tài sản và khấu hao tự động." onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />{busy ? 'Đang lưu…' : 'Lưu tài sản'}</button></>}>
            <div className="as-form">
                <div className="as-form-sec">Thông tin chung</div>
                <Field label="Tên tài sản" req wide><input className="as-input" value={d.name} onChange={(e) => set('name', e.target.value)} placeholder="VD: Máy chiếu Epson EB-X49" /></Field>
                <Field label="Loại tài sản" req><Select value={d.category_id} onChange={(v) => { set('category_id', v ? Number(v) : ''); const c = meta.categories.find((x) => x.id === Number(v)); if (c && !asset) set('useful_life_months', c.useful_life_months); }} placeholder="— Chọn loại —" options={meta.categories.filter((c) => c.kind !== 'supply').map((c) => ({ value: c.id, label: c.name }))} /></Field>
                <Field label="Tình trạng"><Select value={d.condition_state} onChange={(v) => set('condition_state', v)} options={Object.entries(CONDITION).map(([k, v]) => ({ value: k, label: v.label }))} /></Field>
                <Field label="Hãng sản xuất"><input className="as-input" value={d.brand || ''} onChange={(e) => set('brand', e.target.value)} /></Field>
                <Field label="Model"><input className="as-input" value={d.model || ''} onChange={(e) => set('model', e.target.value)} /></Field>
                <Field label="Số serial"><input className="as-input" value={d.serial_no || ''} onChange={(e) => set('serial_no', e.target.value)} /></Field>
                <Field label="Xuất xứ"><input className="as-input" value={d.origin || ''} onChange={(e) => set('origin', e.target.value)} /></Field>

                <div className="as-form-sec">Mua sắm & giá trị</div>
                <Field label="Ngày mua / ghi tăng"><input type="date" className="as-input" value={d.purchase_date || ''} onChange={(e) => set('purchase_date', e.target.value)} /></Field>
                <Field label="Nhà cung cấp"><Select value={d.supplier_id} onChange={(v) => set('supplier_id', v ? Number(v) : '')} placeholder="— Chưa chọn —" options={meta.suppliers.map((s) => ({ value: s.id, label: s.name }))} /></Field>
                <Field label="Nguyên giá" req hint={lockCost ? 'Đã trích khấu hao nên không sửa được nguyên giá.' : undefined}><MoneyInput value={d.purchase_cost} disabled={lockCost} onChange={(n) => set('purchase_cost', n)} /></Field>
                <Field label="Nguồn kinh phí"><Select value={d.funding_source} onChange={(v) => set('funding_source', v)} options={Object.entries(FUNDING).map(([k, v]) => ({ value: k, label: v }))} /></Field>
                <Field label="Số chứng từ (phiếu chi / hóa đơn)"><input className="as-input" value={d.voucher_no || ''} onChange={(e) => set('voucher_no', e.target.value)} /></Field>
                <Field label="Hết bảo hành"><input type="date" className="as-input" value={d.warranty_until || ''} onChange={(e) => set('warranty_until', e.target.value)} /></Field>

                <div className="as-form-sec">Khấu hao</div>
                <Field label="Thời gian sử dụng (tháng)" hint={cat ? `Mặc định của loại này: ${cat.useful_life_months} tháng` : undefined}><input type="number" min={0} className="as-input" value={d.useful_life_months} onChange={(e) => set('useful_life_months', e.target.value === '' ? '' : Number(e.target.value))} /></Field>
                <Field label="Giá trị thanh lý ước tính"><MoneyInput value={d.salvage_value} onChange={(n) => set('salvage_value', n)} /></Field>
                <Field label="Bắt đầu khấu hao từ ngày" hint="Để trống: tự lấy ngày 1 của tháng sau ngày mua."><input type="date" className="as-input" value={d.depreciation_start || ''} onChange={(e) => set('depreciation_start', e.target.value)} /></Field>

                {!asset && <>
                    <div className="as-form-sec">Nơi đặt ban đầu (có thể bỏ trống, cấp phát sau)</div>
                    <Field label="Phòng"><Select value={d.room_id} onChange={(v) => set('room_id', v ? Number(v) : '')} placeholder="— Chưa đặt —" options={meta.rooms.map((r) => ({ value: r.id, label: `${r.name}${r.building ? ' · ' + r.building : ''}` }))} /></Field>
                    <Field label="Tổ bộ môn"><Select value={d.department_id} onChange={(v) => set('department_id', v ? Number(v) : '')} placeholder="— Không —" options={meta.departments.map((x) => ({ value: x.id, label: x.name }))} /></Field>
                    <Field label="Người quản lý (giáo viên)"><Select value={d.custodian_id} onChange={(v) => set('custodian_id', v ? Number(v) : '')} placeholder="— Chọn giáo viên —" options={meta.teachers.map((t) => ({ value: t.id, label: `${t.full_name} (${t.code})` }))} /></Field>
                    <Field label="Hoặc nhập tên người quản lý"><input className="as-input" value={d.custodian_name} disabled={!!d.custodian_id} onChange={(e) => set('custodian_name', e.target.value)} placeholder="VD: Văn phòng nhà trường" /></Field>
                </>}
                <Field label="Ghi chú" wide><textarea className="as-input" rows={2} value={d.note || ''} onChange={(e) => set('note', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

/* ===================== CẤP PHÁT / ĐIỀU CHUYỂN ===================== */
function AssignForm({ meta, asset, onClose, onSaved }: { meta: Meta; asset: Asset; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const had = !!(asset.room_id || asset.department_id || asset.custodian_name);
    const [d, setD] = useState<any>({ room_id: asset.room_id || '', department_id: asset.department_id || '', custodian_id: '', custodian_name: asset.custodian_name || '', doc_no: '', note: '' });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        setBusy(true);
        try {
            const body: any = { ...d };
            ['room_id', 'department_id', 'custodian_id'].forEach((k) => { if (body[k] === '') body[k] = null; });
            await api.post(`assets/${asset.id}/assign`, body);
            toast('ok', had ? 'Đã điều chuyển tài sản' : 'Đã cấp phát tài sản', asset.name);
            onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal title={had ? 'Điều chuyển tài sản' : 'Cấp phát tài sản'} sub={`${asset.code} · ${asset.name}`} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="swap" size={16} />{busy ? 'Đang lưu…' : 'Xác nhận'}</button></>}>
            {had && <div className="as-note" style={{ marginBottom: '1em' }}><Icon name="info" size={18} /><span>Hiện tại: <b>{asset.room_name || asset.department_name || '—'}</b>{asset.custodian_name ? ` · ${asset.custodian_name}` : ''}. Lịch sử điều chuyển được lưu lại để kiểm kê, đối chiếu.</span></div>}
            <div className="as-form">
                <Field label="Phòng nhận"><Select value={d.room_id} onChange={(v) => set('room_id', v ? Number(v) : '')} placeholder="— Không đặt phòng —" options={meta.rooms.map((r) => ({ value: r.id, label: `${r.name}${r.building ? ' · ' + r.building : ''}` }))} /></Field>
                <Field label="Tổ bộ môn nhận"><Select value={d.department_id} onChange={(v) => set('department_id', v ? Number(v) : '')} placeholder="— Không —" options={meta.departments.map((x) => ({ value: x.id, label: x.name }))} /></Field>
                <Field label="Người quản lý (giáo viên)"><Select value={d.custodian_id} onChange={(v) => set('custodian_id', v ? Number(v) : '')} placeholder="— Chọn giáo viên —" options={meta.teachers.map((t) => ({ value: t.id, label: `${t.full_name} (${t.code})` }))} /></Field>
                <Field label="Hoặc nhập tên"><input className="as-input" disabled={!!d.custodian_id} value={d.custodian_name} onChange={(e) => set('custodian_name', e.target.value)} /></Field>
                <Field label="Số biên bản bàn giao"><input className="as-input" value={d.doc_no} onChange={(e) => set('doc_no', e.target.value)} /></Field>
                <Field label="Ghi chú"><input className="as-input" value={d.note} onChange={(e) => set('note', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

/* ===================== HỒ SƠ CHI TIẾT ===================== */
function AssetDrawer({ id, onClose, onChanged, onEdit, onAssign }: { id: number; onClose: () => void; onChanged: () => void; onEdit: (a: Asset) => void; onAssign: (a: Asset) => void }) {
    const { toast, error, confirm } = useUi();
    const { data, loading, err, reload } = useFetch(() => api.get(`assets/${id}`), [id]);
    const [sub, setSub] = useState<'info' | 'history' | 'maintenance' | 'depr'>('info');
    const [mt, setMt] = useState(false);
    const [disp, setDisp] = useState(false);
    const a: Asset | undefined = data?.asset;
    const done = () => { reload(); onChanged(); };

    const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast('ok', ok); done(); } catch (e) { error(e); } };
    const giveBack = async () => {
        const r = await confirm({ title: 'Thu hồi tài sản về kho?', message: `${a!.name} sẽ được gỡ khỏi ${a!.room_name || a!.department_name || a!.custodian_name || 'nơi đặt hiện tại'}.`, confirmText: 'Thu hồi', input: { label: 'Ghi chú (không bắt buộc)' } });
        if (r.ok) act(() => api.post(`assets/${id}/return`, { note: r.text || undefined }), 'Đã thu hồi về kho');
    };
    const setStatus = async (status: string, title: string, danger = false) => {
        const r = await confirm({ title, message: `Tài sản: ${a!.code} · ${a!.name}`, confirmText: 'Xác nhận', danger, input: { label: 'Lý do / ghi chú', required: status !== 'in_use' } });
        if (r.ok) act(() => api.post(`assets/${id}/status`, { status, note: r.text || undefined }), 'Đã cập nhật trạng thái');
    };
    const remove = async () => {
        const r = await confirm({ title: 'Xóa tài sản?', message: 'Chỉ xóa được tài sản mới ghi tăng, chưa phát sinh khấu hao, bảo trì hay điều chuyển.', danger: true, confirmText: 'Xóa' });
        if (r.ok) { try { await api.del(`assets/${id}`); toast('ok', 'Đã xóa tài sản'); onChanged(); onClose(); } catch (e) { error(e); } }
    };

    const locked = a && ['liquidated'].includes(a.status);
    return (
        <Drawer title={a ? a.name : 'Hồ sơ tài sản'} sub={a ? `${a.code} · ${a.category_name}` : undefined} onClose={onClose}
                actions={a && !locked ? <>
                    <button className="as-btn as-btn-sm as-btn-primary" onClick={() => onAssign(a)} disabled={['lost', 'repair'].includes(a.status)}><Icon name="swap" size={14} />Cấp phát / điều chuyển</button>
                    <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => onEdit(a)}><Icon name="edit" size={14} />Sửa hồ sơ</button>
                    <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setMt(true)}><Icon name="wrench" size={14} />Tạo phiếu bảo trì</button>
                    {(a.room_id || a.department_id || a.custodian_name) && !['repair', 'lost'].includes(a.status) && <button className="as-btn as-btn-sm as-btn-ghost" onClick={giveBack}>Thu hồi về kho</button>}
                    {['in_use', 'in_stock'].includes(a.status) && <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setStatus('broken', 'Báo tài sản hỏng')}>Báo hỏng</button>}
                    {['in_use', 'in_stock', 'broken'].includes(a.status) && <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setStatus('lost', 'Báo mất / thất lạc', true)}>Báo mất</button>}
                    {a.status === 'lost' && <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setStatus('in_stock', 'Tìm lại được tài sản')}>Đã tìm lại</button>}
                    {a.status === 'broken' && <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setStatus('in_use', 'Đánh dấu dùng lại bình thường')}>Dùng lại được</button>}
                    {['broken', 'lost', 'in_stock', 'in_use'].includes(a.status) && <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setDisp(true)}><Icon name="tag" size={14} />Đề nghị thanh lý</button>}
                    <button className="as-btn as-btn-sm as-btn-ghost" onClick={remove}><Icon name="trash" size={14} />Xóa</button>
                </> : undefined}>
            {err ? <ErrorBox msg={err} retry={reload} /> : loading || !a ? <Loading rows={7} /> : (
                <>
                    <div style={{ display: 'flex', gap: '.5em', flexWrap: 'wrap', alignItems: 'center' }}>
                        <Badge tone={ASSET_STATUS[a.status]?.tone} dot>{ASSET_STATUS[a.status]?.label}</Badge>
                        <Badge tone={CONDITION[a.condition_state]?.tone}>Tình trạng: {CONDITION[a.condition_state]?.label}</Badge>
                        {daysFrom(a.warranty_until) !== null && <Badge tone={(daysFrom(a.warranty_until) as number) < 0 ? 'mute' : (daysFrom(a.warranty_until) as number) <= 30 ? 'warn' : 'ok'}>{(daysFrom(a.warranty_until) as number) < 0 ? 'Hết bảo hành' : `Bảo hành còn ${daysFrom(a.warranty_until)} ngày`}</Badge>}
                    </div>
                    <div className="as-money-box">
                        <div><small>Nguyên giá</small><b>{vnd(a.purchase_cost)}</b></div>
                        <div><small>Đã khấu hao</small><b>{vnd(a.accumulated_depr)}</b></div>
                        <div><small>Giá trị còn lại</small><b>{vnd(a.book_value)}</b></div>
                    </div>
                    <div className="as-seg">{([['info', 'Thông tin'], ['history', 'Lịch sử'], ['maintenance', 'Bảo trì'], ['depr', 'Khấu hao']] as const).map(([k, l]) => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}</button>)}</div>

                    {sub === 'info' && (
                        <>
                            <div className="as-dl">
                                <div><small>Nơi đặt</small><b>{a.room_name ? `${a.room_name}${a.room_building ? ' · ' + a.room_building : ''}` : '—'}</b></div>
                                <div><small>Tổ bộ môn</small><b>{a.department_name || '—'}</b></div>
                                <div><small>Người quản lý</small><b>{a.custodian_name || '—'}</b></div>
                                <div><small>Nhà cung cấp</small><b>{a.supplier_name || '—'}</b></div>
                                <div><small>Hãng / Model</small><b>{[a.brand, a.model].filter(Boolean).join(' · ') || '—'}</b></div>
                                <div><small>Số serial</small><b>{a.serial_no || '—'}</b></div>
                                <div><small>Xuất xứ</small><b>{a.origin || '—'}</b></div>
                                <div><small>Ngày mua</small><b>{dmy(a.purchase_date)}</b></div>
                                <div><small>Nguồn kinh phí</small><b>{FUNDING[a.funding_source] || a.funding_source}</b></div>
                                <div><small>Số chứng từ</small><b>{a.voucher_no || '—'}</b></div>
                                <div><small>Hết bảo hành</small><b>{dmy(a.warranty_until)}</b></div>
                                <div><small>Khấu hao</small><b>{a.useful_life_months} tháng · {vnd(a.monthly_depr)}/tháng</b></div>
                            </div>
                            {a.note && <div className="as-note"><Icon name="info" size={18} /><span>{a.note}</span></div>}
                            {data.disposals.length > 0 && <div><h4 className="as-sec-title">Hồ sơ thanh lý</h4>{data.disposals.map((x: any) => <div key={x.id} className="as-chip" style={{ marginRight: '.4em' }}><b>{x.code}</b> {x.status}</div>)}</div>}
                        </>
                    )}
                    {sub === 'history' && (data.movements.length === 0 ? <Empty icon="swap" title="Chưa có biến động" /> : (
                        <ul className="as-tl">{data.movements.map((m: any) => (
                            <li key={m.id}><Badge tone={MOVE_KIND[m.kind]?.tone}>{MOVE_KIND[m.kind]?.label || m.kind}</Badge> <b>{dmy(m.moved_at)}</b>
                                <small>{[m.from_room && `Từ phòng ${m.from_room}`, m.to_room && `đến phòng ${m.to_room}`, m.from_custodian && `từ ${m.from_custodian}`, m.to_custodian && `giao ${m.to_custodian}`].filter(Boolean).join(' · ')}</small>
                                {(m.note || m.doc_no) && <small>{[m.note, m.doc_no && `Biên bản: ${m.doc_no}`].filter(Boolean).join(' · ')}</small>}
                                <small>Người thực hiện: {m.actor || '—'}</small></li>
                        ))}</ul>
                    ))}
                    {sub === 'maintenance' && (data.maintenance.length === 0 ? <Empty icon="wrench" title="Chưa có bảo trì, sửa chữa" /> : (
                        <div className="as-tablewrap"><table className="as-table"><thead><tr><th>Phiếu</th><th>Nội dung</th><th>Trạng thái</th><th className="r">Chi phí</th></tr></thead><tbody>
                        {data.maintenance.map((m: any) => <tr key={m.id}><td><span className="as-code">{m.code}</span></td><td><div className="as-cell-main"><b>{m.title}</b><small>{MT_KIND[m.kind]?.label} · {dmy(m.scheduled_date)}</small></div></td><td><Badge tone={MT_STATUS[m.status]?.tone}>{MT_STATUS[m.status]?.label}</Badge></td><td className="r">{vnd(m.cost)}</td></tr>)}
                        </tbody></table></div>
                    ))}
                    {sub === 'depr' && (data.depreciation.length === 0 ? <Empty icon="trend" title="Chưa trích khấu hao">Vào mục Khấu hao để chạy kỳ khấu hao hàng tháng.</Empty> : (
                        <div className="as-tablewrap"><table className="as-table"><thead><tr><th>Kỳ</th><th className="r">Khấu hao</th><th className="r">Lũy kế</th><th className="r">Còn lại</th></tr></thead><tbody>
                        {data.depreciation.map((x: any) => <tr key={x.id}><td>{x.period}</td><td className="r">{vnd(x.amount)}</td><td className="r">{vnd(x.accumulated)}</td><td className="r">{vnd(x.book_value)}</td></tr>)}
                        </tbody></table></div>
                    ))}
                    <small className="as-muted">Ghi tăng bởi {a.created_by || '—'}. {dmyHm(data.logs[data.logs.length - 1]?.created_at)}</small>
                </>
            )}
            {mt && a && <MaintenanceForm initialAsset={a} onClose={() => setMt(false)} onSaved={() => { setMt(false); done(); }} />}
            {disp && a && <DisposalForm initialAsset={a} onClose={() => setDisp(false)} onSaved={() => { setDisp(false); done(); }} />}
        </Drawer>
    );
}