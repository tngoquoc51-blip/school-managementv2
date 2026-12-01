'use client';
// Danh mục chi (/accountant/payments/danh-muc)
import React, { useState } from 'react';
import { Btn, Empty, ErrorBox, Field, Loading, Modal, Pill, num, useLoad, usePv, useTa, vc, vnd } from '../_pv';

type C = { id: number; code: string; name: string; grp: string; grp_label: string; color: string; is_active: boolean; sort_order: number; vouchers: number; paid_total: number };
export default function CategoriesPage() {
    const { meta, yearId } = usePv(); const { toast, refresh } = useTa(); const { data, err, loading, reload } = useLoad(() => vc<{ data: C[] }>(`categories?year_id=${yearId}`), [yearId]); const [edit, setEdit] = useState<C | 'new' | null>(null);
    if (loading && !data) return <Loading />; if (err || !data) return <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} />;
    const toggle = async (c: C) => { try { await vc(`categories/${c.id}`, { method: 'PUT', body: { code: c.code, name: c.name, grp: c.grp, color: c.color, sort_order: c.sort_order, is_active: c.is_active ? 0 : 1 } }); toast(c.is_active ? 'Đã ngưng dùng danh mục.' : 'Đã bật lại danh mục.'); reload(); refresh(); } catch (e) { toast((e as Error).message, 'err'); } };
    return (
        <div className="ta-page">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}><div className="pv-note" style={{ flex: 1, margin: 0 }}>Danh mục chi dùng để phân loại phiếu chi, tính ngân sách và lập báo cáo. Danh mục đã phát sinh phiếu chỉ được ngưng dùng, không xóa.</div><Btn tone="primary" onClick={() => setEdit('new')}>+ Thêm danh mục</Btn></div>
            {data.data.length === 0 ? <Empty title="Chưa có danh mục" /> : <div className="pv-cards">{data.data.map((c) => (
                <article key={c.id} className="pv-card" style={{ ['--c' as string]: c.color, opacity: c.is_active ? 1 : 0.6 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{c.code}</b><Pill tone={c.is_active ? 'green' : 'slate'}>{c.is_active ? 'Đang dùng' : 'Đã ngưng'}</Pill></div><h4>{c.name}</h4><p>Nhóm: {c.grp_label}</p><p>{num(c.vouchers)} phiếu · đã chi <b>{vnd(c.paid_total)}</b></p>
                    <footer><Btn size="sm" onClick={() => setEdit(c)}>Sửa</Btn><Btn size="sm" onClick={() => toggle(c)}>{c.is_active ? 'Ngưng dùng' : 'Bật lại'}</Btn></footer></article>))}</div>}
            {edit && <CatModal c={edit === 'new' ? null : edit} groups={meta.groups} onClose={() => setEdit(null)} onDone={(m) => { toast(m); setEdit(null); reload(); refresh(); }} />}
        </div>
    );
}
function CatModal({ c, groups, onClose, onDone }: { c: C | null; groups: Record<string, string>; onClose: () => void; onDone: (m: string) => void }) {
    const [f, setF] = useState({ code: c?.code || '', name: c?.name || '', grp: c?.grp || 'other', color: c?.color || '#0f766e', sort_order: c?.sort_order ?? 50 }); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { await vc(c ? `categories/${c.id}` : 'categories', { method: c ? 'PUT' : 'POST', body: f }); onDone('Đã lưu danh mục chi.'); } catch (e) { setErr((e as Error).message); setBusy(false); } };
    return (
        <Modal title={c ? 'Sửa danh mục chi' : 'Thêm danh mục chi'} onClose={onClose} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn tone="primary" busy={busy} onClick={go}>Lưu</Btn></>}>
            <div className="pv-row2"><Field label="Mã *" hint="Chữ HOA, số, gạch dưới"><input value={f.code} maxLength={20} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field><Field label="Thứ tự"><input type="number" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: Number(e.target.value) })} /></Field></div>
            <Field label="Tên danh mục *"><input value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <div className="pv-row2"><Field label="Nhóm"><select value={f.grp} onChange={(e) => setF({ ...f, grp: e.target.value })}>{Object.entries(groups).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field><Field label="Màu hiển thị"><input type="color" className="pv-sw" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field></div>
            {err && <p className="ta-ferr">{err}</p>}
        </Modal>
    );
}