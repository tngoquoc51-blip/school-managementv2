'use client';
import { useState } from 'react';
import { api, KtError, Line, Meta, Plan, STATUS, Toast, vnd } from '../_lib/bd';

type Form = { id?: number; kind: 'revenue' | 'expense'; category: string; name: string; planned: string; note: string };

export default function PlanTab({ plan, year, meta, reload, toast }: { plan: Plan | null; year: { id: number; label: string }; meta: Meta; reload: () => void; toast: Toast }) {
    const [form, setForm] = useState<Form | null>(null);
    const [busy, setBusy] = useState(false);
    const run = async (fn: () => Promise<any>, ok: string) => { setBusy(true); try { await fn(); toast(ok, 'ok'); reload(); setForm(null); } catch (e) { toast((e as KtError).message, 'err', 'Không thực hiện được'); } setBusy(false); };

    if (!plan) return (
        <section className="bd-card"><h3>Chưa có bản dự toán năm học {year.label}</h3>
            <p>Hệ thống sẽ tạo sẵn các dòng thu theo hóa đơn / biểu phí hiện có và các dòng chi theo tỷ lệ gợi ý. Kế toán chỉnh lại trước khi trình Ban Giám hiệu.</p>
            <button className="bd-btn pri" disabled={busy} onClick={() => run(() => api('budget/plan', { method: 'POST', body: { year_id: year.id } }), 'Đã tạo bản dự toán')}>Tạo bản dự toán năm {year.label}</button></section>);

    const editable = plan.status === 'draft' || plan.status === 'rejected';
    const T = plan.totals;
    const act = (action: string, ok: string, ask?: string) => {
        let reason: string | undefined;
        if (ask) { const r = window.prompt(ask); if (!r || !r.trim()) return; reason = r.trim(); }
        run(() => api(`budget/plan/${plan.id}/transition`, { method: 'POST', body: { action, reason } }), ok);
    };
    const rows = (kind: 'revenue' | 'expense') => plan.lines.filter((l) => l.kind === kind);
    const section = (kind: 'revenue' | 'expense', title: string) => (
        <>
            <tr className="sec"><td colSpan={editable ? 6 : 5}>{title}</td></tr>
            {rows(kind).map((l: Line) => (
                <tr key={l.id}>
                    <td><b>{l.name}</b>{l.note && <small style={{ display: 'block', color: '#5b7480' }}>{l.note}</small>}</td>
                    <td>{(kind === 'revenue' ? meta.revenue_categories : meta.expense_categories)[l.category] ?? l.category}</td>
                    <td className="n">{vnd(l.planned)}</td><td className="n">{vnd(l.actual)}</td>
                    <td><div className="bd-prog"><i className={l.pct >= 100 && kind === 'expense' ? 'bad' : l.pct >= 80 && kind === 'expense' ? 'warn' : ''} style={{ width: `${Math.min(100, l.pct)}%` }} /></div><small>{l.pct}%</small></td>
                    {editable && <td className="n"><button className="bd-btn sm" onClick={() => setForm({ id: l.id, kind: l.kind, category: l.category, name: l.name, planned: String(l.planned), note: l.note ?? '' })}>Sửa</button>{' '}
                        <button className="bd-btn sm bad" onClick={() => confirm(`Xóa dòng "${l.name}"?`) && run(() => api(`budget/plan/${plan.id}/lines/${l.id}`, { method: 'DELETE' }), 'Đã xóa dòng')}>Xóa</button></td>}
                </tr>))}
            {!rows(kind).length && <tr><td colSpan={editable ? 6 : 5} style={{ color: '#5b7480' }}>Chưa có dòng nào.</td></tr>}
        </>);

    const save = (e: React.FormEvent) => {
        e.preventDefault(); if (!form) return;
        const body = { kind: form.kind, category: form.category, name: form.name.trim(), planned: Number(form.planned.replace(/\D/g, '')) || 0, note: form.note || null };
        if (!body.name) { toast('Nhập tên khoản.', 'err'); return; }
        run(() => api(`budget/plan/${plan.id}/lines${form.id ? '/' + form.id : ''}`, { method: form.id ? 'PUT' : 'POST', body }), 'Đã lưu dòng dự toán');
    };
    const cats = form ? (form.kind === 'revenue' ? meta.revenue_categories : meta.expense_categories) : {};

    return (
        <>
            <section className="bd-card" style={{ marginBottom: 18 }}>
                <div className="bd-bar"><div><h3 style={{ margin: 0 }}>{plan.name}</h3><p style={{ margin: 0 }}>Mã {plan.code}{plan.submitted_by ? ` · trình bởi ${plan.submitted_by}` : ''}{plan.decided_by ? ` · xử lý bởi ${plan.decided_by}` : ''}</p></div>
                    <span className={`bd-pill ${STATUS[plan.status].tone}`}>{STATUS[plan.status].label}</span><span className="bd-grow" />
                    {editable && <button className="bd-btn pri" disabled={busy} onClick={() => act('submit', 'Đã trình duyệt')}>Trình duyệt</button>}
                    {plan.status === 'submitted' && meta.can_approve && <><button className="bd-btn pri" disabled={busy} onClick={() => confirm('Phê duyệt bản dự toán này?') && act('approve', 'Đã phê duyệt')}>Phê duyệt</button><button className="bd-btn bad" disabled={busy} onClick={() => act('reject', 'Đã từ chối', 'Lý do từ chối:')}>Từ chối</button></>}
                    {plan.status === 'approved' && meta.can_approve && <><button className="bd-btn" disabled={busy} onClick={() => act('reopen', 'Đã mở lại', 'Lý do mở lại để chỉnh sửa:')}>Mở lại</button><button className="bd-btn" disabled={busy} onClick={() => confirm('Khóa sổ sẽ không cho lập thêm phiếu chi. Tiếp tục?') && act('lock', 'Đã khóa sổ')}>Khóa sổ</button></>}
                </div>
                {plan.status === 'rejected' && <div className="bd-alert bad">⛔ Bị từ chối: {plan.reject_reason}</div>}
                {plan.status === 'submitted' && !meta.can_approve && <div className="bd-note">Bản dự toán đang chờ Hiệu trưởng / Phó hiệu trưởng phê duyệt.</div>}
                <div className="bd-bar" style={{ marginBottom: 0, gap: 28 }}>
                    <span>Tổng thu dự toán: <b>{vnd(T.rev_planned)}</b></span><span>Tổng chi dự toán: <b>{vnd(T.exp_planned)}</b></span>
                    <span>Chênh lệch dự kiến: <b style={{ color: T.rev_planned - T.exp_planned >= 0 ? '#059669' : '#dc2626' }}>{vnd(T.rev_planned - T.exp_planned)}</b></span>
                </div>
            </section>
            {editable && <div className="bd-bar"><button className="bd-btn pri" onClick={() => setForm({ kind: 'revenue', category: 'tuition', name: '', planned: '', note: '' })}>＋ Dòng thu</button><button className="bd-btn pri" onClick={() => setForm({ kind: 'expense', category: 'facility', name: '', planned: '', note: '' })}>＋ Dòng chi</button></div>}
            <div className="bd-tbl"><table>
                <thead><tr><th>Khoản</th><th>Nhóm</th><th className="n">Dự toán</th><th className="n">Thực hiện</th><th>Tiến độ</th>{editable && <th className="n">Thao tác</th>}</tr></thead>
                <tbody>{section('revenue', 'A. Các khoản thu (thực hiện = số đã thu)')}{section('expense', 'B. Các khoản chi (thực hiện = phiếu chi đã duyệt)')}
                <tr className="tot"><td colSpan={2}>Cân đối thực hiện</td><td className="n">{vnd(T.rev_planned - T.exp_planned)}</td><td className="n">{vnd(T.rev_actual - T.exp_actual)}</td><td colSpan={editable ? 2 : 1} /></tr></tbody></table></div>
            {form && (
                <div className="bd-ov" onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}>
                    <form className="bd-modal bd-f" onSubmit={save}>
                        <h2>{form.id ? 'Sửa' : 'Thêm'} dòng {form.kind === 'revenue' ? 'thu' : 'chi'}</h2>
                        <label>Nhóm<select className="bd-sel" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{Object.entries(cats).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                        <label>Tên khoản<input className="bd-in" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></label>
                        <label>Số tiền dự toán (đồng)<input className="bd-in" inputMode="numeric" value={form.planned ? Number(form.planned.replace(/\D/g, '')).toLocaleString('vi-VN') : ''} onChange={(e) => setForm({ ...form, planned: e.target.value })} /></label>
                        <label>Ghi chú<input className="bd-in" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
                        <div className="bd-acts"><button className="bd-btn pri" disabled={busy}>Lưu</button><button type="button" className="bd-btn" onClick={() => setForm(null)}>Hủy</button></div>
                    </form>
                </div>)}
        </>
    );
}