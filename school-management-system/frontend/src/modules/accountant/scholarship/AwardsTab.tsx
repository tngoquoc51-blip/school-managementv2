'use client';
import { useCallback, useEffect, useState } from 'react';
import { AWARD_STATUS, METHOD, PAY_STATUS, fmtDT, fmtDate, fmtMoney, pct } from './constants';
import PayModal from './PayModal';
import { errMsg, sch } from './scholarshipService';
import type { Paged, TabProps } from './types';
import { Avatar, Badge, Drawer, Empty, Field, Icon, Pager, SkelRows, useUI } from './ui';

export default function AwardsTab({ meta, yearId, tick, refresh, openStudent, openApp, filter }: TabProps) {
    const { toast } = useUI();
    const [f, setF] = useState({ q: '', program_id: '', status: '', grade: '', ...(filter ?? {}) });
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ summary: any; list: Paged<any> } | null>(null);
    const [open, setOpen] = useState<number | null>(null);

    const load = useCallback(() => { setData(null); sch.awards({ ...f, year_id: yearId, page, per_page: 15 }).then(setData).catch((e) => toast('error', 'Không tải được danh sách', errMsg(e))); }, [f, yearId, page]);
    useEffect(() => { const t = setTimeout(load, f.q ? 300 : 0); return () => clearTimeout(t); }, [load, tick]);
    const set = (k: string, v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); };
    const s = data?.summary;

    return (
        <section className="sc-card">
            <div className="sc-card-h"><h3>Suất đã cấp & học sinh thụ hưởng</h3>
                <button className="sc-btn sm" onClick={() => sch.exportCsv('awards', { year_id: yearId }).then(() => toast('success', 'Đã xuất file CSV')).catch((e) => toast('error', 'Xuất thất bại', errMsg(e)))}><Icon n="download" />Xuất CSV</button></div>
            {s && <div className="sc-kpis" style={{ padding: '16px 18px 0' }}>
                {[['Tổng số suất', s.n], ['Đang cấp', s.active ?? 0], ['Tạm dừng', s.suspended ?? 0], ['Đã thu hồi', s.revoked ?? 0], ['Tổng kinh phí', fmtMoney(s.total)]].map(([l, v]) => <div key={String(l)} className="sc-kpi"><div><b style={{ fontSize: 20 }}>{v}</b><span>{l}</span></div></div>)}</div>}
            <div className="sc-filters">
                <input className="sc-input" placeholder="Tìm tên hoặc mã học sinh…" value={f.q} onChange={(e) => set('q', e.target.value)} />
                <select className="sc-select" value={f.program_id} onChange={(e) => set('program_id', e.target.value)}><option value="">Mọi chương trình</option>{meta.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
                <select className="sc-select" value={f.status} onChange={(e) => set('status', e.target.value)}><option value="">Mọi trạng thái</option>{Object.entries(AWARD_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                <select className="sc-select" value={f.grade} onChange={(e) => set('grade', e.target.value)}><option value="">Mọi khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>
            </div>
            {!data ? <SkelRows /> : !data.list.data.length ? <Empty icon="award" text="Chưa có suất nào được cấp" /> : (
                <div className="sc-table-wrap"><table className="sc-table">
                    <thead><tr><th>Học sinh</th><th>Chương trình</th><th className="num">Số tiền</th><th style={{ width: 170 }}>Đã chi</th><th>Bắt đầu</th><th>Trạng thái</th></tr></thead>
                    <tbody>{data.list.data.map((a) => (
                        <tr key={a.id} className="row" onClick={() => setOpen(a.id)}>
                            <td><div className="sc-cell"><Avatar name={a.student_name} /><div>{a.student_name}<small>{a.student_code} · {a.class_name ?? '—'}</small></div></div></td>
                            <td>{a.program_name}</td><td className="num sc-money">{fmtMoney(a.amount)}</td>
                            <td><div className={`sc-meter ${Number(a.paid) >= Number(a.amount) ? 'ok' : ''}`}><i style={{ width: `${pct(Number(a.paid), Number(a.amount))}%` }} /></div><small style={{ color: 'var(--muted)' }}>{fmtMoney(a.paid)}</small></td>
                            <td>{fmtDate(a.start_date)}</td><td><Badge tone={AWARD_STATUS[a.status].tone}>{AWARD_STATUS[a.status].label}</Badge></td></tr>))}</tbody></table></div>)}
            {data && <Pager page={data.list.current_page} last={data.list.last_page} total={data.list.total} onPage={setPage} />}
            {open && <AwardDrawer id={open} meta={meta} onClose={() => setOpen(null)} onChanged={refresh} openStudent={openStudent} openApp={openApp} />}
        </section>
    );
}

function AwardDrawer({ id, meta, onClose, onChanged, openStudent, openApp }: { id: number; meta: TabProps['meta']; onClose: () => void; onChanged: () => void; openStudent: (id: number) => void; openApp: (id: number) => void }) {
    const { toast, confirm } = useUI();
    const [d, setD] = useState<any>(null);
    const [pay, setPay] = useState<any>(null);
    const [note, setNote] = useState('');
    const [mode, setMode] = useState<null | 'suspended' | 'revoked'>(null);
    const load = useCallback(() => sch.award(id).then(setD).catch((e) => { toast('error', 'Không tải được suất', errMsg(e)); onClose(); }), [id]);
    useEffect(() => { load(); }, [load]);
    if (!d) return <Drawer title="Suất học bổng" onClose={onClose}><SkelRows n={7} /></Drawer>;
    const a = d.award;

    const setStatus = async (status: string) => {
        try { const r = await sch.awardStatus(id, status, note); toast('success', r.message); setMode(null); setNote(''); load(); onChanged(); } catch (e) { toast('error', 'Thao tác không thành công', errMsg(e)); }
    };
    return (
        <Drawer title={a.program_name} onClose={onClose} sub={<div style={{ marginTop: 6 }}><Badge tone={AWARD_STATUS[a.status].tone}>{AWARD_STATUS[a.status].label}</Badge></div>}
                footer={<>
                    {a.status === 'active' && <button className="sc-btn" onClick={() => { setMode('suspended'); setNote(''); }}>Tạm dừng cấp</button>}
                    {a.status === 'suspended' && <button className="sc-btn ok" onClick={() => setStatus('active')}>Tiếp tục cấp</button>}
                    {['active', 'suspended'].includes(a.status) && meta.permissions.manage && <button className="sc-btn danger" onClick={() => { setMode('revoked'); setNote(''); }}>Thu hồi suất</button>}
                    <button className="sc-btn ghost" onClick={() => { openApp(a.application_id); onClose(); }}>Xem hồ sơ gốc</button></>}>
            <section className="sc-card"><div className="sc-card-b">
                <div className="sc-item" style={{ padding: 0, border: 0 }}><div className="grow"><b style={{ fontSize: 16 }}>{a.student_name}</b><small>{a.student_code}</small></div>
                    <button className="sc-btn sm" onClick={() => { openStudent(a.student_id); onClose(); }}>Hồ sơ học sinh</button></div>
                <p className="sc-money-lg" style={{ marginTop: 12, color: 'var(--brand-d)' }}>{fmtMoney(a.amount)}</p>
                <small style={{ color: 'var(--muted)' }}>Duyệt bởi {a.approved_by} · bắt đầu {fmtDate(a.start_date)} · {a.installments} đợt</small></div></section>
            {mode && (
                <section className="sc-card" style={{ borderColor: mode === 'revoked' ? 'var(--bad)' : 'var(--brand)' }}><div className="sc-card-h"><h3>{mode === 'revoked' ? 'Thu hồi suất' : 'Tạm dừng cấp'}</h3></div>
                    <div className="sc-card-b" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        {mode === 'revoked' && <div className="sc-note bad">Các khoản chưa chi sẽ bị hủy. Khoản đã chi giữ nguyên.</div>}
                        <Field label="Lý do *"><textarea className="sc-textarea" autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} /></Field>
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}><button className="sc-btn" onClick={() => setMode(null)}>Đóng</button>
                            <button className={`sc-btn ${mode === 'revoked' ? 'danger' : 'primary'}`} disabled={!note.trim()} onClick={() => setStatus(mode)}>Xác nhận</button></div></div></section>)}
            <section className="sc-card"><div className="sc-card-h"><h3>Lịch chi trả</h3></div><div className="sc-list">
                {d.payouts.map((p: any) => (
                    <div key={p.id} className="sc-item"><div className="grow">Đợt {p.installment_no} · hạn {fmtDate(p.due_date)}
                        <small>{p.status === 'paid' ? `Đã chi ${fmtDT(p.paid_at)} · ${METHOD[p.method as keyof typeof METHOD] ?? ''}${p.ref ? ` · ${p.ref}` : ''}` : p.note ?? 'Chưa chi'}</small></div>
                        <span className="sc-money">{fmtMoney(p.amount)}</span><Badge tone={PAY_STATUS[p.status].tone}>{PAY_STATUS[p.status].label}</Badge>
                        {p.status === 'scheduled' && a.status === 'active' && <button className="sc-btn sm primary" onClick={() => setPay(p)}>Chi</button>}</div>))}</div></section>
            <section><h3 style={{ fontSize: 14, marginBottom: 10 }}>Lịch sử</h3>
                <ul className="sc-timeline" style={{ margin: 0, padding: '0 0 0 18px' }}>{d.logs.map((l: any) => <li key={l.id}>{l.summary}<small>{l.actor_name} · {fmtDT(l.created_at)}</small></li>)}</ul></section>
            {pay && <PayModal ids={[pay.id]} total={Number(pay.amount)} student={a.student_name} settings={meta.settings} onClose={() => setPay(null)} onDone={() => { load(); onChanged(); }} />}
        </Drawer>
    );
}