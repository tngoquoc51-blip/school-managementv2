'use client';

import { useState } from 'react';
import { api } from './api';
import { CHECK_RESULT, dmy, dmyHm } from './format';
import type { Meta, TabProps } from './types';
import { Badge, Drawer, Empty, ErrorBox, Field, Icon, Kpi, Loading, Modal, Progress, SearchBox, Seg, Select, useFetch, useUi } from './ui';

export default function StocktakeTab({ meta, version, bump }: TabProps) {
    const { toast, error, confirm } = useUi();
    const [form, setForm] = useState(false);
    const [openId, setOpenId] = useState<number | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get<any[]>('stocktakes'), [version]);
    const refresh = () => { reload(); bump(); };
    const rows = data || [];
    const remove = async (s: any) => {
        const c = await confirm({ title: `Xóa đợt kiểm kê ${s.code}?`, danger: true, confirmText: 'Xóa' });
        if (c.ok) { try { await api.del(`stocktakes/${s.id}`); toast('ok', 'Đã xóa đợt kiểm kê'); refresh(); } catch (e) { error(e); } }
    };

    return (
        <>
            <div className="as-grid as-g4">
                <Kpi icon="clipboard" tone="info" label="Đang kiểm kê" value={rows.filter((r) => r.status === 'open').length} />
                <Kpi icon="check" tone="ok" label="Đã chốt" value={rows.filter((r) => r.status === 'closed').length} />
                <Kpi icon="alert" tone="warn" label="Chênh lệch (tổng các đợt)" value={rows.reduce((s, r) => s + Number(r.issues), 0)} />
            </div>
            <div className="as-toolbar"><span className="as-step">Quy trình: <b>Lập đợt</b> → <b>Kiểm từng tài sản</b> → <b>Chốt & điều chỉnh sổ</b></span><span className="grow" />
                <button className="as-btn as-btn-primary" onClick={() => setForm(true)}><Icon name="plus" size={16} />Lập đợt kiểm kê</button></div>
            {err && !data ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <div className="as-card"><Loading /></div> : (
                <div className="as-tablewrap">
                    {rows.length === 0 ? <Empty icon="clipboard" title="Chưa có đợt kiểm kê">Lập đợt kiểm kê cuối kỳ / cuối năm để đối chiếu tài sản thực tế với sổ sách.</Empty> : (
                        <table className="as-table">
                            <thead><tr><th>Mã</th><th>Đợt kiểm kê</th><th>Phạm vi</th><th style={{ width: '13em' }}>Tiến độ</th><th>Chênh lệch</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {rows.map((s) => (
                                <tr key={s.id} className="click" onClick={() => setOpenId(s.id)}>
                                    <td><span className="as-code">{s.code}</span></td>
                                    <td><div className="as-cell-main"><b>{s.title}</b><small>Lập {dmy(s.created_at)} bởi {s.created_by}</small></div></td>
                                    <td>{s.scope === 'all' ? 'Toàn trường' : s.scope === 'room' ? s.room_name : s.department_name}</td>
                                    <td><b>{s.checked}/{s.total}</b><Progress value={s.total ? (s.checked / s.total) * 100 : 0} tone={s.checked === s.total ? 'ok' : 'info'} /></td>
                                    <td>{Number(s.issues) ? <Badge tone="bad">{s.issues} chênh lệch</Badge> : <span className="as-muted">—</span>}</td>
                                    <td><Badge tone={s.status === 'open' ? 'warn' : 'ok'} dot>{s.status === 'open' ? 'Đang kiểm' : 'Đã chốt'}</Badge></td>
                                    <td className="act" onClick={(e) => e.stopPropagation()}>{s.status === 'open' && <button className="as-icon-btn danger" title="Xóa" onClick={() => remove(s)}><Icon name="trash" size={16} /></button>}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}
            {form && <StocktakeForm meta={meta} onClose={() => setForm(false)} onSaved={(id) => { setForm(false); refresh(); setOpenId(id); }} />}
            {openId !== null && <StocktakeDetail id={openId} meta={meta} onClose={() => setOpenId(null)} onChanged={refresh} />}
        </>
    );
}

function StocktakeForm({ meta, onClose, onSaved }: { meta: Meta; onClose: () => void; onSaved: (id: number) => void }) {
    const { toast, error } = useUi();
    const [d, setD] = useState<any>({ title: `Kiểm kê tài sản ${new Date().toLocaleDateString('vi-VN', { month: '2-digit', year: 'numeric' })}`, scope: 'all', room_id: '', department_id: '', note: '' });
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try { const r = await api.post('stocktakes', { ...d, room_id: d.room_id || null, department_id: d.department_id || null }); toast('ok', 'Đã lập đợt kiểm kê'); onSaved(r.id); } catch (e) { error(e); } finally { setBusy(false); }
    };
    return (
        <Modal small title="Lập đợt kiểm kê" sub="Hệ thống chụp danh sách tài sản hiện có theo phạm vi đã chọn." onClose={onClose}
               footer={<><button className="as-btn as-btn-ghost" onClick={onClose}>Hủy</button><button className="as-btn as-btn-primary" disabled={busy || !d.title.trim()} onClick={save}>Lập đợt</button></>}>
            <div className="as-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Tên đợt kiểm kê" req><input className="as-input" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Field>
                <Field label="Phạm vi"><Select value={d.scope} onChange={(v) => setD({ ...d, scope: v })} options={[{ value: 'all', label: 'Toàn trường' }, { value: 'room', label: 'Theo phòng' }, { value: 'department', label: 'Theo tổ bộ môn' }]} /></Field>
                {d.scope === 'room' && <Field label="Phòng"><Select value={d.room_id} onChange={(v) => setD({ ...d, room_id: v ? Number(v) : '' })} placeholder="— Chọn phòng —" options={meta.rooms.map((r) => ({ value: r.id, label: r.name }))} /></Field>}
                {d.scope === 'department' && <Field label="Tổ bộ môn"><Select value={d.department_id} onChange={(v) => setD({ ...d, department_id: v ? Number(v) : '' })} placeholder="— Chọn tổ —" options={meta.departments.map((x) => ({ value: x.id, label: x.name }))} /></Field>}
                <Field label="Ghi chú"><input className="as-input" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} /></Field>
            </div>
        </Modal>
    );
}

function StocktakeDetail({ id, meta, onClose, onChanged }: { id: number; meta: Meta; onClose: () => void; onChanged: () => void }) {
    const { toast, error, confirm } = useUi();
    const [result, setResult] = useState('');
    const [q, setQ] = useState('');
    const [mis, setMis] = useState<any | null>(null);
    const { data, loading, err, reload } = useFetch(() => api.get(`stocktakes/${id}`, { result, q }), [id, result, q]);
    const st = data?.stocktake;
    const items: any[] = data?.items || [];
    const open = st?.status === 'open';
    const all = useFetch(() => api.get(`stocktakes/${id}`), [id, data]);
    const counts = (all.data?.items || []).reduce((m: any, i: any) => { m[i.result] = (m[i.result] || 0) + 1; return m; }, {} as Record<string, number>);
    const total = all.data?.items?.length || 0;
    const checked = total - (counts.pending || 0);

    const save = async (list: any[]) => { try { await api.post(`stocktakes/${id}/check`, { items: list }); reload(); onChanged(); } catch (e) { error(e); } };
    const markRest = async () => {
        const pend = (all.data?.items || []).filter((i: any) => i.result === 'pending');
        const c = await confirm({ title: `Đánh dấu ${pend.length} tài sản còn lại là “Đủ, đúng vị trí”?`, confirmText: 'Đồng ý' });
        if (c.ok) save(pend.map((i: any) => ({ id: i.id, result: 'found' })));
    };
    const close = async () => {
        const issues = (counts.missing || 0) + (counts.misplaced || 0) + (counts.damaged || 0);
        const c = await confirm({
            title: `Chốt đợt kiểm kê ${st.code}?`,
            message: <>Đã kiểm <b>{checked}/{total}</b>, chênh lệch <b>{issues}</b>. Chọn “Chốt và điều chỉnh sổ” để tự cập nhật: không thấy → <i>Mất</i>, hỏng → <i>Hỏng</i>, sai vị trí → đổi phòng theo thực tế.</>,
            confirmText: 'Chốt và điều chỉnh sổ',
        });
        if (!c.ok) return;
        try { const r = await api.post(`stocktakes/${id}/close`, { apply: true, force: true }); toast('ok', 'Đã chốt kiểm kê', `${r.issues} chênh lệch, đã điều chỉnh ${r.applied} mục.`); reload(); onChanged(); } catch (e) { error(e); }
    };
    const closeNoApply = async () => {
        const c = await confirm({ title: 'Chốt đợt kiểm kê, không điều chỉnh sổ?', message: 'Kết quả chỉ được lưu để báo cáo, trạng thái tài sản giữ nguyên.', confirmText: 'Chốt' });
        if (!c.ok) return;
        try { await api.post(`stocktakes/${id}/close`, { apply: false, force: true }); toast('ok', 'Đã chốt kiểm kê'); reload(); onChanged(); } catch (e) { error(e); }
    };

    return (
        <Drawer title={st ? st.title : 'Kiểm kê'} sub={st ? `${st.code} · ${open ? 'Đang kiểm' : 'Đã chốt ' + dmyHm(st.closed_at)}` : undefined} onClose={onClose}
                actions={open ? <>
                    <button className="as-btn as-btn-sm as-btn-soft" onClick={markRest}><Icon name="check" size={14} />Đánh dấu phần còn lại là đủ</button>
                    <button className="as-btn as-btn-sm as-btn-primary" onClick={close}>Chốt và điều chỉnh sổ</button>
                    <button className="as-btn as-btn-sm as-btn-ghost" onClick={closeNoApply}>Chốt, không điều chỉnh</button>
                </> : undefined}>
            {err ? <ErrorBox msg={err} retry={reload} /> : loading && !data ? <Loading /> : (
                <>
                    <div><div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '.3em' }}><b>Tiến độ {checked}/{total}</b><span className="as-muted">{total ? Math.round((checked / total) * 100) : 0}%</span></div><Progress value={total ? (checked / total) * 100 : 0} tone="ok" /></div>
                    <div className="as-toolbar">
                        <SearchBox value={q} onChange={setQ} placeholder="Tìm tài sản…" />
                        <Seg value={result || 'all'} onChange={(v) => setResult(v === 'all' ? '' : v)} options={[{ value: 'all', label: 'Tất cả' }, { value: 'pending', label: 'Chưa kiểm', count: counts.pending || 0 }, { value: 'missing', label: 'Mất', count: counts.missing || 0 }, { value: 'misplaced', label: 'Sai chỗ', count: counts.misplaced || 0 }, { value: 'damaged', label: 'Hỏng', count: counts.damaged || 0 }]} />
                    </div>
                    {items.length === 0 ? <Empty icon="clipboard" title="Không có tài sản trong bộ lọc" /> : (
                        <div className="as-tablewrap"><table className="as-table"><thead><tr><th>Tài sản</th><th>Vị trí theo sổ</th><th>Kết quả</th></tr></thead><tbody>
                        {items.map((i) => (
                            <tr key={i.id}>
                                <td><div className="as-cell-main"><b>{i.asset_name}</b><small>{i.asset_code}{i.custodian_name ? ` · ${i.custodian_name}` : ''}</small></div></td>
                                <td>{i.expected_room || '—'}{i.result === 'misplaced' && <small className="as-muted" style={{ display: 'block' }}>Thực tế: {i.found_room}</small>}</td>
                                <td>
                                    {open ? (
                                        <div style={{ display: 'flex', gap: '.3em', flexWrap: 'wrap' }}>
                                            {(['found', 'missing', 'misplaced', 'damaged'] as const).map((r) => (
                                                <button key={r} className={`as-btn as-btn-sm ${i.result === r ? 'as-btn-primary' : 'as-btn-ghost'}`} onClick={() => r === 'misplaced' ? setMis(i) : save([{ id: i.id, result: i.result === r ? 'pending' : r }])}>{({ found: 'Đủ', missing: 'Mất', misplaced: 'Sai chỗ', damaged: 'Hỏng' })[r]}</button>
                                            ))}
                                        </div>
                                    ) : <Badge tone={CHECK_RESULT[i.result]?.tone}>{CHECK_RESULT[i.result]?.label}</Badge>}
                                </td>
                            </tr>
                        ))}
                        </tbody></table></div>
                    )}
                </>
            )}
            {mis && (
                <Modal small title="Tài sản sai vị trí" sub={mis.asset_name} onClose={() => setMis(null)}>
                    <Field label="Phòng đang thực tế tìm thấy"><Select value="" onChange={(v) => { if (v) { save([{ id: mis.id, result: 'misplaced', found_room_id: Number(v) }]); setMis(null); } }} placeholder="— Chọn phòng —" options={meta.rooms.map((r) => ({ value: r.id, label: r.name }))} /></Field>
                </Modal>
            )}
        </Drawer>
    );
}