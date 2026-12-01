'use client';
import { useCallback, useEffect, useState } from 'react';
import { fmtCompact, fmtDate, fmtMoney, pct } from './constants';
import { errMsg, sch } from './scholarshipService';
import type { TabProps } from './types';
import { Badge, Donut, Empty, Field, Icon, Modal, Skel, useUI } from './ui';

const BLANK = { id: 0, name: '', donor: '', total_amount: 0, received_date: '', note: '', status: 'active' };

export default function FundsTab({ meta, tick, refresh }: TabProps) {
    const { toast, confirm } = useUI();
    const [list, setList] = useState<any[] | null>(null);
    const [edit, setEdit] = useState<typeof BLANK | null>(null);
    const [dep, setDep] = useState<any>(null);
    const [amount, setAmount] = useState(0);
    const [note, setNote] = useState('');
    const manage = meta.permissions.manage;

    const load = useCallback(() => { setList(null); sch.funds().then(setList).catch((e) => toast('error', 'Không tải được quỹ', errMsg(e))); }, []);
    useEffect(() => { load(); }, [load, tick]);
    const total = (k: string) => (list ?? []).filter((f) => f.status === 'active').reduce((a, f) => a + Number(f[k]), 0);

    const save = async () => {
        try { const r = await sch.saveFund({ ...edit, id: edit!.id || undefined, donor: edit!.donor || null, received_date: edit!.received_date || null, note: edit!.note || null }); toast('success', r.message); setEdit(null); refresh(); }
        catch (e) { toast('error', 'Không lưu được', errMsg(e)); }
    };
    const deposit = async () => {
        try { const r = await sch.depositFund(dep.id, amount, note); toast('success', r.message); setDep(null); setAmount(0); setNote(''); refresh(); } catch (e) { toast('error', 'Không ghi nhận được', errMsg(e)); }
    };
    const remove = async (f: any) => {
        if (!(await confirm({ title: 'Xóa nguồn quỹ?', text: f.name, okLabel: 'Xóa', tone: 'danger' }))) return;
        try { const r = await sch.deleteFund(f.id); toast('success', r.message); refresh(); } catch (e) { toast('error', 'Không xóa được', errMsg(e)); }
    };

    return (
        <div className="sc-stack">
            <div className="sc-cols">
                <section className="sc-card"><div className="sc-card-h"><h3>Tổng quan nguồn quỹ</h3>{manage && <button className="sc-btn sm primary" onClick={() => setEdit({ ...BLANK })}><Icon n="plus" />Thêm nguồn quỹ</button>}</div>
                    <div className="sc-card-b">{!list ? <Skel h={120} /> : (
                        <div className="sc-kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
                            {[['Tổng quỹ', total('total_amount')], ['Đã cam kết chi', total('committed')], ['Đã chi thực tế', total('paid')], ['Còn khả dụng', total('available')]].map(([l, v]) => <div key={String(l)} className="sc-kpi"><div><b style={{ fontSize: 18 }}>{fmtCompact(Number(v))}đ</b><span>{l}</span></div></div>)}</div>)}</div></section>
                <section className="sc-card"><div className="sc-card-h"><h3>Cơ cấu nguồn quỹ</h3></div><div className="sc-card-b">
                    {list && list.length ? <Donut parts={list.filter((f) => f.status === 'active').map((f, i) => ({ label: `${f.name}: ${fmtCompact(Number(f.total_amount))}đ`, value: Number(f.total_amount), color: ['#0b6bb0', '#14a3a8', '#7a5bd0', '#e0a106', '#e8743b'][i % 5] }))} /> : <Empty text="Chưa có nguồn quỹ" />}</div></section>
            </div>

            {!list ? <Skel h={200} /> : !list.length ? <section className="sc-card"><Empty icon="coin" text="Chưa có nguồn quỹ nào" /></section> : (
                <div className="sc-pgrid">
                    {list.map((f) => {
                        const used = pct(Number(f.committed), Number(f.total_amount)); const low = f.status === 'active' && Number(f.total_amount) > 0 && 100 - used < meta.settings.low_fund_pct;
                        return (
                            <article key={f.id} className="sc-prog" style={{ borderTopColor: low ? 'var(--s4)' : undefined, opacity: f.status === 'closed' ? 0.7 : 1 }}>
                                <header><div style={{ flex: 1 }}><b>{f.name}</b><small>{f.donor ?? '—'}{f.received_date ? ` · nhận ${fmtDate(f.received_date)}` : ''}</small></div>
                                    <Badge tone={f.status === 'active' ? (low ? 'bad' : 'ok') : 'mute'}>{f.status === 'active' ? (low ? 'Sắp hết' : 'Đang dùng') : 'Đã đóng'}</Badge></header>
                                <div className="body">
                                    <div className="sc-amount">{fmtMoney(f.available)}<small>còn khả dụng</small></div>
                                    <div><div className={`sc-meter ${low ? 'bad' : 'gold'}`}><i style={{ width: `${used}%` }} /></div>
                                        <small style={{ color: 'var(--muted)' }}>Cam kết {fmtMoney(f.committed)} / tổng {fmtMoney(f.total_amount)} ({used}%)</small></div>
                                    <small style={{ color: 'var(--muted)' }}>Đã chi thực tế {fmtMoney(f.paid)} · {f.programs} chương trình sử dụng{f.note ? ` · ${f.note}` : ''}</small>
                                </div>
                                {manage && <footer><button className="sc-btn sm primary" onClick={() => { setDep(f); setAmount(0); setNote(''); }}><Icon n="plus" />Ghi nhận đóng góp</button>
                                    <button className="sc-btn sm ghost" onClick={() => setEdit({ id: f.id, name: f.name, donor: f.donor ?? '', total_amount: Number(f.total_amount), received_date: f.received_date ?? '', note: f.note ?? '', status: f.status })}><Icon n="edit" />Sửa</button>
                                    {!f.programs && <button className="sc-btn sm ghost" onClick={() => remove(f)}><Icon n="trash" /></button>}</footer>}
                            </article>);
                    })}
                </div>)}
            {!manage && <div className="sc-hint-box">Việc thêm, sửa nguồn quỹ và ghi nhận đóng góp do Ban giám hiệu thực hiện. Kế toán theo dõi số dư và mức sử dụng.</div>}

            {edit && (
                <Modal title={edit.id ? 'Sửa nguồn quỹ' : 'Thêm nguồn quỹ'} onClose={() => setEdit(null)} footer={<><button className="sc-btn" onClick={() => setEdit(null)}>Hủy</button><button className="sc-btn primary" disabled={edit.name.trim().length < 3} onClick={save}>Lưu</button></>}>
                    <Field label="Tên nguồn quỹ *"><input className="sc-input" value={edit.name} maxLength={120} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
                    <div className="sc-grid2"><Field label="Nhà tài trợ / đơn vị"><input className="sc-input" value={edit.donor} maxLength={120} onChange={(e) => setEdit({ ...edit, donor: e.target.value })} /></Field>
                        <Field label="Ngày nhận"><input type="date" className="sc-input" value={edit.received_date} onChange={(e) => setEdit({ ...edit, received_date: e.target.value })} /></Field></div>
                    <div className="sc-grid2"><Field label="Tổng quỹ (đồng)"><input type="number" min={0} className="sc-input" value={edit.total_amount} onChange={(e) => setEdit({ ...edit, total_amount: Number(e.target.value) })} /></Field>
                        <Field label="Trạng thái"><select className="sc-select" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}><option value="active">Đang dùng</option><option value="closed">Đã đóng</option></select></Field></div>
                    <Field label="Ghi chú"><input className="sc-input" value={edit.note} maxLength={255} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
                </Modal>)}
            {dep && (
                <Modal title={`Ghi nhận đóng góp – ${dep.name}`} onClose={() => setDep(null)} footer={<><button className="sc-btn" onClick={() => setDep(null)}>Hủy</button><button className="sc-btn primary" disabled={amount <= 0} onClick={deposit}>Ghi nhận</button></>}>
                    <Field label="Số tiền (đồng) *"><input type="number" min={1} className="sc-input" autoFocus value={amount || ''} onChange={(e) => setAmount(Number(e.target.value))} /></Field>
                    <Field label="Ghi chú"><input className="sc-input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="VD: Đóng góp đợt 2 của Ban liên lạc cựu học sinh" /></Field>
                </Modal>)}
        </div>
    );
}