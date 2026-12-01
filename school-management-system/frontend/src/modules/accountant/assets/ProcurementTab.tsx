'use client';

import { useState } from 'react';
import { api } from './api';
import { DISP_STATUS, REQ_STATUS, dmy, num, today, vnd } from './format';
import { AssetPicker } from './pickers';
import type { Asset, Meta, TabProps } from './types';
import { Badge, Empty, ErrorBox, Field, Icon, Kpi, Loading, Modal, MoneyInput, SearchBox, Seg, Select, useFetch, useUi } from './ui';

export default function ProcurementTab({ meta, version, bump, preset }: TabProps) {
    const [sub, setSub] = useState<'requests' | 'disposals'>(preset?.sub === 'disposals' ? 'disposals' : 'requests');
    return (
        <>
            <div className="as-toolbar">
                <Seg value={sub} onChange={setSub} options={[{ value: 'requests', label: 'Đề xuất mua sắm' }, { value: 'disposals', label: 'Thanh lý tài sản' }]} />
                <span className="as-step">Quy trình: <b>Lập</b> → <b>Trình BGH</b> → <b>BGH duyệt</b> → <b>{sub === 'requests' ? 'Mua sắm & nhập sổ' : 'Ghi giảm tài sản'}</b></span>
            </div>
            {sub === 'requests' ? <Requests meta={meta} version={version} bump={bump} /> : <Disposals version={version} bump={bump} />}
        </>
    );
}

