'use client';
import { useEffect, useState } from 'react';
import { api, downloadCsv, fmtDate, KtError, Meta, Plan, qs, STATUS, Toast, vnd } from '../_lib/bd';

type Row = { id: number; voucher_no: string; spent_at: string; amount: number; payee: string | null; description: string; status: string; line_id: number; line_name: string; reject_reason: string | null; created_by: string | null };
const blank = { line_id: '', spent_at: new Date().toISOString().slice(0, 10), amount: '', payee: '', description: '' };

export default function ExpensesTab({ plan, meta, tick, reload, toast }: { plan: Plan | null; meta: Meta; tick: number; reload: () => void; toast: Toast }) {
    const [rows, setRows] = useState<Row[]>([]);
    const [info, setInfo] = useState<{ total: number; page: number; pages: number; sum: number }>({ total: 0, page: 1, pages: 1, sum: 0 });
    const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
    const [form, setForm] = useState<(typeof blank & { id?: number }) | null>(null);
    const [busy, setBusy] = useState(false); const [n, setN] = useState(0);
    const planId = plan?.id;
    const lines = plan?.lines.filter((l) => l.kind === 'expense') ?? [];

    useEffect(() => {
        if (!planId) return;
        const t = setTimeout(() => api<{ items: Row[]; meta: any }>(`budget/plan/${planId}/expenses${qs({ q, status, page, per: 15 })}`).then((d) => { setRows(d.items); setInfo(d.meta); }).catch((e) => toast(e.message, 'err')), 200);
        return () => clearTimeout(t);
    }, [planId, q, status, page, tick, n, toast]);
    useEffect(() => setPage(1), [q, status]);

    if (!plan) return <div className="bd-card bd-empty">Hãy tạo bản dự toán trước khi lập phiếu chi.</div>;
    const canCreate = plan.status === 'approved';
    const done = (ok: string) => { toast(ok, 'ok'); setN((x) => x + 1); reload(); setForm(null); };
    const fail = (e: unknown) => toast((e as KtError).message, 'err', 'Không thực hiện được');

    const save = async (e: React.FormEvent) => {
        e.preventDefault(); if (!form) return;
        const body = { line_id: Number(form.line_id), spent_at: form.spent_at, amount: Number(String(form.amount).replace(/\D/g, '')), payee: form.payee || null, description: form.description.trim() };
        if (!body.line_id || !body.amount || !body.description) { toast('Chọn dòng chi, nhập số tiền và nội dung.', 'err', 'Thiếu thông tin'); return; }
        setBusy(true);
        try { await api(`budget/plan/${plan.id}/expenses${form.id ? '/' + form.id : ''}`, { method: form.id ? 'PUT' : 'POST', body }); done(form.id ? 'Đã cập nhật phiếu chi' : 'Đã lập phiếu chi, chờ duyệt'); } catch (er) { fail(er); }
        setBusy(false);
    };
    const decide = async (r: Row, decision: 'approve' | 'reject') => {
        let reason: string | undefined;
        if (decision === 'reject') { const x = window.prompt('Lý do từ chối phiếu ' + r.voucher_no + ':'); if (!x || !x.trim()) return; reason = x.trim(); }
        setBusy(true);
        try { await api(`budget/plan/${plan.id}/expenses/${r.id}/decide`, { method: 'POST', body: { decision, reason } }); done(decision === 'approve' ? 'Đã duyệt phiếu chi' : 'Đã từ chối phiếu chi'); }
        catch (er) {
            const m = (er as KtError).message;
            if (decision === 'approve' && m.includes('vượt') && confirm(m + '\n\nDuyệt vượt dự toán?')) { try { await api(`budget/plan/${plan.id}/expenses/${r.id}/decide`, { method: 'POST', body: { decision, force: true } }); done('Đã duyệt vượt dự toán'); } catch (e2) { fail(e2); } }
            else fail(er);
        }
        setBusy(false);
    };
    const del = async (r: Row) => { if (!confirm(`Xóa phiếu chi ${r.voucher_no}?`)) return; try { await api(`budget/plan/${plan.id}/expenses/${r.id}`, { method: 'DELETE' }); done('Đã xóa phiếu chi'); } catch (er) { fail(er); } };
    const tone = (s: string) => (s === 'approved' ? 'green' : s === 'rejected' ? 'red' : 'amber');
    const label = (s: string) => (s === 'approved' ? 'Đã duyệt' : s === 'rejected' ? 'Từ chối' : STATUS.pending.label);

    return (
        <>
            {!canCreate && <div className="bd-note w">Chỉ lập được phiếu chi khi bản dự toán đã được phê duyệt (hiện: {STATUS[plan.status].label}).</div>}
            <div className="bd-bar">
                <input className="bd-in" style={{ minWidth: 240 }} placeholder="Tìm số phiếu, nội dung, người nhận…" value={q} onChange={(e) => setQ(e.target.value)} />
                <select className="bd-sel" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Mọi trạng thái</option><option value="pending">Chờ duyệt</option><option value="approved">Đã duyệt</option><option value="rejected">Từ chối</option></select>
                <span className="bd-grow" /><span>Tổng lọc: <b>{vnd(info.sum)}</b></span>
                <button className="bd-btn" onClick={() => downloadCsv('phieu-chi.csv', [['Số phiếu', 'Ngày', 'Khoản chi', 'Nội dung', 'Người nhận', 'Số tiền', 'Trạng thái'], ...rows.map((r) => [r.voucher_no, fmtDate(r.spent_at), r.line_name, r.description, r.payee ?? '', r.amount, label(r.status)])])}>Xuất CSV</button>
                <button className="bd-btn pri" disabled={!canCreate} onClick={() => setForm({ ...blank, line_id: String(lines[0]?.id ?? '') })}>＋ Lập phiếu chi</button>
            </div>
            <div className="bd-tbl"><table>
                <thead><tr><th>Số phiếu</th><th>Ngày</th><th>Khoản chi</th><th>Nội dung</th><th className="n">Số tiền</th><th>Trạng thái</th><th className="n">Thao tác</th></tr></thead>
                <tbody>{rows.map((r) => (
                    <tr key={r.id}><td><b>{r.voucher_no}</b></td><td>{fmtDate(r.spent_at)}</td><td>{r.line_name}</td>
                        <td>{r.description}{r.payee && <small style={{ display: 'block', color: '#5b7480' }}>Người nhận: {r.payee}</small>}{r.reject_reason && <small style={{ display: 'block', color: '#b91c1c' }}>Từ chối: {r.reject_reason}</small>}</td>
                        <td className="n">{vnd(r.amount)}</td><td><span className={`bd-pill ${tone(r.status)}`}>{label(r.status)}</span></td>
                        <td className="n">
                            {r.status === 'pending' && meta.can_approve && <><button className="bd-btn sm pri" disabled={busy} onClick={() => decide(r, 'approve')}>Duyệt</button>{' '}<button className="bd-btn sm bad" disabled={busy} onClick={() => decide(r, 'reject')}>Từ chối</button>{' '}</>}
                            {r.status !== 'approved' && <><button className="bd-btn sm" onClick={() => setForm({ id: r.id, line_id: String(r.line_id), spent_at: r.spent_at.slice(0, 10), amount: String(r.amount), payee: r.payee ?? '', description: r.description })}>Sửa</button>{' '}<button className="bd-btn sm bad" onClick={() => del(r)}>Xóa</button></>}
                        </td></tr>))}</tbody></table>
                {!rows.length && <div className="bd-empty">Chưa có phiếu chi phù hợp.</div>}</div>
            {info.pages > 1 && <div className="bd-bar" style={{ justifyContent: 'center', marginTop: 14 }}><button className="bd-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Trước</button><span>Trang {info.page}/{info.pages} · {info.total} phiếu</span><button className="bd-btn" disabled={page >= info.pages} onClick={() => setPage(page + 1)}>Sau ›</button></div>}
            {form && (
                <div className="bd-ov" onMouseDown={(e) => e.target === e.currentTarget && setForm(null)}>
                    <form className="bd-modal bd-f" onSubmit={save}>
                        <h2>{form.id ? 'Sửa phiếu chi' : 'Lập phiếu chi'}</h2>
                        <label>Khoản chi theo dự toán<select className="bd-sel" value={form.line_id} onChange={(e) => setForm({ ...form, line_id: e.target.value })}>{lines.map((l) => <option key={l.id} value={l.id}>{l.name} — còn {vnd(Math.max(0, l.planned - l.actual))}</option>)}</select></label>
                        <div className="r2"><label>Ngày chi<input className="bd-in" type="date" value={form.spent_at} onChange={(e) => setForm({ ...form, spent_at: e.target.value })} /></label>
                            <label>Số tiền (đồng)<input className="bd-in" inputMode="numeric" value={form.amount ? Number(String(form.amount).replace(/\D/g, '')).toLocaleString('vi-VN') : ''} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label></div>
                        <label>Người / đơn vị nhận<input className="bd-in" value={form.payee} onChange={(e) => setForm({ ...form, payee: e.target.value })} /></label>
                        <label>Nội dung chi<input className="bd-in" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} autoFocus /></label>
                        <div className="bd-acts"><button className="bd-btn pri" disabled={busy}>Lưu phiếu</button><button type="button" className="bd-btn" onClick={() => setForm(null)}>Hủy</button></div>
                    </form>
                </div>)}
        </>
    );
}