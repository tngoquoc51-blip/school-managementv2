'use client';
import { useSearchParams } from 'next/navigation';
import React, { Suspense, useEffect, useState } from 'react';
import { api, qs, vnd, hoursAgo, ADJ_TYPE } from '../_lib/cs';
import { Card, Chip, Empty, ErrorBox, Field, Ico, ICON, Loading, Modal, Stat, Toast, useApi, useToast } from '../../periods/_components/ui';
import { ClosingNav, Crumb } from '../_components/Nav';

function Inner() {
    const sp = useSearchParams(); const toast = useToast();
    const [st, setSt] = useState(''); const [period, setPeriod] = useState('');
    const { data, err, loading, reload } = useApi<any>(`closing/adjustments?${qs({ status: st, period })}`);
    const [form, setForm] = useState<any>(null); const [voidId, setVoidId] = useState<number | null>(null); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
    useEffect(() => { const p = sp.get('period'); if (p) setForm({ period: p, ref_period: '', type: 'correction', amount: '', reason: '', student_code: '', receipt_code: '' }); }, [sp]);
    if (loading && !data) return <div className="cs"><Loading /></div>;
    if (err || !data) return <div className="cs"><ErrorBox msg={err || ''} retry={reload} /></div>;
    const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));
    const save = async () => {
        setBusy(true);
        try { await api('closing/adjustments', { method: 'POST', body: { ...form, amount: Number(form.amount), ref_period: form.ref_period || null, student_code: form.student_code || null, receipt_code: form.receipt_code || null } }); toast.ok('Đã ghi bút toán điều chỉnh'); setForm(null); reload(); }
        catch (e: any) { toast.fail(e.message); } finally { setBusy(false); }
    };
    const doVoid = async () => { if (voidId === null) return; setBusy(true); try { await api(`closing/adjustments/${voidId}/void`, { method: 'POST', body: { reason } }); toast.ok('Đã hủy bút toán'); setVoidId(null); setReason(''); reload(); } catch (e: any) { toast.fail(e.message); } finally { setBusy(false); } };
    const hint = form?.type === 'refund' ? 'Hoàn trả: nhập số ÂM (ví dụ −500000).' : form?.type === 'write_off' ? 'Xóa nợ: nhập số DƯƠNG.' : 'Số có dấu: dương = tăng thu, âm = giảm thu.';
    return (
        <div className="cs">
            <header className="pd-head"><div><Crumb items={['Kế toán', ['Khóa sổ kỳ kế toán', '/accountant/closing'], 'Bút toán điều chỉnh']} /><h1>Bút toán điều chỉnh</h1><p>Khi phát hiện sai sót ở kỳ đã khóa, không sửa số cũ mà ghi một bút toán vào kỳ đang mở, có lý do và người lập; số liệu cũ và dấu vân tay được giữ nguyên.</p></div>
                <div className="pd-head-act"><button className="pd-btn" onClick={() => setForm({ period: data.open_periods[0]?.code || '', ref_period: '', type: 'correction', amount: '', reason: '', student_code: '', receipt_code: '' })}>+ Tạo bút toán</button></div></header>
            <ClosingNav />
            <div className="pd-stats"><Stat label="Bút toán hiệu lực" value={data.summary.count} tone="info" icon={<Ico d={ICON.doc} />} /><Stat label="Tác động thu ròng" value={vnd(data.summary.net)} hint="Sửa sai + hoàn trả + khác" tone={data.summary.net < 0 ? 'warn' : 'ok'} icon={<Ico d={ICON.cash} />} /><Stat label="Xóa nợ" value={vnd(data.summary.write_off)} tone="mut" icon={<Ico d={ICON.percent} />} /></div>
            <div className="pd-toolbar cs-tool"><select className="pd-in" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="">Mọi kỳ</option>{data.periods.map((p: any) => <option key={p.code} value={p.code}>{p.name}</option>)}</select>
                <select className="pd-in" value={st} onChange={(e) => setSt(e.target.value)}><option value="">Mọi trạng thái</option><option value="active">Hiệu lực</option><option value="voided">Đã hủy</option></select></div>
            <Card pad={false}>{data.items.length === 0 ? <Empty text="Chưa có bút toán điều chỉnh nào." /> : (
                <div className="pd-tw"><table className="pd-table"><thead><tr><th>Mã</th><th>Loại</th><th>Kỳ ghi / kỳ được sửa</th><th>Học sinh</th><th>Lý do</th><th className="n">Số tiền</th><th /></tr></thead>
                    <tbody>{data.items.map((a: any) => (
                        <tr key={a.id} className={a.status === 'voided' ? 'cs-void' : ''}><td><b className="pd-mono">{a.code}</b><small>{hoursAgo(a.created_at)} · {a.created_by_name}</small></td><td><Chip tone="info">{ADJ_TYPE[a.type]}</Chip></td>
                            <td>{a.period_name}{a.ref_name && <small>Sửa: {a.ref_name}</small>}</td><td>{a.student_name ? <><b>{a.student_name}</b><small>{a.student_code}</small></> : '—'}</td><td>{a.reason}{a.void_reason && <small>Hủy: {a.void_reason}</small>}</td>
                            <td className="n"><b>{vnd(a.amount)}</b></td><td className="n">{a.status === 'voided' ? <Chip tone="mut">Đã hủy</Chip> : <button className="pd-btn ghost sm" onClick={() => setVoidId(a.id)}>Hủy</button>}</td></tr>))}</tbody></table></div>)}</Card>

            {form && (
                <Modal title="Tạo bút toán điều chỉnh" onClose={() => setForm(null)} foot={<><button className="pd-btn ghost" onClick={() => setForm(null)}>Đóng</button><button className="pd-btn" disabled={busy || !form.period || !form.amount || form.reason.trim().length < 10} onClick={save}>{busy ? 'Đang lưu…' : 'Ghi bút toán'}</button></>}>
                    <div className="cs-form">
                        <Field label="Ghi vào kỳ (đang mở)"><select className="pd-in" value={form.period} onChange={(e) => set('period', e.target.value)}>{data.open_periods.map((p: any) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></Field>
                        <Field label="Kỳ đã khóa được điều chỉnh"><select className="pd-in" value={form.ref_period} onChange={(e) => set('ref_period', e.target.value)}><option value="">— Không gắn kỳ cụ thể —</option>{data.periods.filter((p: any) => p.status === 'closed').map((p: any) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></Field>
                        <Field label="Loại"><select className="pd-in" value={form.type} onChange={(e) => set('type', e.target.value)}>{Object.entries(ADJ_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                        <Field label="Số tiền (đồng)" hint={hint}><input className="pd-in" type="number" value={form.amount} onChange={(e) => set('amount', e.target.value)} /></Field>
                        <Field label="Mã học sinh (nếu có)"><input className="pd-in" value={form.student_code} onChange={(e) => set('student_code', e.target.value.toUpperCase())} placeholder="HS230001" /></Field>
                        <Field label="Số phiếu thu liên quan (nếu có)"><input className="pd-in" value={form.receipt_code} onChange={(e) => set('receipt_code', e.target.value)} /></Field>
                    </div>
                    <Field label="Lý do điều chỉnh" hint="Ít nhất 10 ký tự, ghi rõ căn cứ"><textarea className="pd-in" rows={3} value={form.reason} onChange={(e) => set('reason', e.target.value)} maxLength={500} /></Field>
                </Modal>
            )}
            {voidId !== null && <Modal title="Hủy bút toán điều chỉnh" onClose={() => setVoidId(null)} foot={<><button className="pd-btn ghost" onClick={() => setVoidId(null)}>Đóng</button><button className="pd-btn danger" disabled={busy || reason.trim().length < 10} onClick={doVoid}>Hủy bút toán</button></>}><Field label="Lý do hủy" hint="Ít nhất 10 ký tự"><textarea className="pd-in" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field></Modal>}
            <Toast t={toast.t} clear={toast.clear} />
        </div>
    );
}
export default function Adjustments() { return <Suspense fallback={<div className="cs"><Loading /></div>}><Inner /></Suspense>; }