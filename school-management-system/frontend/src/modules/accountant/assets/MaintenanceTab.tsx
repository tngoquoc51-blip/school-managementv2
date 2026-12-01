'use client';

import { useState } from 'react';
import { api } from './api';
import { MT_KIND, MT_STATUS, PRIORITY, dmy, today, vnd } from './format';
import { AssetPicker } from './pickers';
import type { Asset, TabProps } from './types';
import { Badge, Empty, ErrorBox, Field, Icon, Kpi, Loading, Modal, MoneyInput, SearchBox, Select, Seg, useFetch, useUi } from './ui';

export default function MaintenanceTab({ version, bump, preset }: TabProps) {
    const { toast, error, confirm } = useUi();
    const [f, setF] = useState<Record<string, any>>({ q: '', status: '', kind: '', ...(preset || {}) });
    const [form, setForm] = useState<any | 'new' | null>(null);
    const [done, setDone] = useState<any | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get('maintenance', f), [JSON.stringify(f), version]);
    const refresh = () => { reload(); bump(); };
    const rows: any[] = data?.items || [];
    const s = data?.stats;

    const act = async (fn: () => Promise<any>, ok: string) => { try { await fn(); toast('ok', ok); refresh(); } catch (e) { error(e); } };
    const cancel = async (m: any) => {
        const r = await confirm({ title: 'Hủy phiếu ' + m.code + '?', message: m.title, danger: true, confirmText: 'Hủy phiếu' });
        if (r.ok) act(() => api.post(`maintenance/${m.id}/cancel`), 'Đã hủy phiếu');
    };

    return (
        <>
            <div className="as-grid as-g4">
                <Kpi icon="clipboard" tone="info" label="Mới tạo" value={s?.open ?? '—'} />
                <Kpi icon="wrench" tone="warn" label="Đang thực hiện" value={s?.in_progress ?? '—'} />
                <Kpi icon="alert" tone={s?.overdue ? 'bad' : 'ok'} label="Quá hạn" value={s?.overdue ?? '—'} sub="Quá ngày hẹn chưa xong" />
                <Kpi icon="trend" tone="violet" label="Chi phí tháng này" value={s ? vnd(s.cost_month) : '—'} sub="Phiếu đã hoàn tất" />
            </div>
            <div className="as-toolbar">
                <SearchBox value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Tìm phiếu, tài sản, nội dung…" />
                <Seg value={f.status || 'all'} onChange={(v) => setF({ ...f, status: v === 'all' ? '' : v })} options={[{ value: 'all', label: 'Tất cả' }, { value: 'open', label: 'Mới tạo' }, { value: 'in_progress', label: 'Đang làm' }, { value: 'done', label: 'Hoàn tất' }, { value: 'cancelled', label: 'Đã hủy' }]} />
                <Select value={f.kind} onChange={(v) => setF({ ...f, kind: v })} placeholder="Mọi loại phiếu" options={Object.entries(MT_KIND).map(([k, v]) => ({ value: k, label: v.label }))} />
                <span className="grow" />
                <button className="as-btn as-btn-ghost" onClick={async () => { try { await api.download('export/maintenance'); toast('ok', 'Đã xuất lịch sử bảo trì'); } catch (e) { error(e); } }}><Icon name="download" size={16} />Xuất CSV</button>
                <button className="as-btn as-btn-primary" onClick={() => setForm('new')}><Icon name="plus" size={16} />Tạo phiếu</button>
            </div>

            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {rows.length === 0 ? <Empty icon="wrench" title="Không có phiếu bảo trì">Tạo phiếu khi tài sản hỏng, cần bảo dưỡng định kỳ hoặc kiểm định.</Empty> : (
                        <table className="as-table">
                            <thead><tr><th>Phiếu</th><th>Tài sản</th><th>Nội dung</th><th>Ưu tiên</th><th>Hẹn</th><th>Trạng thái</th><th className="r">Chi phí</th><th /></tr></thead>
                            <tbody>
                            {rows.map((m) => (
                                <tr key={m.id}>
                                    <td><span className="as-code">{m.code}</span></td>
                                    <td><div className="as-cell-main"><b>{m.asset_name}</b><small>{m.asset_code}{m.room_name ? ` · ${m.room_name}` : ''}</small></div></td>
                                    <td><div className="as-cell-main"><b>{m.title}</b><small><Badge tone={MT_KIND[m.kind]?.tone}>{MT_KIND[m.kind]?.label}</Badge>{m.vendor ? ` ${m.vendor}` : ''}</small></div></td>
                                    <td><Badge tone={PRIORITY[m.priority]?.tone}>{PRIORITY[m.priority]?.label}</Badge></td>
                                    <td className="nowrap">{m.overdue ? <span className="as-money-neg">{dmy(m.scheduled_date)} · quá hạn</span> : dmy(m.scheduled_date)}</td>
                                    <td><Badge tone={MT_STATUS[m.status]?.tone} dot>{MT_STATUS[m.status]?.label}</Badge></td>
                                    <td className="r">{m.status === 'done' ? vnd(m.cost) : '—'}</td>
                                    <td className="act">
                                        {m.status === 'open' && <button className="as-btn as-btn-sm as-btn-soft" onClick={() => act(() => api.post(`maintenance/${m.id}/start`), 'Đã bắt đầu thực hiện')}>Bắt đầu</button>}{' '}
                                        {['open', 'in_progress'].includes(m.status) && <button className="as-btn as-btn-sm as-btn-primary" onClick={() => setDone(m)}><Icon name="check" size={14} />Hoàn tất</button>}{' '}
                                        {['open', 'in_progress'].includes(m.status) && <button className="as-icon-btn" title="Sửa" onClick={() => setForm(m)}><Icon name="edit" size={16} /></button>}
                                        {['open', 'in_progress'].includes(m.status) && <button className="as-icon-btn danger" title="Hủy phiếu" onClick={() => cancel(m)}><Icon name="close" size={16} /></button>}
                                    </td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {form && <MaintenanceForm item={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); refresh(); }} />}
            {done && <CompleteForm m={done} onClose={() => setDone(null)} onSaved={() => { setDone(null); refresh(); }} />}
        </>
    );
}

/* Dùng lại ở hồ sơ tài sản */
export function MaintenanceForm({ item, initialAsset, onClose, onSaved }: { item?: any | null; initialAsset?: Asset; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [asset, setAsset] = useState<Asset | null>(initialAsset || null);
    const [d, setD] = useState<any>(item ? { ...item, scheduled_date: item.scheduled_date || '', next_due_date: item.next_due_date || '' } : { kind: 'repair', title: '', description: '', priority: 'normal', scheduled_date: today(), vendor: '', reported_by: '', next_due_date: '' });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        if (!item && !asset) return toast('warn', 'Thiếu thông tin', 'Hãy chọn tài sản.');
        if (!d.title.trim()) return toast('warn', 'Thiếu thông tin', 'Hãy nhập nội dung bảo trì.');
        setBusy(true);
        try {
            const body = { asset_id: item ? item.asset_id : asset!.id, kind: d.kind, title: d.title, description: d.description || null, priority: d.priority, scheduled_date: d.scheduled_date || null, vendor: d.vendor || null, reported_by: d.reported_by || null, next_due_date: d.next_due_date || null };
            if (item) await api.put(`maintenance/${item.id}`, body); else await api.post('maintenance', body);
            toast('ok', item ? 'Đã cập nhật phiếu' : 'Đã tạo phiếu bảo trì');
            onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal title={item ? `Sửa phiếu ${item.code}` : 'Tạo phiếu bảo trì / sửa chữa'} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Lưu phiếu</button></>}>
            <div className="as-form">
                <Field label="Tài sản" req wide>{item ? <div className="as-input" style={{ background: '#f1f5f8' }}><span className="as-code">{item.asset_code}</span> {item.asset_name}</div> : <AssetPicker value={asset} onChange={setAsset} exclude={['liquidated', 'lost']} />}</Field>
                <Field label="Loại phiếu"><Select value={d.kind} onChange={(v) => set('kind', v)} options={Object.entries(MT_KIND).map(([k, v]) => ({ value: k, label: v.label }))} /></Field>
                <Field label="Mức ưu tiên"><Select value={d.priority} onChange={(v) => set('priority', v)} options={Object.entries(PRIORITY).map(([k, v]) => ({ value: k, label: v.label }))} /></Field>
                <Field label="Nội dung" req wide><input className="as-input" value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="VD: Điều hòa không lạnh" /></Field>
                <Field label="Mô tả chi tiết" wide><textarea className="as-input" rows={3} value={d.description || ''} onChange={(e) => set('description', e.target.value)} /></Field>
                <Field label="Ngày hẹn thực hiện"><input type="date" className="as-input" value={d.scheduled_date || ''} onChange={(e) => set('scheduled_date', e.target.value)} /></Field>
                <Field label="Người báo"><input className="as-input" value={d.reported_by || ''} onChange={(e) => set('reported_by', e.target.value)} placeholder="Mặc định: người đang đăng nhập" /></Field>
                <Field label="Đơn vị sửa chữa"><input className="as-input" value={d.vendor || ''} onChange={(e) => set('vendor', e.target.value)} /></Field>
                <Field label="Lịch bảo trì kế tiếp" hint="Hệ thống sẽ cảnh báo trước 14 ngày."><input type="date" className="as-input" value={d.next_due_date || ''} onChange={(e) => set('next_due_date', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

function CompleteForm({ m, onClose, onSaved }: { m: any; onClose: () => void; onSaved: () => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>({ cost: Number(m.cost) || 0, result_note: '', vendor: m.vendor || '', asset_result: 'in_use', next_due_date: m.next_due_date || '' });
    const [busy, setBusy] = useState(false);
    const set = (k: string, v: any) => setD((s: any) => ({ ...s, [k]: v }));
    const save = async () => {
        setBusy(true);
        try {
            await api.post(`maintenance/${m.id}/complete`, { ...d, next_due_date: d.next_due_date || null });
            toast('ok', 'Đã hoàn tất phiếu ' + m.code, 'Tài sản đã được cập nhật trạng thái.');
            onSaved();
        } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal small title={`Hoàn tất ${m.code}`} sub={`${m.asset_code} · ${m.asset_name}`} onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy} onClick={save}><Icon name="check" size={16} />Hoàn tất</button></>}>
            <div className="as-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Chi phí thực tế"><MoneyInput value={d.cost} onChange={(n) => set('cost', n)} /></Field>
                <Field label="Kết quả đối với tài sản"><Select value={d.asset_result} onChange={(v) => set('asset_result', v)} options={[{ value: 'in_use', label: 'Dùng lại bình thường' }, { value: 'in_stock', label: 'Đưa về kho' }, { value: 'broken', label: 'Vẫn hỏng, không sửa được' }]} /></Field>
                <Field label="Đơn vị thực hiện"><input className="as-input" value={d.vendor} onChange={(e) => set('vendor', e.target.value)} /></Field>
                <Field label="Ghi chú kết quả"><input className="as-input" value={d.result_note} onChange={(e) => set('result_note', e.target.value)} /></Field>
                <Field label="Lịch bảo trì kế tiếp"><input type="date" className="as-input" value={d.next_due_date} onChange={(e) => set('next_due_date', e.target.value)} /></Field>
            </div>
        </Modal>
    );
}