'use client';
import { useCallback, useEffect, useState } from 'react';
import { METHOD, PAY_STATUS, fmtDT, fmtDate, fmtMoney } from './constants';
import PayModal from './PayModal';
import { errMsg, sch } from './scholarshipService';
import type { Paged, TabProps } from './types';
import { Avatar, Badge, Empty, Field, Icon, Modal, Pager, SkelRows, useUI } from './ui';

const TABS: [string, string][] = [['scheduled', 'Chờ chi'], ['overdue', 'Quá hạn'], ['due', 'Đến hạn 7 ngày'], ['paid', 'Đã chi'], ['cancelled', 'Đã hủy'], ['', 'Tất cả']];

export default function PayoutsTab({ meta, yearId, tick, refresh, filter }: TabProps) {
    const { toast } = useUI();
    const [f, setF] = useState({ q: '', status: 'scheduled', program_id: '', method: '', from: '', to: '', ...(filter ?? {}) });
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ summary: any; list: Paged<any> } | null>(null);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [pay, setPay] = useState<{ ids: number[]; total: number; student?: string } | null>(null);
    const [cancel, setCancel] = useState<any>(null);
    const [note, setNote] = useState('');

    useEffect(() => { if (filter) { setF((s) => ({ ...s, ...filter, status: filter.status ?? '' })); setPage(1); setSel(new Set()); } }, [filter]);
    const load = useCallback(() => { setData(null); sch.payouts({ ...f, year_id: yearId, page, per_page: 15 }).then(setData).catch((e) => toast('error', 'Không tải được khoản chi', errMsg(e))); }, [f, yearId, page]);
    useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [load, tick]);
    const set = (k: string, v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); setSel(new Set()); };
    const s = data?.summary; const rows = data?.list.data ?? [];
    const payable = rows.filter((r) => r.status === 'scheduled' && r.award_status === 'active');
    const chosen = rows.filter((r) => sel.has(r.id));
    const doCancel = async () => {
        try { const r = await sch.cancelPayout(cancel.id, note); toast('success', r.message); setCancel(null); setNote(''); refresh(); } catch (e) { toast('error', 'Không hủy được', errMsg(e)); }
    };

    return (
        <section className="sc-card">
            <div className="sc-card-h"><h3>Chi trả học bổng & hỗ trợ</h3>
                <button className="sc-btn sm" onClick={() => sch.exportCsv('payouts', { ...f, year_id: yearId }).then(() => toast('success', 'Đã xuất bảng kê chi')).catch((e) => toast('error', 'Xuất thất bại', errMsg(e)))}><Icon n="download" />Xuất bảng kê chi</button></div>
            {s && <div className="sc-kpis" style={{ padding: '16px 18px 0' }}>
                <div className="sc-kpi"><div><b style={{ fontSize: 20 }}>{fmtMoney(s.scheduled)}</b><span>Chờ chi ({s.scheduled_n ?? 0} khoản)</span></div></div>
                <div className="sc-kpi"><div><b style={{ fontSize: 20, color: Number(s.overdue_n) ? 'var(--bad)' : undefined }}>{fmtMoney(s.overdue)}</b><span>Quá hạn ({s.overdue_n ?? 0} khoản)</span></div></div>
                <div className="sc-kpi"><div><b style={{ fontSize: 20, color: 'var(--ok)' }}>{fmtMoney(s.paid)}</b><span>Đã chi ({s.paid_n ?? 0} khoản)</span></div></div></div>}
            <div className="sc-chips" style={{ padding: '14px 18px 0' }}>{TABS.map(([k, l]) => <button key={k} className={`sc-chip ${f.status === k ? 'on' : ''}`} onClick={() => set('status', k)}>{l}</button>)}</div>
            <div className="sc-filters">
                <input className="sc-input" placeholder="Tìm tên hoặc mã học sinh…" value={f.q} onChange={(e) => set('q', e.target.value)} />
                <select className="sc-select" value={f.program_id} onChange={(e) => set('program_id', e.target.value)}><option value="">Mọi chương trình</option>{meta.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <select className="sc-select" value={f.method} onChange={(e) => set('method', e.target.value)}><option value="">Mọi hình thức</option>{Object.entries(METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                <input type="date" className="sc-input" style={{ width: 148 }} value={f.from} onChange={(e) => set('from', e.target.value)} title="Hạn chi từ ngày" />
                <input type="date" className="sc-input" style={{ width: 148 }} value={f.to} onChange={(e) => set('to', e.target.value)} title="Hạn chi đến ngày" />
            </div>
            {!data ? <SkelRows /> : !rows.length ? <Empty icon="wallet" text="Không có khoản chi nào ở mục này" /> : (
                <div className="sc-table-wrap"><table className="sc-table">
                    <thead><tr><th style={{ width: 34 }}><input type="checkbox" checked={payable.length > 0 && payable.every((r) => sel.has(r.id))} onChange={() => setSel(payable.every((r) => sel.has(r.id)) ? new Set() : new Set(payable.map((r) => r.id)))} aria-label="Chọn tất cả" /></th>
                        <th>Học sinh</th><th>Chương trình</th><th>Đợt</th><th>Hạn chi</th><th className="num">Số tiền</th><th>Hình thức</th><th>Trạng thái</th><th /></tr></thead>
                    <tbody>{rows.map((r) => {
                        const late = r.status === 'scheduled' && r.due_date < new Date().toISOString().slice(0, 10);
                        return (
                            <tr key={r.id}>
                                <td><input type="checkbox" disabled={!(r.status === 'scheduled' && r.award_status === 'active')} checked={sel.has(r.id)} onChange={() => setSel((x) => { const n = new Set(x); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} /></td>
                                <td><div className="sc-cell"><Avatar name={r.student_name} /><div>{r.student_name}<small>{r.student_code} · {r.class_name ?? '—'}</small></div></div></td>
                                <td>{r.program_name}</td><td>Đợt {r.installment_no}</td>
                                <td style={{ color: late ? 'var(--bad)' : undefined, fontWeight: late ? 700 : undefined }}>{fmtDate(r.due_date)}{late && <small style={{ display: 'block' }}>Quá hạn</small>}</td>
                                <td className="num sc-money">{fmtMoney(r.amount)}</td>
                                <td>{r.method ? METHOD[r.method as keyof typeof METHOD] : '—'}{r.paid_at && <small style={{ display: 'block', color: 'var(--muted)' }}>{fmtDT(r.paid_at)}</small>}</td>
                                <td><Badge tone={PAY_STATUS[r.status].tone}>{PAY_STATUS[r.status].label}</Badge>{r.award_status !== 'active' && r.status === 'scheduled' && <small style={{ display: 'block', color: 'var(--bad)' }}>Suất đang {r.award_status === 'suspended' ? 'tạm dừng' : 'đóng'}</small>}</td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                    {r.status === 'scheduled' && r.award_status === 'active' && <button className="sc-btn sm primary" onClick={() => setPay({ ids: [r.id], total: Number(r.amount), student: r.student_name })}>Chi</button>}
                                    {r.status === 'scheduled' && meta.permissions.manage && <button className="sc-x" onClick={() => { setCancel(r); setNote(''); }} aria-label="Hủy khoản chi" style={{ display: 'inline-grid' }}><Icon n="x" /></button>}</td></tr>);
                    })}</tbody></table></div>)}
            {data && <Pager page={data.list.current_page} last={data.list.last_page} total={data.list.total} onPage={setPage} />}
            {chosen.length > 0 && <div className="sc-bulkbar"><b>Đã chọn {chosen.length} khoản · {fmtMoney(chosen.reduce((a, r) => a + Number(r.amount), 0))}</b>
                <button className="sc-btn sm primary" onClick={() => setPay({ ids: chosen.map((r) => r.id), total: chosen.reduce((a, r) => a + Number(r.amount), 0) })}><Icon n="send" />Chi hàng loạt</button>
                <button className="sc-btn sm" onClick={() => setSel(new Set())}>Bỏ chọn</button></div>}
            {pay && <PayModal ids={pay.ids} total={pay.total} student={pay.student} settings={meta.settings} onClose={() => setPay(null)} onDone={() => { setSel(new Set()); refresh(); }} />}
            {cancel && <Modal title="Hủy khoản chi" onClose={() => setCancel(null)} footer={<><button className="sc-btn" onClick={() => setCancel(null)}>Đóng</button><button className="sc-btn danger" disabled={note.trim().length < 3} onClick={doCancel}>Hủy khoản chi</button></>}>
                <div className="sc-hint-box">{cancel.student_name} · đợt {cancel.installment_no} · {fmtMoney(cancel.amount)}</div><Field label="Lý do hủy *"><input className="sc-input" autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} /></Field></Modal>}
        </section>
    );
}