/* ===================== ĐỀ XUẤT MUA SẮM ===================== */
function Requests({ meta, version, bump }: { meta: Meta; version: number; bump: () => void }) {
    const { toast, error, confirm } = useUi();
    const [f, setF] = useState({ q: '', status: '' });
    const [form, setForm] = useState<any | 'new' | null>(null);
    const [view, setView] = useState<any | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get<any[]>('requests', f), [JSON.stringify(f), version]);
    const refresh = () => { reload(); bump(); };
    const act = async (fn: () => Promise<any>, ok: string) => { try { const r = await fn(); toast('ok', ok); refresh(); return r; } catch (e) { error(e); } };

    const submit = async (r: any) => {
        const c = await confirm({ title: 'Trình Ban Giám hiệu phê duyệt?', message: <>Đề xuất <b>{r.code}</b> với tổng dự toán <b>{vnd(r.total_amount)}</b> sẽ chuyển sang Trung tâm phê duyệt. Sau khi trình sẽ không sửa được nữa.</>, confirmText: 'Trình duyệt' });
        if (c.ok) act(() => api.post(`requests/${r.id}/submit`), 'Đã trình BGH, thông báo đã được gửi.');
    };
    const purchased = async (r: any) => {
        const c = await confirm({ title: 'Ghi nhận đã mua sắm', message: `Đề xuất ${r.code} đã được duyệt. Nhập số chứng từ chi (phiếu chi / hóa đơn).`, input: { label: 'Số chứng từ', required: true }, confirmText: 'Ghi nhận' });
        if (c.ok) act(() => api.post(`requests/${r.id}/purchased`, { voucher_no: c.text }), 'Đã ghi nhận mua sắm.');
    };
    const cancel = async (r: any) => { const c = await confirm({ title: 'Hủy đề xuất ' + r.code + '?', danger: true, confirmText: 'Hủy đề xuất' }); if (c.ok) act(() => api.post(`requests/${r.id}/cancel`), 'Đã hủy đề xuất'); };
    const remove = async (r: any) => { const c = await confirm({ title: 'Xóa đề xuất ' + r.code + '?', danger: true, confirmText: 'Xóa' }); if (c.ok) act(() => api.del(`requests/${r.id}`), 'Đã xóa đề xuất'); };
    const edit = async (r: any) => { try { setForm(await api.get(`requests/${r.id}`)); } catch (e) { error(e); } };
    const open = async (r: any) => { try { setView(await api.get(`requests/${r.id}`)); } catch (e) { error(e); } };
    const rows = data || [];

    return (
        <>
            <div className="as-grid as-g4">
                <Kpi icon="clipboard" tone="mute" label="Nháp" value={rows.filter((r) => r.status === 'draft').length} />
                <Kpi icon="send" tone="warn" label="Chờ BGH duyệt" value={rows.filter((r) => r.status === 'submitted').length} />
                <Kpi icon="check" tone="ok" label="Đã duyệt, chờ mua" value={rows.filter((r) => r.status === 'approved').length} />
                <Kpi icon="cart" tone="brand" label="Tổng dự toán đã duyệt" value={vnd(rows.filter((r) => ['approved', 'purchased'].includes(r.status)).reduce((s, r) => s + Number(r.total_amount), 0))} />
            </div>
            <div className="as-toolbar">
                <SearchBox value={f.q} onChange={(q) => setF({ ...f, q })} placeholder="Tìm đề xuất, người đề xuất…" />
                <Select value={f.status} onChange={(status) => setF({ ...f, status })} placeholder="Mọi trạng thái" options={Object.entries(REQ_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
                <span className="grow" />
                <button className="as-btn as-btn-primary" onClick={() => setForm('new')}><Icon name="plus" size={16} />Lập đề xuất</button>
            </div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {rows.length === 0 ? <Empty icon="cart" title="Chưa có đề xuất mua sắm">Tổ bộ môn cần thiết bị, vật tư: lập đề xuất và trình Ban Giám hiệu duyệt ngay tại đây.</Empty> : (
                        <table className="as-table">
                            <thead><tr><th>Mã</th><th>Đề xuất</th><th>Tổ / Người đề xuất</th><th className="r">Dự toán</th><th>Cần trước</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {rows.map((r) => (
                                <tr key={r.id} className="click" onClick={() => open(r)}>
                                    <td><span className="as-code">{r.code}</span></td>
                                    <td><div className="as-cell-main"><b>{r.title}</b><small>{r.line_count} hạng mục{r.approval_code ? ` · Hồ sơ duyệt ${r.approval_code}` : ''}</small></div></td>
                                    <td><div className="as-cell-main"><b>{r.department_name || '—'}</b><small>{r.requester_name}</small></div></td>
                                    <td className="r">{vnd(r.total_amount)}</td><td>{dmy(r.needed_date)}</td>
                                    <td><Badge tone={REQ_STATUS[r.status]?.tone} dot>{REQ_STATUS[r.status]?.label}</Badge>{r.status === 'rejected' && r.decision_note && <small className="as-muted" style={{ display: 'block' }}>{r.decision_note}</small>}</td>
                                    <td className="act" onClick={(e) => e.stopPropagation()}>
                                        {r.status === 'draft' && <><button className="as-btn as-btn-sm as-btn-primary" onClick={() => submit(r)}><Icon name="send" size={14} />Trình BGH</button> <button className="as-icon-btn" title="Sửa" onClick={() => edit(r)}><Icon name="edit" size={16} /></button><button className="as-icon-btn danger" title="Xóa" onClick={() => remove(r)}><Icon name="trash" size={16} /></button></>}
                                        {r.status === 'submitted' && <button className="as-btn as-btn-sm as-btn-ghost" onClick={() => cancel(r)}>Thu hồi / hủy</button>}
                                        {r.status === 'approved' && <button className="as-btn as-btn-sm as-btn-primary" onClick={() => purchased(r)}><Icon name="check" size={14} />Đã mua</button>}
                                        {['rejected', 'cancelled'].includes(r.status) && <button className="as-icon-btn danger" title="Xóa" onClick={() => remove(r)}><Icon name="trash" size={16} /></button>}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {form && <RequestForm meta={meta} data={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
            {view && (
                <Modal title={`${view.request.code} · ${view.request.title}`} sub={`${REQ_STATUS[view.request.status]?.label} · ${vnd(view.request.total_amount)}`} onClose={() => setView(null)} wide
                       footer={<button className="as-btn as-btn-ghost" onClick={() => setView(null)}>Đóng</button>}>
                    {view.request.reason && <div className="as-note" style={{ marginBottom: '1em' }}><Icon name="info" size={18} /><span>{view.request.reason}</span></div>}
                    <div className="as-tablewrap"><table className="as-table"><thead><tr><th>Hạng mục</th><th>Loại</th><th className="r">SL</th><th className="r">Đơn giá dự kiến</th><th className="r">Thành tiền</th></tr></thead><tbody>
                    {view.lines.map((l: any) => <tr key={l.id}><td><div className="as-cell-main"><b>{l.item_name}</b><small>{l.note}</small></div></td><td>{l.category_name || '—'}</td><td className="r">{num(l.qty)} {l.unit}</td><td className="r">{vnd(l.est_price)}</td><td className="r">{vnd(l.qty * l.est_price)}</td></tr>)}
                    </tbody></table></div>
                    {view.request.voucher_no && <p className="as-muted">Chứng từ chi: <b>{view.request.voucher_no}</b></p>}
                    {view.request.decision_note && <p className="as-muted">Ý kiến BGH: <b>{view.request.decision_note}</b></p>}
                </Modal>
            )}
        </>
    );
}

function RequestForm({ meta, data, onClose, onSaved }: { meta: Meta; data: any | null; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>(data ? { ...data.request, needed_date: data.request.needed_date || '', department_id: data.request.department_id || '' } : { title: '', department_id: '', requester_name: '', reason: '', needed_date: '' });
    const [lines, setLines] = useState<any[]>(data ? data.lines.map((l: any) => ({ ...l, category_id: l.category_id || '' })) : [{ item_name: '', category_id: '', qty: 1, unit: 'cái', est_price: 0 }]);
    const [busy, setBusy] = useState(false);
    const total = lines.reduce((s, l) => s + Math.round(Number(l.qty || 0) * Number(l.est_price || 0)), 0);
    const setL = (i: number, k: string, v: any) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));

    const save = async () => {
        if (!d.title.trim()) return toast('warn', 'Thiếu thông tin', 'Hãy nhập tiêu đề đề xuất.');
        if (lines.some((l) => !l.item_name.trim() || !(Number(l.qty) > 0))) return toast('warn', 'Hạng mục chưa đầy đủ', 'Mỗi hạng mục cần có tên và số lượng lớn hơn 0.');
        setBusy(true);
        try {
            const body = { title: d.title, department_id: d.department_id || null, requester_name: d.requester_name || null, reason: d.reason || null, needed_date: d.needed_date || null,
                lines: lines.map((l) => ({ item_name: l.item_name, category_id: l.category_id || null, qty: Number(l.qty), unit: l.unit || 'cái', est_price: Number(l.est_price) || 0, note: l.note || null })) };
            if (data) await api.put(`requests/${data.request.id}`, body); else await api.post('requests', body);
            toast('ok', 'Đã lưu đề xuất nháp', 'Bấm “Trình BGH” khi đã kiểm tra xong.');
            onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };

    return (
        <Modal wide title={data ? `Sửa đề xuất ${data.request.code}` : 'Lập đề xuất mua sắm'} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Lưu nháp</button></>}>
            <div className="as-form">
                <Field label="Tiêu đề đề xuất" req wide><input className="as-input" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="VD: Bổ sung máy chiếu cho phòng học tầng 2" /></Field>
                <Field label="Tổ bộ môn đề xuất"><Select value={d.department_id} onChange={(v) => setD({ ...d, department_id: v ? Number(v) : '' })} placeholder="— Chọn tổ —" options={meta.departments.map((x) => ({ value: x.id, label: x.name }))} /></Field>
                <Field label="Người đề xuất"><input className="as-input" value={d.requester_name || ''} onChange={(e) => setD({ ...d, requester_name: e.target.value })} /></Field>
                <Field label="Cần trước ngày"><input type="date" className="as-input" value={d.needed_date || ''} onChange={(e) => setD({ ...d, needed_date: e.target.value })} /></Field>
                <Field label="Lý do, mục đích sử dụng" wide><textarea className="as-input" rows={2} value={d.reason || ''} onChange={(e) => setD({ ...d, reason: e.target.value })} /></Field>
                <div className="as-form-sec">Hạng mục cần mua</div>
                <div className="as-lines">
                    {lines.map((l, i) => (
                        <div key={i} className="as-line-r">
                            <input className="as-input" placeholder="Tên hàng hóa, thiết bị" value={l.item_name} onChange={(e) => setL(i, 'item_name', e.target.value)} />
                            <Select value={l.category_id} onChange={(v) => setL(i, 'category_id', v ? Number(v) : '')} placeholder="Loại" options={meta.categories.map((c) => ({ value: c.id, label: c.name }))} />
                            <input className="as-input" type="number" min={0} step="any" value={l.qty} onChange={(e) => setL(i, 'qty', e.target.value)} />
                            <input className="as-input" value={l.unit} onChange={(e) => setL(i, 'unit', e.target.value)} />
                            <MoneyInput value={l.est_price} onChange={(n) => setL(i, 'est_price', n)} />
                            <button className="as-icon-btn danger" disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} aria-label="Xóa dòng"><Icon name="trash" size={16} /></button>
                        </div>
                    ))}
                    <div><button className="as-btn as-btn-sm as-btn-ghost" onClick={() => setLines((ls) => [...ls, { item_name: '', category_id: '', qty: 1, unit: 'cái', est_price: 0 }])}><Icon name="plus" size={14} />Thêm hạng mục</button></div>
                </div>
                <div className="as-total as-field-wide"><span>Tổng dự toán</span><span>{vnd(total)}</span></div>
            </div>
        </Modal>
    );
}

/* ===================== THANH LÝ ===================== */
function Disposals({ version, bump }: { version: number; bump: () => void }) {
    const { toast, error, confirm } = useUi();
    const [status, setStatus] = useState('');
    const [form, setForm] = useState(false);
    const [exec, setExec] = useState<any | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get<any[]>('disposals', { status }), [status, version]);
    const refresh = () => { reload(); bump(); };
    const cancel = async (x: any) => {
        const c = await confirm({ title: 'Hủy hồ sơ thanh lý ' + x.code + '?', message: x.asset_name, danger: true, confirmText: 'Hủy hồ sơ' });
        if (c.ok) { try { await api.post(`disposals/${x.id}/cancel`); toast('ok', 'Đã hủy hồ sơ'); refresh(); } catch (e) { error(e); } }
    };
    const rows = data || [];
    return (
        <>
            <div className="as-toolbar">
                <Select value={status} onChange={setStatus} placeholder="Mọi trạng thái" options={Object.entries(DISP_STATUS).map(([k, v]) => ({ value: k, label: v.label }))} />
                <span className="grow" />
                <button className="as-btn as-btn-primary" onClick={() => setForm(true)}><Icon name="plus" size={16} />Lập hồ sơ thanh lý</button>
            </div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {rows.length === 0 ? <Empty icon="tag" title="Chưa có hồ sơ thanh lý">Tài sản hỏng, lạc hậu hoặc hết khấu hao có thể đề nghị thanh lý, tiêu hủy tại đây.</Empty> : (
                        <table className="as-table">
                            <thead><tr><th>Mã</th><th>Tài sản</th><th>Hình thức / lý do</th><th className="r">Giá trị còn lại</th><th className="r">Thu về</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {rows.map((x) => (
                                <tr key={x.id}>
                                    <td><span className="as-code">{x.code}</span></td>
                                    <td><div className="as-cell-main"><b>{x.asset_name}</b><small>{x.asset_code}</small></div></td>
                                    <td><div className="as-cell-main"><b>{x.kind === 'destroy' ? 'Tiêu hủy' : 'Thanh lý (bán)'}</b><small>{x.reason}</small></div></td>
                                    <td className="r">{vnd(x.book_value)}</td><td className="r">{vnd(x.proceeds)}</td>
                                    <td><Badge tone={DISP_STATUS[x.status]?.tone} dot>{DISP_STATUS[x.status]?.label}</Badge>{x.status === 'rejected' && x.decision_note && <small className="as-muted" style={{ display: 'block' }}>{x.decision_note}</small>}</td>
                                    <td className="act">
                                        {x.status === 'approved' && <button className="as-btn as-btn-sm as-btn-primary" onClick={() => setExec(x)}><Icon name="check" size={14} />Ghi giảm tài sản</button>}
                                        {['proposed', 'approved'].includes(x.status) && <button className="as-icon-btn danger" title="Hủy hồ sơ" onClick={() => cancel(x)}><Icon name="close" size={16} /></button>}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {form && <DisposalForm onClose={() => setForm(false)} onSaved={() => { setForm(false); refresh(); }} />}
            {exec && <ExecuteForm x={exec} onClose={() => setExec(null)} onSaved={() => { setExec(null); refresh(); }} />}
        </>
    );
}

export function DisposalForm({ initialAsset, onClose, onSaved }: { initialAsset?: Asset; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [asset, setAsset] = useState<Asset | null>(initialAsset || null);
    const [d, setD] = useState<any>({ kind: 'liquidate', reason: '', proceeds: 0, buyer: '' });
    const [busy, setBusy] = useState(false);
    const save = async () => {
        if (!asset) return toast('warn', 'Thiếu thông tin', 'Hãy chọn tài sản cần thanh lý.');
        if (!d.reason.trim()) return toast('warn', 'Thiếu thông tin', 'Hãy nhập lý do thanh lý.');
        setBusy(true);
        try { await api.post('disposals', { asset_id: asset.id, ...d, buyer: d.buyer || null }); toast('ok', 'Đã lập hồ sơ và trình BGH', asset.name); onSaved(); } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal title="Đề nghị thanh lý tài sản" sub="Hồ sơ được gửi sang Trung tâm phê duyệt của Ban Giám hiệu." onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="send" size={16} />Lập và trình BGH</button></>}>
            <div className="as-form">
                <Field label="Tài sản" req wide><AssetPicker value={asset} onChange={setAsset} exclude={['liquidated', 'repair']} /></Field>
                {asset && <div className="as-note as-field-wide"><Icon name="info" size={18} /><span>Nguyên giá <b>{vnd(asset.purchase_cost)}</b> · Còn lại <b>{vnd(asset.book_value)}</b></span></div>}
                <Field label="Hình thức"><Select value={d.kind} onChange={(v) => setD({ ...d, kind: v })} options={[{ value: 'liquidate', label: 'Thanh lý (bán)' }, { value: 'destroy', label: 'Tiêu hủy' }]} /></Field>
                <Field label="Dự kiến thu về"><MoneyInput value={d.proceeds} onChange={(n) => setD({ ...d, proceeds: n })} /></Field>
                <Field label="Lý do thanh lý" req wide><textarea className="as-input" rows={3} value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} placeholder="VD: Hỏng nặng, chi phí sửa chữa vượt 70% giá trị còn lại" /></Field>
                <Field label="Đơn vị mua (nếu có)" wide><input className="as-input" value={d.buyer} onChange={(e) => setD({ ...d, buyer: e.target.value })} /></Field>
            </div>
        </Modal>
    );
}

function ExecuteForm({ x, onClose, onSaved }: { x: any; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>({ proceeds: Number(x.proceeds) || 0, buyer: x.buyer || '', voucher_no: '' });
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try { await api.post(`disposals/${x.id}/execute`, { ...d, buyer: d.buyer || null, voucher_no: d.voucher_no || null }); toast('ok', 'Đã ghi giảm tài sản khỏi sổ', x.asset_name); onSaved(); } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal small title="Ghi giảm tài sản" sub={`${x.asset_code} · ${x.asset_name}`} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-danger" disabled={busy} onClick={save}>Ghi giảm</button></>}>
            <div className="as-note warn" style={{ marginBottom: '1em' }}><Icon name="alert" size={18} /><span>Sau khi ghi giảm, tài sản chuyển sang “Đã thanh lý” và không thể hoàn tác.</span></div>
            <div className="as-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Số tiền thu thực tế"><MoneyInput value={d.proceeds} onChange={(n) => setD({ ...d, proceeds: n })} /></Field>
                <Field label="Đơn vị mua"><input className="as-input" value={d.buyer} onChange={(e) => setD({ ...d, buyer: e.target.value })} /></Field>
                <Field label="Số phiếu thu / chứng từ"><input className="as-input" value={d.voucher_no} onChange={(e) => setD({ ...d, voucher_no: e.target.value })} /></Field>
            </div>
        </Modal>
    );
}