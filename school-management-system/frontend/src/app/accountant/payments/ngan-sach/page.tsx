'use client';
// Ngân sách chi theo danh mục & năm học (/accountant/payments/ngan-sach)
import React, { useEffect, useState } from 'react';
import { Btn, Card, ErrorBox, Loading, Meter, Pill, fmtMoneyInput, toDigits, useLoad, usePv, useTa, vc, vnd, short } from '../_pv';

type B = { category_id: number; code: string; name: string; color: string; amount: number; committed: number; paid: number; pending: number; remain: number; pct: number | null; level: string; note: string | null };
type Res = { data: B[]; total: { amount: number; committed: number; pending: number; remain: number; pct: number | null }; warn_percent: number };
export default function BudgetPage() {
    const { yearId, meta } = usePv(); const { toast, refresh } = useTa(); const { data, err, loading, reload } = useLoad(() => vc<Res>(`budgets?year_id=${yearId}`), [yearId]);
    const [edit, setEdit] = useState(false); const [vals, setVals] = useState<Record<number, { amount: number; note: string }>>({}); const [busy, setBusy] = useState(false);
    useEffect(() => { if (data) setVals(Object.fromEntries(data.data.map((b) => [b.category_id, { amount: b.amount, note: b.note || '' }]))); }, [data]);
    if (loading && !data) return <Loading />; if (err || !data) return <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} />;
    const save = async () => { setBusy(true); try { await vc('budgets', { method: 'PUT', body: { year_id: yearId, items: Object.entries(vals).map(([k, v]) => ({ category_id: Number(k), amount: v.amount, note: v.note })) } }); toast('Đã lưu ngân sách chi.'); setEdit(false); reload(); refresh(); } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(false); } };
    const t = data.total; const sum = Object.values(vals).reduce((s, v) => s + v.amount, 0);
    return (
        <div className="ta-page">
            <div className="pv-kpis four"><div className="pv-kpi hero"><div className="top"><small>Tổng ngân sách chi</small></div><b>{vnd(t.amount)}</b><em>năm học {meta.years.find((y) => y.id === yearId)?.label}</em></div>
                <div className="pv-kpi t-amber"><div className="top"><small>Đã cam kết (duyệt + chi)</small></div><b>{vnd(t.committed)}</b><em>{t.pct !== null ? `${t.pct}% ngân sách` : 'chưa đặt ngân sách'}</em></div>
                <div className="pv-kpi t-sky"><div className="top"><small>Đang chờ duyệt</small></div><b>{vnd(t.pending)}</b><em>chưa tính vào cam kết</em></div>
                <div className="pv-kpi t-green"><div className="top"><small>Còn lại</small></div><b style={{ color: t.remain < 0 ? '#be123c' : undefined }}>{vnd(t.remain)}</b><em>cảnh báo từ {data.warn_percent}%</em></div></div>
            <Card title="Ngân sách theo danh mục" sub="Cam kết = phiếu đã duyệt hoặc đã chi" right={edit ? <><Btn size="sm" onClick={() => { setEdit(false); reload(); }}>Hủy</Btn><Btn tone="primary" size="sm" busy={busy} onClick={save}>Lưu ngân sách</Btn></> : <Btn size="sm" onClick={() => setEdit(true)}>Đặt / sửa ngân sách</Btn>}>
                <div className="ta-tablewrap"><table className="ta-tbl"><thead><tr><th>Danh mục</th><th className="pv-money">Ngân sách</th><th style={{ minWidth: 220 }}>Mức sử dụng</th><th className="pv-money">Đã chi</th><th className="pv-money">Còn lại</th></tr></thead><tbody>
                {data.data.map((b) => <tr key={b.category_id}><td><span className="pv-cat"><i style={{ background: b.color }} />{b.name}</span></td>
                    <td className="pv-money">{edit ? <input className="m" style={{ width: 150, textAlign: 'right', border: '1px solid var(--line)', borderRadius: 10, padding: '6px 9px' }} inputMode="numeric" value={fmtMoneyInput(vals[b.category_id]?.amount || 0)} onChange={(e) => setVals((v) => ({ ...v, [b.category_id]: { ...v[b.category_id], amount: toDigits(e.target.value) } }))} /> : b.amount ? vnd(b.amount) : <Pill tone="slate">Chưa đặt</Pill>}</td>
                    <td>{b.amount > 0 ? <Meter used={b.committed} total={b.amount} pending={b.pending} /> : <small className="ta-mute">Đã cam kết {vnd(b.committed)}</small>}</td><td className="pv-money">{vnd(b.paid)}</td><td className="pv-money" style={{ color: b.remain < 0 ? '#be123c' : undefined, fontWeight: 700 }}>{b.amount ? vnd(b.remain) : '—'}</td></tr>)}</tbody></table></div>
                {edit && <p className="ta-mute" style={{ marginTop: 10 }}>Tổng ngân sách đang nhập: <b>{vnd(sum)}</b> ({short(sum)})</p>}
            </Card>
        </div>
    );
}