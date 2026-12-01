'use client';
// Đối tượng nhận tiền (/accountant/payments/doi-tuong) – danh bạ nhà cung cấp, cá nhân, cán bộ…
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { Btn, Empty, ErrorBox, Field, Loading, Modal, Pager, Pill, num, useDebounced, useLoad, usePv, useTa, vc, vnd, fmtD, qs, Page } from '../_pv';

type P = { id: number; kind: string; kind_label: string; name: string; tax_code: string | null; phone: string | null; email: string | null; address: string | null; bank_name: string | null; bank_account: string | null; bank_holder: string | null; note: string | null; is_active: boolean; vouchers: number; paid_total: number; last_date: string | null };
const EMPTY = { name: '', kind: 'company', tax_code: '', phone: '', email: '', address: '', bank_name: '', bank_account: '', bank_holder: '', note: '' };
export default function PayeesPage() {
    const { meta } = usePv(); const { toast } = useTa(); const router = useRouter();
    const [q, setQ] = useState(''); const [kind, setKind] = useState(''); const [active, setActive] = useState('1'); const [page, setPage] = useState(1); const dq = useDebounced(q);
    const { data, err, loading, reload } = useLoad(() => vc<{ data: P[]; meta: Page }>(`payees${qs({ q: dq, kind, active, page })}`), [dq, kind, active, page]);
    const [edit, setEdit] = useState<P | 'new' | null>(null);
    return (
        <div className="ta-page">
            <section className="ta-card"><div className="ta-card-b"><div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <input className="ta-search" style={{ flex: '1 1 240px' }} placeholder="Tìm tên, mã số thuế, SĐT, số tài khoản…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
                <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }}><option value="">Mọi loại</option>{Object.entries(meta.kinds).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <select value={active} onChange={(e) => { setActive(e.target.value); setPage(1); }}><option value="1">Đang dùng</option><option value="0">Đã ngưng</option><option value="">Tất cả</option></select>
                <Btn tone="primary" size="sm" onClick={() => setEdit('new')}>+ Thêm đối tượng</Btn></div></div></section>
            {loading && !data ? <Loading /> : err || !data ? <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} /> : data.data.length === 0 ? <Empty icon="school" title="Chưa có đối tượng nhận tiền" text="Thêm nhà cung cấp, cán bộ hoặc cá nhân để chọn nhanh khi lập phiếu chi." action={<Btn tone="primary" onClick={() => setEdit('new')}>Thêm đối tượng</Btn>} /> : (
                <section className="ta-card"><div className="ta-tablewrap"><table className="ta-tbl"><thead><tr><th>Tên</th><th>Loại</th><th>Liên hệ</th><th>Tài khoản</th><th className="pv-money">Đã chi</th><th /></tr></thead><tbody>
                {data.data.map((p) => <tr key={p.id}><td><b>{p.name}</b>{p.tax_code && <small style={{ display: 'block', color: 'var(--mute)' }}>MST {p.tax_code}</small>}{!p.is_active && <Pill tone="slate">Đã ngưng</Pill>}</td><td>{p.kind_label}</td><td>{p.phone || '—'}{p.email && <small style={{ display: 'block', color: 'var(--mute)' }}>{p.email}</small>}</td>
                    <td>{p.bank_account ? <>{p.bank_account}<small style={{ display: 'block', color: 'var(--mute)' }}>{p.bank_name} · {p.bank_holder}</small></> : '—'}</td><td className="pv-money"><b>{vnd(p.paid_total)}</b><small style={{ display: 'block', color: 'var(--mute)' }}>{num(p.vouchers)} phiếu{p.last_date ? ` · ${fmtD(p.last_date)}` : ''}</small></td>
                    <td style={{ whiteSpace: 'nowrap' }}><Btn size="sm" onClick={() => router.push(`/accountant/payments/danh-sach?q=${encodeURIComponent(p.name)}`)}>Lịch sử</Btn> <Btn size="sm" onClick={() => setEdit(p)}>Sửa</Btn></td></tr>)}</tbody></table></div>
                    <Pager page={data.meta.page} pages={data.meta.pages} total={data.meta.total} onPage={setPage} /></section>)}
            {edit && <PayeeModal p={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={(m) => { toast(m); setEdit(null); reload(); }} />}
        </div>
    );
}
function PayeeModal({ p, onClose, onDone }: { p: P | null; onClose: () => void; onDone: (m: string) => void }) {
    const { meta } = usePv(); const [f, setF] = useState(p ? { name: p.name, kind: p.kind, tax_code: p.tax_code || '', phone: p.phone || '', email: p.email || '', address: p.address || '', bank_name: p.bank_name || '', bank_account: p.bank_account || '', bank_holder: p.bank_holder || '', note: p.note || '' } : EMPTY);
    const [active, setActive] = useState(p ? p.is_active : true); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const s = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
    const go = async () => { setBusy(true); setErr(''); try { await vc(p ? `payees/${p.id}` : 'payees', { method: p ? 'PUT' : 'POST', body: { ...f, ...(p ? { is_active: active ? 1 : 0 } : {}) } }); onDone(p ? 'Đã lưu đối tượng.' : 'Đã thêm đối tượng nhận tiền.'); } catch (e) { setErr((e as Error).message); setBusy(false); } };
    return (
        <Modal wide title={p ? 'Sửa đối tượng nhận tiền' : 'Thêm đối tượng nhận tiền'} onClose={onClose} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn tone="primary" busy={busy} onClick={go}>Lưu</Btn></>}>
            <div className="pv-row2"><Field label="Tên *"><input value={f.name} maxLength={160} onChange={(e) => s('name', e.target.value)} autoFocus /></Field><Field label="Loại *"><select value={f.kind} onChange={(e) => s('kind', e.target.value)}>{Object.entries(meta.kinds).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field></div>
            <div className="pv-row2"><Field label="Mã số thuế"><input value={f.tax_code} onChange={(e) => s('tax_code', e.target.value)} /></Field><Field label="Số điện thoại"><input value={f.phone} onChange={(e) => s('phone', e.target.value)} /></Field></div>
            <div className="pv-row2"><Field label="Email"><input value={f.email} onChange={(e) => s('email', e.target.value)} /></Field><Field label="Địa chỉ"><input value={f.address} onChange={(e) => s('address', e.target.value)} /></Field></div>
            <div className="pv-row2"><Field label="Ngân hàng"><input value={f.bank_name} onChange={(e) => s('bank_name', e.target.value)} /></Field><Field label="Số tài khoản"><input value={f.bank_account} onChange={(e) => s('bank_account', e.target.value)} /></Field></div>
            <div className="pv-row2"><Field label="Chủ tài khoản"><input value={f.bank_holder} onChange={(e) => s('bank_holder', e.target.value)} /></Field><Field label="Ghi chú"><input value={f.note} onChange={(e) => s('note', e.target.value)} /></Field></div>
            {p && <label className="pv-chk"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Đang sử dụng</label>}
            {err && <p className="ta-ferr">{err}</p>}
        </Modal>
    );
}