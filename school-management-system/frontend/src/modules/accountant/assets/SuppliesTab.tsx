'use client';

import { useState } from 'react';
import { api } from './api';
import { DOC_KIND, DOC_STATUS, dmy, num, today, vnd, vndShort } from './format';
import type { Meta, TabProps } from './types';
import { Badge, Drawer, Empty, ErrorBox, Field, Icon, Kpi, Loading, Modal, MoneyInput, Progress, SearchBox, Seg, Select, useFetch, useUi } from './ui';

export default function SuppliesTab({ meta, version, bump, preset }: TabProps) {
    const [sub, setSub] = useState<'items' | 'docs'>(preset?.sub === 'docs' ? 'docs' : 'items');
    return (
        <>
            <div className="as-toolbar">
                <Seg value={sub} onChange={setSub} options={[{ value: 'items', label: 'Danh mục & tồn kho' }, { value: 'docs', label: 'Phiếu nhập - xuất - điều chỉnh' }]} />
            </div>
            {sub === 'items' ? <Items meta={meta} version={version} bump={bump} preset={preset} /> : <Docs meta={meta} version={version} bump={bump} />}
        </>
    );
}

/* ===================== DANH MỤC VẬT TƯ ===================== */
function Items({ meta, version, bump, preset }: { meta: Meta; version: number; bump: () => void; preset?: Record<string, any> }) {
    const { toast, error, confirm } = useUi();
    const [f, setF] = useState({ q: '', category_id: '', stock: preset?.stock || '' });
    const [form, setForm] = useState<any | 'new' | null>(null);
    const [card, setCard] = useState<number | null>(null);
    const [doc, setDoc] = useState<{ kind: 'in' | 'out'; supply_id: number } | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get('supplies', f), [JSON.stringify(f), version]);
    const refresh = () => { reload(); bump(); };
    const rows: any[] = data?.items || [];

    const remove = async (s: any) => {
        const c = await confirm({ title: 'Xóa vật tư?', message: s.name, danger: true, confirmText: 'Xóa' });
        if (c.ok) { try { await api.del(`supplies/${s.id}`); toast('ok', 'Đã xóa vật tư'); refresh(); } catch (e) { error(e); } }
    };

    return (
        <>
            <div className="as-grid as-g4">
                <Kpi icon="layers" tone="violet" label="Giá trị tồn kho" value={data ? vndShort(data.total_value) : '—'} sub={`${rows.length} loại vật tư`} />
                <Kpi icon="alert" tone={data?.low ? 'warn' : 'ok'} label="Sắp hết hàng" value={data?.low ?? '—'} sub="Dưới mức tồn tối thiểu" onClick={() => setF({ ...f, stock: 'low' })} />
                <Kpi icon="close" tone={data?.out ? 'bad' : 'ok'} label="Đã hết hàng" value={data?.out ?? '—'} onClick={() => setF({ ...f, stock: 'out' })} />
            </div>
            <div className="as-toolbar">
                <SearchBox value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Tìm vật tư theo mã, tên…" />
                <Select value={f.category_id} onChange={(category_id) => setF({ ...f, category_id })} placeholder="Mọi loại" options={meta.categories.filter((c) => c.kind === 'supply').map((c) => ({ value: c.id, label: c.name }))} />
                <Select value={f.stock} onChange={(stock) => setF({ ...f, stock })} placeholder="Mọi mức tồn" options={[{ value: 'low', label: 'Sắp hết' }, { value: 'out', label: 'Đã hết' }]} />
                <span className="grow" />
                <button className="as-btn as-btn-ghost" onClick={async () => { try { await api.download('export/supplies'); toast('ok', 'Đã xuất tồn kho'); } catch (e) { error(e); } }}><Icon name="download" size={16} />Xuất CSV</button>
                <button className="as-btn as-btn-primary" onClick={() => setForm('new')}><Icon name="plus" size={16} />Thêm vật tư</button>
            </div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {rows.length === 0 ? <Empty icon="layers" title="Chưa có vật tư phù hợp">Thêm vật tư (giấy, bút, phấn, hóa chất…) rồi lập phiếu nhập kho để bắt đầu theo dõi tồn.</Empty> : (
                        <table className="as-table">
                            <thead><tr><th>Mã</th><th>Vật tư</th><th>Vị trí</th><th style={{ width: '14em' }}>Tồn kho</th><th className="r">Đơn giá BQ</th><th className="r">Giá trị tồn</th><th /></tr></thead>
                            <tbody>
                            {rows.map((s) => (
                                <tr key={s.id}>
                                    <td><span className="as-code">{s.code}</span></td>
                                    <td><div className="as-cell-main"><b>{s.name}</b><small>{s.category_name || '—'}</small></div></td>
                                    <td>{s.location || '—'}</td>
                                    <td>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '.25em' }}><b>{num(s.stock_qty)} {s.unit}</b>{s.level === 'out' ? <Badge tone="bad">Hết hàng</Badge> : s.level === 'low' ? <Badge tone="warn">Sắp hết</Badge> : null}</div>
                                        <Progress value={s.min_stock > 0 ? (s.stock_qty / (s.min_stock * 3)) * 100 : 100} tone={s.level === 'out' ? 'bad' : s.level === 'low' ? 'warn' : 'ok'} />
                                        <small className="as-muted">Tối thiểu {num(s.min_stock)}</small>
                                    </td>
                                    <td className="r">{vnd(s.avg_cost)}</td><td className="r">{vnd(s.stock_value)}</td>
                                    <td className="act">
                                        <button className="as-btn as-btn-sm as-btn-soft" onClick={() => setDoc({ kind: 'in', supply_id: s.id })}>Nhập</button>{' '}
                                        <button className="as-btn as-btn-sm as-btn-ghost" disabled={s.stock_qty <= 0} onClick={() => setDoc({ kind: 'out', supply_id: s.id })}>Xuất</button>
                                        <button className="as-icon-btn" title="Thẻ kho" onClick={() => setCard(s.id)}><Icon name="eye" size={16} /></button>
                                        <button className="as-icon-btn" title="Sửa" onClick={() => setForm(s)}><Icon name="edit" size={16} /></button>
                                        <button className="as-icon-btn danger" title="Xóa" onClick={() => remove(s)}><Icon name="trash" size={16} /></button>
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {form && <SupplyForm meta={meta} item={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
            {card !== null && <StockCard id={card} onClose={() => setCard(null)} />}
            {doc && <DocForm meta={meta} initial={doc} onClose={() => setDoc(null)} onSaved={() => { setDoc(null); refresh(); }} />}
        </>
    );
}

function SupplyForm({ meta, item, onClose, onSaved }: { meta: Meta; item: any | null; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>(item ? { ...item, category_id: item.category_id || '' } : { code: '', name: '', category_id: '', unit: 'cái', min_stock: 0, location: '', note: '', is_active: true });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        if (!d.code.trim() || !d.name.trim()) return toast('warn', 'Thiếu thông tin', 'Hãy nhập mã và tên vật tư.');
        setBusy(true);
        try {
            const body = { code: d.code.trim(), name: d.name, category_id: d.category_id || null, unit: d.unit, min_stock: Number(d.min_stock) || 0, location: d.location || null, note: d.note || null, is_active: !!d.is_active };
            if (item) await api.put(`supplies/${item.id}`, body); else await api.post('supplies', body);
            toast('ok', item ? 'Đã cập nhật vật tư' : 'Đã thêm vật tư', d.name);
            onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal title={item ? 'Sửa vật tư' : 'Thêm vật tư'} sub="Tồn kho chỉ thay đổi qua phiếu nhập, xuất, điều chỉnh để luôn truy vết được." onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Lưu</button></>}>
            <div className="as-form">
                <Field label="Mã vật tư" req><input className="as-input" value={d.code} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="VD: VPP-GIAYA4" /></Field>
                <Field label="Đơn vị tính" req><input className="as-input" value={d.unit} onChange={(e) => set('unit', e.target.value)} /></Field>
                <Field label="Tên vật tư" req wide><input className="as-input" value={d.name} onChange={(e) => set('name', e.target.value)} /></Field>
                <Field label="Loại"><Select value={d.category_id} onChange={(v) => set('category_id', v ? Number(v) : '')} placeholder="— Chọn loại —" options={meta.categories.filter((c) => c.kind === 'supply').map((c) => ({ value: c.id, label: c.name }))} /></Field>
                <Field label="Tồn tối thiểu" hint="Dưới mức này hệ thống cảnh báo sắp hết."><input type="number" min={0} step="any" className="as-input" value={d.min_stock} onChange={(e) => set('min_stock', e.target.value)} /></Field>
                <Field label="Vị trí kho"><input className="as-input" value={d.location || ''} onChange={(e) => set('location', e.target.value)} /></Field>
                <Field label="Ghi chú"><input className="as-input" value={d.note || ''} onChange={(e) => set('note', e.target.value)} /></Field>
                {item && <label className="as-field as-field-wide" style={{ flexDirection: 'row', alignItems: 'center', gap: '.6em' }}><input type="checkbox" checked={!!d.is_active} onChange={(e) => set('is_active', e.target.checked)} /><span>Đang sử dụng</span></label>}
            </div>
        </Modal>
    );
}

function StockCard({ id, onClose }: { id: number; onClose: () => void }) {
    const { data, loading, err, reload } = useFetch(() => api.get(`supplies/${id}/card`), [id]);
    return (
        <Drawer title={data ? `Thẻ kho · ${data.supply.name}` : 'Thẻ kho'} sub={data ? `${data.supply.code} · tồn ${num(data.supply.stock_qty)} ${data.supply.unit}` : undefined} onClose={onClose}>
            {err ? <ErrorBox msg={err} retry={reload} /> : loading || !data ? <Loading /> : data.rows.length === 0 ? <Empty icon="file" title="Chưa có phát sinh" /> : (
                <div className="as-tablewrap"><table className="as-table"><thead><tr><th>Ngày</th><th>Phiếu</th><th className="r">Trước</th><th className="r">SL</th><th className="r">Đơn giá</th></tr></thead><tbody>
                {data.rows.map((r: any, i: number) => (
                    <tr key={i}><td>{dmy(r.doc_date)}</td><td><span className="as-code">{r.doc_no}</span><small className="as-muted" style={{ display: 'block' }}>{r.receiver_name || r.reason || ''}</small></td>
                        <td className="r">{num(r.qty_before)}</td><td className="r"><b style={{ color: r.kind === 'out' ? 'var(--as-bad)' : r.kind === 'in' ? 'var(--as-ok)' : 'inherit' }}>{r.kind === 'out' ? '−' : r.kind === 'in' ? '+' : '='}{num(r.qty)}</b></td><td className="r">{vnd(r.unit_price)}</td></tr>
                ))}
                </tbody></table></div>
            )}
        </Drawer>
    );
}

/* ===================== PHIẾU KHO ===================== */
function Docs({ meta, version, bump }: { meta: Meta; version: number; bump: () => void }) {
    const { toast, error, confirm } = useUi();
    const [f, setF] = useState({ q: '', kind: '', status: '' });
    const [form, setForm] = useState<any | 'new' | null>(null);
    const [view, setView] = useState<any | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get<any[]>('stock-docs', f), [JSON.stringify(f), version]);
    const refresh = () => { reload(); bump(); };
    const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast('ok', ok); refresh(); } catch (e) { error(e); } };
    const open = async (d: any, edit = false) => { try { const r = await api.get(`stock-docs/${d.id}`); edit ? setForm(r) : setView(r); } catch (e) { error(e); } };
    const post = async (d: any) => {
        const c = await confirm({ title: `Ghi sổ phiếu ${d.doc_no}?`, message: 'Sau khi ghi sổ, tồn kho được cập nhật và phiếu không sửa được nữa (chỉ hủy để đảo sổ).', confirmText: 'Ghi sổ' });
        if (c.ok) act(() => api.post(`stock-docs/${d.id}/post`), 'Đã ghi sổ ' + d.doc_no);
    };
    const cancel = async (d: any) => {
        const c = await confirm({ title: `Hủy phiếu ${d.doc_no}?`, message: d.status === 'posted' ? 'Tồn kho sẽ được đảo ngược về trước khi ghi sổ.' : undefined, danger: true, confirmText: 'Hủy phiếu', input: { label: 'Lý do hủy', required: true } });
        if (c.ok) act(() => api.post(`stock-docs/${d.id}/cancel`, { reason: c.text }), 'Đã hủy ' + d.doc_no);
    };
    const remove = async (d: any) => { const c = await confirm({ title: `Xóa phiếu nháp ${d.doc_no}?`, danger: true, confirmText: 'Xóa' }); if (c.ok) act(() => api.del(`stock-docs/${d.id}`), 'Đã xóa phiếu nháp'); };
    const rows = data || [];

    return (
        <>
            <div className="as-toolbar">
                <SearchBox value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Tìm số phiếu, người nhận, lý do…" />
                <Select value={f.kind} onChange={(kind) => setF({ ...f, kind })} placeholder="Mọi loại phiếu" options={Object.entries(DOC_KIND).map(([k, v]) => ({ value: k, label: v.label }))} />
                <Select value={f.status} onChange={(status) => setF({ ...f, status })} placeholder="Mọi trạng thái" options={Object.entries(DOC_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
                <span className="grow" />
                <button className="as-btn as-btn-primary" onClick={() => setForm('new')}><Icon name="plus" size={16} />Lập phiếu</button>
            </div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {rows.length === 0 ? <Empty icon="file" title="Chưa có phiếu kho" /> : (
                        <table className="as-table">
                            <thead><tr><th>Số phiếu</th><th>Loại</th><th>Ngày</th><th>Đối tượng</th><th className="r">Giá trị</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {rows.map((d) => (
                                <tr key={d.id} className="click" onClick={() => open(d)}>
                                    <td><span className="as-code">{d.doc_no}</span></td>
                                    <td><Badge tone={DOC_KIND[d.kind]?.tone}>{DOC_KIND[d.kind]?.label}</Badge></td><td>{dmy(d.doc_date)}</td>
                                    <td><div className="as-cell-main"><b>{d.kind === 'in' ? d.supplier_name || 'Nhập không rõ NCC' : d.department_name || d.room_name || d.receiver_name || '—'}</b><small>{d.line_count} mặt hàng{d.reason ? ` · ${d.reason}` : ''}</small></div></td>
                                    <td className="r">{vnd(d.total_amount)}</td>
                                    <td><Badge tone={DOC_STATUS[d.status]?.tone} dot>{DOC_STATUS[d.status]?.label}</Badge></td>
                                    <td className="act" onClick={(e) => e.stopPropagation()}>
                                        {d.status === 'draft' && <><button className="as-btn as-btn-sm as-btn-primary" onClick={() => post(d)}><Icon name="check" size={14} />Ghi sổ</button><button className="as-icon-btn" title="Sửa" onClick={() => open(d, true)}><Icon name="edit" size={16} /></button><button className="as-icon-btn danger" title="Xóa" onClick={() => remove(d)}><Icon name="trash" size={16} /></button></>}
                                        {d.status === 'posted' && <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => cancel(d)}><Icon name="undo" size={14} />Hủy / đảo sổ</button>}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {form && <DocForm meta={meta} data={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
            {view && (
                <Modal wide title={`${view.doc.doc_no} · ${DOC_KIND[view.doc.kind]?.label}`} sub={`${dmy(view.doc.doc_date)} · ${DOC_STATUS[view.doc.status]?.label} · ${vnd(view.doc.total_amount)}`} onClose={() => setView(null)} footer={<button className="as-btn as-btn-ghost" onClick={() => setView(null)}>Đóng</button>}>
                    <div className="as-dl" style={{ marginBottom: '1em' }}>
                        <div><small>Người nhận</small><b>{view.doc.receiver_name || '—'}</b></div><div><small>Chứng từ</small><b>{view.doc.voucher_no || '—'}</b></div>
                        <div><small>Lý do</small><b>{view.doc.reason || '—'}</b></div><div><small>Ghi sổ bởi</small><b>{view.doc.posted_by || '—'}</b></div>
                    </div>
                    <div className="as-tablewrap"><table className="as-table"><thead><tr><th>Vật tư</th><th className="r">{view.doc.kind === 'adjust' ? 'Số kiểm đếm' : 'Số lượng'}</th><th className="r">Đơn giá</th><th className="r">Thành tiền</th></tr></thead><tbody>
                    {view.lines.map((l: any) => <tr key={l.id}><td><div className="as-cell-main"><b>{l.name}</b><small>{l.code}</small></div></td><td className="r">{num(l.qty)} {l.unit}</td><td className="r">{vnd(l.unit_price)}</td><td className="r">{vnd(l.amount)}</td></tr>)}
                    </tbody></table></div>
                </Modal>
            )}
        </>
    );
}

function DocForm({ meta, data, initial, onClose, onSaved }: { meta: Meta; data?: any | null; initial?: { kind: 'in' | 'out'; supply_id: number }; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const supplies = useFetch(() => api.get('supplies'), []);
    const list: any[] = supplies.data?.items?.filter((s: any) => s.is_active) || [];
    const [d, setD] = useState<any>(data ? { ...data.doc, supplier_id: data.doc.supplier_id || '', department_id: data.doc.department_id || '', room_id: data.doc.room_id || '' }
        : { kind: initial?.kind || 'in', doc_date: today(), supplier_id: '', department_id: '', room_id: '', receiver_name: '', reason: '', voucher_no: '' });
    const [lines, setLines] = useState<any[]>(data ? data.lines.map((l: any) => ({ supply_id: l.supply_id, qty: Number(l.qty), unit_price: Number(l.unit_price) })) : [{ supply_id: initial?.supply_id || '', qty: initial ? 1 : 0, unit_price: 0 }]);
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const setL = (i: number, k: string, v: any) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
    const sp = (id: any) => list.find((s) => s.id === Number(id));
    const total = d.kind === 'in' ? lines.reduce((s, l) => s + Math.round(Number(l.qty || 0) * Number(l.unit_price || 0)), 0) : 0;
    const locked = !!data;

    const save = async () => {
        if (lines.some((l) => !l.supply_id)) return toast('warn', 'Chưa đủ thông tin', 'Mỗi dòng cần chọn vật tư.');
        if (d.kind === 'out' && !d.department_id && !d.room_id && !d.receiver_name?.trim()) return toast('warn', 'Thiếu nơi nhận', 'Phiếu xuất cần tổ bộ môn, phòng hoặc người nhận.');
        setBusy(true);
        try {
            const body = { kind: d.kind, doc_date: d.doc_date, supplier_id: d.kind === 'in' ? d.supplier_id || null : null, department_id: d.department_id || null, room_id: d.room_id || null,
                receiver_name: d.receiver_name || null, reason: d.reason || null, voucher_no: d.voucher_no || null,
                lines: lines.map((l) => ({ supply_id: Number(l.supply_id), qty: Number(l.qty), unit_price: d.kind === 'in' ? Number(l.unit_price) || 0 : 0 })) };
            if (data) await api.put(`stock-docs/${data.doc.id}`, body); else await api.post('stock-docs', body);
            toast('ok', 'Đã lưu phiếu nháp', 'Bấm “Ghi sổ” để cập nhật tồn kho.');
            onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };

    return (
        <Modal wide title={data ? `Sửa phiếu ${data.doc.doc_no}` : 'Lập phiếu kho'} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Lưu nháp</button></>}>
            <div className="as-form">
                <Field label="Loại phiếu"><Select value={d.kind} disabled={locked} onChange={(v) => { set('kind', v); setLines([{ supply_id: '', qty: 0, unit_price: 0 }]); }} options={Object.entries(DOC_KIND).map(([k, v]) => ({ value: k, label: v.label }))} /></Field>
                <Field label="Ngày lập"><input type="date" className="as-input" value={d.doc_date} onChange={(e) => set('doc_date', e.target.value)} /></Field>
                {d.kind === 'in' && <Field label="Nhà cung cấp"><Select value={d.supplier_id} onChange={(v) => set('supplier_id', v ? Number(v) : '')} placeholder="— Chọn NCC —" options={meta.suppliers.map((s) => ({ value: s.id, label: s.name }))} /></Field>}
                {d.kind === 'out' && <>
                    <Field label="Tổ bộ môn nhận"><Select value={d.department_id} onChange={(v) => set('department_id', v ? Number(v) : '')} placeholder="— Chọn tổ —" options={meta.departments.map((x) => ({ value: x.id, label: x.name }))} /></Field>
                    <Field label="Phòng nhận"><Select value={d.room_id} onChange={(v) => set('room_id', v ? Number(v) : '')} placeholder="— Chọn phòng —" options={meta.rooms.map((r) => ({ value: r.id, label: r.name }))} /></Field>
                    <Field label="Người nhận"><input className="as-input" value={d.receiver_name || ''} onChange={(e) => set('receiver_name', e.target.value)} /></Field>
                </>}
                <Field label="Số chứng từ (hóa đơn / phiếu chi)"><input className="as-input" value={d.voucher_no || ''} onChange={(e) => set('voucher_no', e.target.value)} /></Field>
                <Field label="Lý do, diễn giải" wide><input className="as-input" value={d.reason || ''} onChange={(e) => set('reason', e.target.value)} /></Field>
                <div className="as-form-sec">{d.kind === 'adjust' ? 'Số lượng kiểm đếm thực tế (thay thế tồn hiện tại)' : 'Danh sách vật tư'}</div>
                <div className="as-lines">
                    {lines.map((l, i) => {
                        const s = sp(l.supply_id);
                        return (
                            <div key={i} className="as-line" style={d.kind !== 'in' ? { gridTemplateColumns: 'minmax(0,2.4fr) 7em auto' } : undefined}>
                                <Select value={l.supply_id} onChange={(v) => setL(i, 'supply_id', v ? Number(v) : '')} placeholder="— Chọn vật tư —" options={list.map((x) => ({ value: x.id, label: `${x.name} (tồn ${num(x.stock_qty)} ${x.unit})` }))} />
                                <input className="as-input" type="number" min={0} step="any" value={l.qty} onChange={(e) => setL(i, 'qty', e.target.value)} title={s ? `Đơn vị: ${s.unit}` : ''} />
                                {d.kind === 'in' && <MoneyInput value={l.unit_price} onChange={(n) => setL(i, 'unit_price', n)} placeholder="Đơn giá" />}
                                {d.kind === 'in' && <span className="as-muted" style={{ fontSize: '.85em' }}>{s?.unit}</span>}
                                <button className="as-icon-btn danger" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Xóa dòng"><Icon name="trash" size={16} /></button>
                            </div>
                        );
                    })}
                    <div><button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setLines((ls) => [...ls, { supply_id: '', qty: 0, unit_price: 0 }])}><Icon name="plus" size={14} />Thêm dòng</button></div>
                </div>
                {d.kind === 'in' && <div className="as-total as-field-wide"><span>Tổng giá trị nhập</span><span>{vnd(total)}</span></div>}
                {d.kind === 'out' && <div className="as-note as-field-wide"><Icon name="info" size={18} /><span>Đơn giá xuất tự tính theo giá bình quân gia quyền khi ghi sổ. Hệ thống chặn xuất quá tồn.</span></div>}
            </div>
        </Modal>
    );
}