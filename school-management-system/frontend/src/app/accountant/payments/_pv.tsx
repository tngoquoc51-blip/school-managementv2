'use client';
// Thư viện dùng chung cho module Phiếu chi của Kế toán (/accountant/payments)
// Dùng lại bộ giao diện của module Điểm danh (teacher/attendance/_ta) để đồng bộ phong cách.
import React, { createContext, useContext, useEffect, useState } from 'react';
import { ApiError, Btn, Confirm, Drawer, Empty, ErrorBox, Field, Ico, Loading, Modal, Pill, dt, fmtD, getToken, num, todayStr, useLoad, useTa } from '../../teacher/attendance/_ta';

export {
    Btn, Card, Confirm, Drawer, Empty, ErrorBox, Field, Ico, Loading, Modal, Pager, Pill, Seg, Switch, Tabs, TaContext,
    dt, fmtD, fmtS, longDate, monthStart, num, qs, todayStr, useDebounced, useLoad, useTa, addDays, ago,
} from '../../teacher/attendance/_ta';

/* ---------------- API: /api/v1/accountant/vouchers/... (tự nhận cả khi biến môi trường đã có /v1) ---------------- */
const ROOT = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000/api').replace(/\/+$/, '').replace(/\/v1$/, '');
export async function pv<T = any>(path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
    let res: Response;
    try {
        res = await fetch(`${ROOT}/v1/accountant/${path}`, { method: o.method || 'GET', headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: o.body !== undefined ? JSON.stringify(o.body) : undefined });
    } catch { throw new ApiError('Không kết nối được máy chủ. Hãy kiểm tra backend đang chạy.', 0); }
    let j: any = null; try { j = await res.json(); } catch { /* không phải JSON */ }
    if (res.status === 401 && typeof window !== 'undefined') window.dispatchEvent(new Event('ta-auth'));
    if (!res.ok) throw new ApiError(j?.message || (res.status === 404 ? 'Chưa có API Phiếu chi – hãy chạy `php artisan route:clear` rồi khởi động lại backend.' : 'Có lỗi xảy ra, vui lòng thử lại.'), res.status, j?.errors);
    return (j ?? {}) as T;
}
export const vc = <T = any>(path: string, o: { method?: string; body?: unknown } = {}) => pv<T>(`vouchers/${path}`.replace(/\/$/, ''), o);

/* ---------------- kiểu dữ liệu ---------------- */
export type Cat = { id: number; code: string; name: string; grp: string; color: string; is_active: boolean };
export type Meta = {
    statuses: Record<string, string>; methods: Record<string, string>; kinds: Record<string, string>; groups: Record<string, string>; categories: Cat[];
    years: { id: number; label: string; is_current: boolean }[]; year_id: number; settings: Settings; me: { username: string; name: string }; today: string;
};
export type Settings = { high_amount: number; allow_self_approve: number; sla_days: number; default_method: string; require_ref: number; budget_warn_percent: number; block_over_budget: number };
export type Can = { edit: boolean; submit: boolean; approve: boolean; reject: boolean; pay: boolean; cancel: boolean; reopen: boolean; delete: boolean; self_blocked: boolean; print: boolean };
export type Voucher = {
    id: number; code: string; status: string; status_label: string; voucher_date: string; category_id: number | null; cat_name: string | null; cat_color: string | null; cat_code: string | null;
    payee_id: number | null; payee_name: string; payee_phone: string | null; bank_name: string | null; bank_account: string | null; bank_holder: string | null; method: string; method_label: string;
    purpose: string; description: string | null; doc_no: string | null; total_amount: number; due_date: string | null; overdue: boolean; overdue_days: number; high: boolean;
    ref_type: string | null; ref_id: number | null; ref_code: string | null; requested_by: string; requested_name: string; mine: boolean; created_at: string | null; submitted_at: string | null;
    decided_name: string | null; decided_at: string | null; decide_note: string | null; paid_at: string | null; paid_by: string | null; paid_ref: string | null; paid_note: string | null; cancelled_at: string | null; cancel_note: string | null; can: Can;
};
export type Item = { id?: number; line_no?: number; description: string; qty: number; unit: string | null; unit_price: number; amount?: number; note: string | null };
export type Detail = Voucher & {
    items: Item[]; events: { id: number; action: string; from: string | null; to: string | null; actor: string; note: string | null; at: string | null }[];
    warnings: { level: 'info' | 'warn' | 'danger'; code: string; text: string }[]; budget: { amount: number; committed: number; pending: number };
    refund: { code: string; status: string; amount: number; reason: string; student: string } | null; payee: { id: number; kind: string; tax_code: string | null; email: string | null; address: string | null } | null;
};
export type Page = { total: number; page: number; per: number; pages: number };
export type Badges = { pending: number; approved: number; drafts: number; overdue: number; refundables: number };
export type PvCtx = { meta: Meta; yearId: number; setYearId: (n: number) => void; badges: Badges };
export const PvContext = createContext<PvCtx | null>(null);
export const usePv = () => { const c = useContext(PvContext); if (!c) throw new Error('PvContext'); return c; };

/* ---------------- tiền & nhãn ---------------- */
export const vnd = (n: number | null | undefined) => `${(n ?? 0).toLocaleString('vi-VN')} ₫`;
export const short = (n: number | null | undefined) => {
    const v = n ?? 0, a = Math.abs(v);
    if (a >= 1e9) return `${(v / 1e9).toFixed(2).replace('.', ',')} tỷ`;
    if (a >= 1e6) return `${(v / 1e6).toFixed(1).replace('.', ',').replace(',0', '')} tr`;
    if (a >= 1e3) return `${Math.round(v / 1e3).toLocaleString('vi-VN')} k`;
    return String(v);
};
export const ST: Record<string, { label: string; tone: string }> = {
    draft: { label: 'Nháp', tone: 'slate' }, pending: { label: 'Chờ duyệt', tone: 'amber' }, approved: { label: 'Chờ chi tiền', tone: 'sky' },
    paid: { label: 'Đã chi', tone: 'green' }, rejected: { label: 'Từ chối', tone: 'rose' }, cancelled: { label: 'Đã hủy', tone: 'slate' },
};
export const ACTION: Record<string, string> = { create: 'Lập phiếu', update: 'Chỉnh sửa', submit: 'Gửi duyệt', approve: 'Duyệt', reject: 'Từ chối', reopen: 'Mở lại', pay: 'Chi tiền', cancel: 'Hủy phiếu', comment: 'Trao đổi' };
export const toDigits = (s: string) => Number(s.replace(/\D/g, '')) || 0;
export const fmtMoneyInput = (n: number) => (n ? n.toLocaleString('vi-VN') : '');
export function StatusPill({ v }: { v: Pick<Voucher, 'status' | 'overdue' | 'overdue_days'> }) {
    const s = ST[v.status] || { label: v.status, tone: 'gray' };
    return <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}><Pill tone={s.tone} dot>{s.label}</Pill>{v.overdue && <Pill tone="rose">Quá hạn {v.overdue_days} ngày</Pill>}</span>;
}
export const CatDot = ({ c, name }: { c: string | null; name: string | null }) => <span className="pv-cat"><i style={{ background: c || '#94a3b8' }} />{name || '—'}</span>;

export function downloadCsv(name: string, head: string[], rows: (string | number | null | undefined)[][]) {
    const esc = (v: string | number | null | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const text = '﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------------- đọc số tiền thành chữ ---------------- */
const D = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
function three(n: number, full: boolean): string {
    const t = Math.floor(n / 100), c = Math.floor((n % 100) / 10), u = n % 10; const o: string[] = [];
    if (t > 0 || full) o.push(D[t], 'trăm');
    if (c > 1) { o.push(D[c], 'mươi'); if (u === 1) o.push('mốt'); else if (u === 5) o.push('lăm'); else if (u > 0) o.push(D[u]); }
    else if (c === 1) { o.push('mười'); if (u === 5) o.push('lăm'); else if (u > 0) o.push(D[u]); }
    else if (u > 0) { if (t > 0 || full) o.push('lẻ'); o.push(D[u]); }
    return o.join(' ');
}
export function moneyWords(n: number): string {
    if (!n || n < 0) return '';
    const u = ['', ' nghìn', ' triệu', ' tỷ']; const parts: string[] = []; let i = 0, x = n;
    while (x > 0 && i < 4) { const g = x % 1000; if (g > 0) parts.unshift(three(g, x >= 1000 && parts.length > 0 ? true : x >= 1000) + u[i]); x = Math.floor(x / 1000); i++; }
    const s = parts.join(' ').replace(/\s+/g, ' ').trim(); return s.charAt(0).toUpperCase() + s.slice(1) + ' đồng';
}

/* ---------------- In phiếu chi ---------------- */
export function printVoucher(d: Detail) {
    const w = window.open('', '_blank', 'width=860,height=1000'); if (!w) return;
    const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
    const rows = d.items.map((i, k) => `<tr><td>${k + 1}</td><td>${esc(i.description)}</td><td style="text-align:right">${i.qty}${i.unit ? ' ' + esc(i.unit) : ''}</td><td style="text-align:right">${num(i.unit_price)}</td><td style="text-align:right">${num(i.amount ?? 0)}</td></tr>`).join('');
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(d.code)}</title><style>body{font:14px/1.5 'Times New Roman',serif;margin:36px;color:#000}h1{text-align:center;margin:6px 0;font-size:22px}.c{text-align:center}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #000;padding:5px 8px}.sg{display:grid;grid-template-columns:repeat(4,1fr);text-align:center;margin-top:28px}.sg div{min-height:90px}.r{float:right;text-align:right}</style></head><body>
<div class="r">Số: <b>${esc(d.code)}</b><br>Ngày ${fmtD(d.voucher_date)}</div><b>TRƯỜNG THPT NGÔ SỸ LIÊN</b><br>Phòng Kế toán – Tài vụ<h1>PHIẾU CHI</h1>
<p>Người nhận tiền: <b>${esc(d.payee_name)}</b>${d.payee_phone ? ' – ĐT ' + esc(d.payee_phone) : ''}</p>
${d.bank_account ? `<p>Tài khoản: ${esc(d.bank_account)} – ${esc(d.bank_name)} – Chủ TK: ${esc(d.bank_holder)}</p>` : ''}
<p>Lý do chi: ${esc(d.purpose)} (${esc(d.cat_name)})</p>${d.doc_no ? `<p>Chứng từ kèm theo: ${esc(d.doc_no)}</p>` : ''}
<table><tr><th>STT</th><th>Nội dung</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr>${rows}<tr><td colspan="4"><b>Tổng cộng</b></td><td style="text-align:right"><b>${num(d.total_amount)}</b></td></tr></table>
<p>Bằng chữ: <i>${esc(moneyWords(d.total_amount))}</i>.</p><p>Hình thức chi: ${esc(d.method_label)}${d.paid_ref ? ' – mã giao dịch ' + esc(d.paid_ref) : ''}${d.paid_at ? ' – chi ngày ' + dt(d.paid_at) : ''}</p>
<div class="sg"><div><b>Người lập phiếu</b><br><i>(ký, họ tên)</i><br><br><br>${esc(d.requested_name)}</div><div><b>Kế toán trưởng</b><br><i>(ký, họ tên)</i></div><div><b>Hiệu trưởng</b><br><i>(ký, họ tên, đóng dấu)</i><br><br><br>${esc(d.decided_name || '')}</div><div><b>Người nhận tiền</b><br><i>(ký, họ tên)</i></div></div>
<script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
}

/* ---------------- Ngăn chi tiết phiếu chi (dùng ở nhiều trang) ---------------- */
export function PayModal({ v, onClose, onDone }: { v: { id: number; code: string; total_amount: number; method: string; payee_name: string; bank_account?: string | null; bank_name?: string | null }; onClose: () => void; onDone: () => void }) {
    const { meta } = usePv(); const [method, setMethod] = useState(v.method); const [ref, setRef] = useState(''); const [date, setDate] = useState(todayStr()); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const need = method !== 'cash' && !!meta.settings.require_ref;
    const go = async () => {
        setErr(''); if (need && ref.trim().length < 4) { setErr('Chuyển khoản / ví điện tử cần nhập mã giao dịch ngân hàng.'); return; }
        setBusy(true); try { await vc(`${v.id}/pay`, { method: 'POST', body: { method, ref: ref.trim() || null, date, note: note.trim() || null } }); onDone(); } catch (e) { setErr((e as Error).message); setBusy(false); }
    };
    return (
        <Modal title="Xác nhận chi tiền" onClose={onClose} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn tone="primary" busy={busy} onClick={go}><Ico n="check" size={15} />Đã chi tiền</Btn></>}>
            <div className="pv-note"><b>{v.payee_name}</b> · {v.code}<p>Số tiền chi <b>{vnd(v.total_amount)}</b>.{v.bank_account ? ` Tài khoản ${v.bank_account} – ${v.bank_name}.` : ''}</p></div>
            <Field label="Hình thức chi"><select value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(meta.methods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            {method !== 'cash' && <Field label={`Mã giao dịch ngân hàng${need ? ' *' : ''}`}><input value={ref} maxLength={80} onChange={(e) => setRef(e.target.value)} placeholder="Ví dụ: FT26324123456" /></Field>}
            <Field label="Ngày chi"><input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} /></Field>
            <Field label="Ghi chú"><input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Tùy chọn" /></Field>
            {err && <p className="ta-ferr">{err}</p>}
        </Modal>
    );
}

export function VoucherDrawer({ id, onClose, onChanged, onEdit }: { id: number; onClose: () => void; onChanged?: () => void; onEdit?: (id: number) => void }) {
    const { toast } = useTa(); const { data: d, err, loading, reload } = useLoad(() => vc<Detail>(`${id}`), [id]);
    const [act, setAct] = useState<'approve' | 'reject' | 'cancel' | 'del' | null>(null); const [pay, setPay] = useState(false); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState('');
    const done = (m: string) => { toast(m); reload(); onChanged?.(); };
    const quick = async (k: string, path: string, m: string) => { setBusy(k); try { await vc(`${id}/${path}`, { method: 'POST' }); done(m); } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(''); } };
    const send = async () => { if (msg.trim().length < 2) return; setBusy('c'); try { await vc(`${id}/comment`, { method: 'POST', body: { body: msg.trim() } }); setMsg(''); reload(); } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(''); } };
    const c = d?.can;
    return (
        <>
            <Drawer onClose={onClose} title={d ? `Phiếu chi ${d.code}` : 'Phiếu chi'} sub={d ? `${d.payee_name} · ${vnd(d.total_amount)}` : undefined}
                    foot={d && c ? <>
                        {c.submit && <Btn tone="primary" busy={busy === 's'} onClick={() => quick('s', 'submit', 'Đã gửi duyệt.')}>Gửi duyệt</Btn>}
                        {c.approve && <Btn tone="success" onClick={() => setAct('approve')}><Ico n="check" size={15} />Duyệt</Btn>}
                        {c.reject && <Btn tone="danger" onClick={() => setAct('reject')}>Từ chối</Btn>}
                        {c.pay && <Btn tone="primary" onClick={() => setPay(true)}><Ico n="coin" size={15} />Chi tiền</Btn>}
                        {c.reopen && <Btn busy={busy === 'r'} onClick={() => quick('r', 'reopen', 'Đã mở lại thành nháp.')}>Mở lại chỉnh sửa</Btn>}
                        {c.edit && onEdit && <Btn onClick={() => onEdit(id)}>Sửa</Btn>}
                        <Btn onClick={() => d && printVoucher(d)}>In phiếu</Btn>
                        {c.delete && <Btn tone="danger" onClick={() => setAct('del')}>Xóa nháp</Btn>}
                        {c.cancel && !c.delete && <Btn tone="danger" onClick={() => setAct('cancel')}>Hủy phiếu</Btn>}
                    </> : undefined}>
                {loading && !d ? <Loading /> : err || !d ? <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} /> : (
                    <div className="pv-dr">
                        <div className="pv-dr-top"><StatusPill v={d} /><CatDot c={d.cat_color} name={d.cat_name} />{d.high && <Pill tone="violet">Giá trị lớn</Pill>}{d.ref_type === 'refund' && <Pill tone="sky">Hoàn trả {d.ref_code}</Pill>}</div>
                        <div className="pv-amount"><small>Tổng số tiền</small><b>{vnd(d.total_amount)}</b><em>{moneyWords(d.total_amount)}</em></div>
                        {d.warnings.map((w, i) => <div key={i} className={`pv-warn ${w.level}`}><Ico n="alert" size={16} /><span>{w.text}</span></div>)}
                        {c?.self_blocked && <div className="pv-warn warn"><Ico n="lock" size={16} /><span>Theo quy định của trường, người lập phiếu không được tự duyệt. Cần kế toán/ban giám hiệu khác duyệt.</span></div>}
                        <h4 className="pv-h4">Thông tin</h4>
                        <dl className="pv-dl"><dt>Nội dung chi</dt><dd>{d.purpose}</dd><dt>Ngày lập</dt><dd>{fmtD(d.voucher_date)}</dd><dt>Hạn xử lý</dt><dd>{d.due_date ? fmtD(d.due_date) : '—'}</dd><dt>Người lập</dt><dd>{d.requested_name}</dd>
                            <dt>Hình thức</dt><dd>{d.method_label}</dd>{d.doc_no && <><dt>Chứng từ</dt><dd>{d.doc_no}</dd></>}{d.description && <><dt>Mô tả</dt><dd>{d.description}</dd></>}</dl>
                        <h4 className="pv-h4">Người nhận</h4>
                        <div className="pv-bank"><small>{d.payee?.kind ? 'Đối tượng nhận tiền' : 'Người nhận'}</small><b>{d.payee_name}</b>
                            {d.bank_account ? <p>{d.bank_account} · {d.bank_name}<br />Chủ TK: {d.bank_holder}</p> : <p>Chưa có thông tin tài khoản{d.payee_phone ? ` · ĐT ${d.payee_phone}` : ''}</p>}</div>
                        <h4 className="pv-h4">Chi tiết ({d.items.length} dòng)</h4>
                        <div className="ta-tablewrap"><table className="ta-tbl"><thead><tr><th>Nội dung</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>
                        {d.items.map((i) => <tr key={i.id}><td>{i.description}{i.note && <small>{i.note}</small>}</td><td>{i.qty}{i.unit ? ` ${i.unit}` : ''}</td><td className="pv-money">{num(i.unit_price)}</td><td className="pv-money">{num(i.amount ?? 0)}</td></tr>)}</tbody></table></div>
                        {d.budget.amount > 0 && <><h4 className="pv-h4">Ngân sách danh mục</h4><Meter used={d.budget.committed} total={d.budget.amount} pending={d.budget.pending} /></>}
                        {d.refund && <><h4 className="pv-h4">Đề nghị hoàn trả liên kết</h4><div className="pv-note"><b>{d.refund.code}</b> · {d.refund.student}<p>{vnd(d.refund.amount)} · trạng thái: {d.refund.status}</p></div></>}
                        {d.status === 'paid' && <><h4 className="pv-h4">Đã chi</h4><div className="pv-note"><b>{dt(d.paid_at)}</b> bởi {d.paid_by}{d.paid_ref && <p>Mã giao dịch: <b>{d.paid_ref}</b></p>}{d.paid_note && <p>{d.paid_note}</p>}</div></>}
                        {d.decide_note && <div className="pv-note"><b>Ý kiến {d.decided_name}</b><p>{d.decide_note}</p></div>}
                        <h4 className="pv-h4">Lịch sử & trao đổi</h4>
                        <ul className="pv-tl">{d.events.map((e) => <li key={e.id} className={e.action}><i /><div><b>{ACTION[e.action] || e.action}</b> · {e.actor}<small>{dt(e.at)}</small>{e.note && <p>{e.note}</p>}</div></li>)}</ul>
                        <div className="pv-cmt"><input value={msg} maxLength={600} placeholder="Viết trao đổi nội bộ…" onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} /><Btn size="sm" busy={busy === 'c'} onClick={send}>Gửi</Btn></div>
                    </div>
                )}
            </Drawer>
            {act === 'approve' && d && <Confirm title="Duyệt phiếu chi?" tone="success" okText="Duyệt" noteLabel={d.high ? 'Căn cứ duyệt (bắt buộc với phiếu giá trị lớn)' : 'Ý kiến (tùy chọn)'} noteRequired={d.high} text={<>Duyệt <b>{d.code}</b> – {vnd(d.total_amount)} cho <b>{d.payee_name}</b>. Phiếu sẽ chuyển sang chờ chi tiền.</>} onClose={() => setAct(null)} onOk={async (n) => { await vc(`${id}/approve`, { method: 'POST', body: { note: n } }); setAct(null); done('Đã duyệt phiếu chi.'); }} />}
            {act === 'reject' && d && <Confirm title="Từ chối phiếu chi?" tone="danger" okText="Từ chối" noteLabel="Lý do từ chối" noteRequired text={<>Phiếu <b>{d.code}</b> sẽ quay về người lập kèm lý do.</>} onClose={() => setAct(null)} onOk={async (n) => { await vc(`${id}/reject`, { method: 'POST', body: { note: n } }); setAct(null); done('Đã từ chối phiếu.'); }} />}
            {act === 'cancel' && d && <Confirm title="Hủy phiếu chi?" tone="danger" okText="Hủy phiếu" noteLabel="Lý do hủy" noteRequired text={<>Phiếu <b>{d.code}</b> ({vnd(d.total_amount)}) sẽ bị hủy và không tính vào ngân sách. Không hoàn tác được.</>} onClose={() => setAct(null)} onOk={async (n) => { await vc(`${id}/cancel`, { method: 'POST', body: { note: n } }); setAct(null); done('Đã hủy phiếu.'); }} />}
            {act === 'del' && d && <Confirm title="Xóa phiếu nháp?" tone="danger" okText="Xóa" text={<>Phiếu nháp <b>{d.code}</b> sẽ bị xóa vĩnh viễn.</>} onClose={() => setAct(null)} onOk={async () => { await vc(`${id}`, { method: 'DELETE' }); toast('Đã xóa phiếu nháp.'); setAct(null); onChanged?.(); onClose(); }} />}
            {pay && d && <PayModal v={d} onClose={() => setPay(false)} onDone={() => { setPay(false); done('Đã ghi nhận chi tiền.'); }} />}
        </>
    );
}

export function Meter({ used, total, pending = 0 }: { used: number; total: number; pending?: number }) {
    const p = total > 0 ? (used / total) * 100 : 0; const q = total > 0 ? Math.min(100 - Math.min(100, p), (pending / total) * 100) : 0; const tone = p > 100 ? 'over' : p >= 80 ? 'warn' : 'ok';
    return <div className="pv-meter"><div className="trk"><i className={tone} style={{ width: `${Math.min(100, p)}%` }} />{q > 0 && <i className="pend" style={{ width: `${q}%` }} />}</div><small>Đã cam kết {vnd(used)} / {vnd(total)} ({Math.round(p)}%){pending > 0 ? ` · đang chờ duyệt ${vnd(pending)}` : ''}</small></div>;
}

/* ---------------- Biểu đồ ---------------- */
export function BarsIO({ items, height = 190 }: { items: { label: string; a: number; b: number }[]; height?: number }) {
    const max = Math.max(1, ...items.flatMap((i) => [i.a, i.b]));
    return (
        <div><div className="pv-legend"><span><i style={{ background: '#2b7fb0' }} />Thu</span><span><i style={{ background: '#f97316' }} />Chi</span></div>
            <div className="pv-gb" style={{ height }}>{items.map((it) => (
                <div key={it.label} title={`${it.label}\nThu: ${vnd(it.a)}\nChi: ${vnd(it.b)}`}><div className="bars"><i style={{ height: `${(it.a / max) * 100}%`, background: '#2b7fb0' }} /><i style={{ height: `${(it.b / max) * 100}%`, background: '#f97316' }} /></div><small>{it.label}</small></div>
            ))}</div></div>
    );
}
export function HBars({ items }: { items: { label: string; sub?: string; value: number; of?: number; color?: string; right?: string }[] }) {
    const max = Math.max(1, ...items.map((i) => i.of ?? i.value));
    return <div className="pv-hb">{items.map((i) => <div key={i.label}><span>{i.label}{i.sub && <small>{i.sub}</small>}</span><div className="trk"><i style={{ width: `${Math.min(100, (i.value / max) * 100)}%`, background: i.color || '#0a4a6e' }} /></div><b>{i.right ?? short(i.value)}</b></div>)}</div>;
}
export function Donut({ items }: { items: { label: string; n: number; color: string }[] }) {
    const total = items.reduce((s, i) => s + i.n, 0); const r = 52, c = 2 * Math.PI * r; let off = 0;
    return (
        <div className="pv-donut"><svg width="148" height="148" viewBox="0 0 148 148"><circle cx="74" cy="74" r={r} className="bg" />
            {total > 0 && items.map((it) => { const len = (it.n / total) * c; const el = <circle key={it.label} cx="74" cy="74" r={r} stroke={it.color} strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-off} transform="rotate(-90 74 74)" />; off += len; return el; })}</svg>
            <div className="mid"><b>{short(total)}</b><small>tổng chi</small></div>
            <ul>{items.map((it) => <li key={it.label}><i style={{ background: it.color }} /><span>{it.label}</span><b>{short(it.n)}<small>{total ? ` ${Math.round((it.n / total) * 100)}%` : ''}</small></b></li>)}</ul></div>
    );
}

export function BulkModal({ kind, ids, onClose, onDone }: { kind: 'approve' | 'pay'; ids: number[]; onClose: () => void; onDone: (m: string) => void }) {
    const { meta } = usePv(); const [note, setNote] = useState(''); const [method, setMethod] = useState(meta.settings.default_method); const [ref, setRef] = useState(''); const [busy, setBusy] = useState(false); const [res, setRes] = useState<{ failed: { code: string; message: string }[]; message: string } | null>(null); const [err, setErr] = useState('');
    const go = async () => { setBusy(true); setErr(''); try { const r = await vc<{ failed: { code: string; message: string }[]; message: string }>('bulk', { method: 'POST', body: { action: kind, ids, note, method, ref: ref || null } }); if (r.failed.length) { setRes(r); setBusy(false); } else onDone(r.message); } catch (e) { setErr((e as Error).message); setBusy(false); } };
    return (
        <Modal title={kind === 'approve' ? `Duyệt ${ids.length} phiếu chi` : `Chi tiền ${ids.length} phiếu`} onClose={() => (res ? onDone(res.message) : onClose())} foot={res ? <Btn tone="primary" onClick={() => onDone(res.message)}>Đóng</Btn> : <><Btn onClick={onClose}>Hủy</Btn><Btn tone="primary" busy={busy} onClick={go}>Thực hiện</Btn></>}>
            {res ? <><div className="pv-note"><b>{res.message}</b></div><ul>{res.failed.map((f) => <li key={f.code} className="pv-warn danger"><span><b>{f.code}</b>: {f.message}</span></li>)}</ul></> : <>
                {kind === 'approve' ? <Field label="Ghi chú chung (bắt buộc nếu có phiếu giá trị lớn)"><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field> : <>
                    <Field label="Hình thức chi"><select value={method} onChange={(e) => setMethod(e.target.value)}>{Object.entries(meta.methods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                    {method !== 'cash' && <Field label="Tiền tố mã giao dịch" hint="Hệ thống tự gắn thêm số phiếu để mỗi phiếu có mã riêng"><input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={60} placeholder="LOT-2611" /></Field>}</>}
                {err && <p className="ta-ferr">{err}</p>}</>}
        </Modal>
    );
}

/* ---------------- Biểu mẫu lập / sửa phiếu chi ---------------- */
export type PayeeLite = { id: number; kind: string; name: string; phone: string | null; bank_name: string | null; bank_account: string | null; bank_holder: string | null; is_active: boolean };
export function usePayees(q: string) { return useLoad(() => vc<{ data: PayeeLite[] }>(`payees?per=100&active=1${q ? `&q=${encodeURIComponent(q)}` : ''}`), [q]); }

export function VoucherForm({ id, preset, onSaved, onCancel }: { id?: number; preset?: Partial<{ ref_id: number; ref_code: string; amount: number; payee_name: string; payee_phone: string; bank_name: string; bank_account: string; bank_holder: string; method: string; purpose: string; category_id: number }>; onSaved: (id: number, submitted: boolean) => void; onCancel: () => void }) {
    const { meta, yearId } = usePv(); const { toast } = useTa();
    const { data: cur, loading } = useLoad(() => (id ? vc<Detail>(`${id}`) : Promise.resolve(null)), [id]);
    const cats = meta.categories.filter((c) => c.is_active); const [q, setQ] = useState(''); const { data: pl } = usePayees(q);
    const [f, setF] = useState({ voucher_date: todayStr(), category_id: preset?.category_id || 0, payee_id: 0, payee_name: preset?.payee_name || '', payee_phone: preset?.payee_phone || '', bank_name: preset?.bank_name || '', bank_account: preset?.bank_account || '', bank_holder: preset?.bank_holder || '', method: preset?.method || meta.settings.default_method, purpose: preset?.purpose || '', description: '', doc_no: '', due_date: '' });
    const [items, setItems] = useState<Item[]>([{ description: preset?.purpose || '', qty: 1, unit: '', unit_price: preset?.amount || 0, note: '' }]);
    const [refId] = useState(preset?.ref_id || 0); const [errs, setErrs] = useState<string>(''); const [busy, setBusy] = useState('');
    useEffect(() => {
        if (!cur) return;
        setF({ voucher_date: cur.voucher_date, category_id: cur.category_id || 0, payee_id: cur.payee_id || 0, payee_name: cur.payee_name, payee_phone: cur.payee_phone || '', bank_name: cur.bank_name || '', bank_account: cur.bank_account || '', bank_holder: cur.bank_holder || '', method: cur.method, purpose: cur.purpose, description: cur.description || '', doc_no: cur.doc_no || '', due_date: cur.due_date || '' });
        setItems(cur.items.map((i) => ({ description: i.description, qty: i.qty, unit: i.unit || '', unit_price: i.unit_price, note: i.note || '' })));
    }, [cur]);
    const set = (k: string, v: string | number) => setF((s) => ({ ...s, [k]: v }));
    const total = items.reduce((s, i) => s + Math.round((Number(i.qty) || 0) * (Number(i.unit_price) || 0)), 0);
    const upd = (i: number, k: keyof Item, v: string | number) => setItems((a) => a.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
    const pickPayee = (pid: number) => { const p = pl?.data.find((x) => x.id === pid); if (!p) { set('payee_id', 0); return; } setF((s) => ({ ...s, payee_id: p.id, payee_name: p.name, payee_phone: p.phone || '', bank_name: p.bank_name || '', bank_account: p.bank_account || '', bank_holder: p.bank_holder || '' })); };
    const save = async (submit: boolean) => {
        setErrs(''); setBusy(submit ? 's' : 'd');
        const body = { ...f, payee_id: f.payee_id || null, due_date: f.due_date || null, school_year_id: yearId, items, submit, ...(refId ? { ref_type: 'refund', ref_id: refId } : cur?.ref_type ? { ref_type: cur.ref_type, ref_id: cur.ref_id } : {}) };
        try { const r = await vc<{ id: number }>(id ? `${id}` : '', { method: id ? 'PUT' : 'POST', body }); toast(submit ? 'Đã gửi phiếu chi chờ duyệt.' : 'Đã lưu nháp phiếu chi.'); onSaved(r.id || id || 0, submit); } catch (e) { setErrs((e as Error).message); setBusy(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    };
    if (id && loading && !cur) return <Loading />;
    const locked = !!(cur?.ref_type === 'refund') || !!refId;
    return (
        <div className="pv-form">
            {errs && <div className="ta-err"><Ico n="alert" size={20} /><div><b>Chưa lưu được</b><p>{errs}</p></div></div>}
            {locked && <div className="pv-warn info"><Ico n="alert" size={16} /><span>Phiếu chi hoàn trả học phí {preset?.ref_code || cur?.ref_code}: tổng tiền phải đúng bằng số tiền đề nghị hoàn trả. Khi chi tiền, đề nghị hoàn trả tự chuyển sang “Đã chi”.</span></div>}
            <div className="pv-grid2">
                <section className="ta-card"><header><div><h3>1. Thông tin chung</h3></div></header><div className="ta-card-b">
                    <Field label="Nội dung chi *"><input value={f.purpose} maxLength={255} onChange={(e) => set('purpose', e.target.value)} placeholder="Ví dụ: Thanh toán tiền điện tháng 10/2026" /></Field>
                    <div className="pv-row2"><Field label="Danh mục chi *"><select value={f.category_id} onChange={(e) => set('category_id', Number(e.target.value))}><option value={0}>— Chọn danh mục —</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
                        <Field label="Ngày lập phiếu *"><input type="date" value={f.voucher_date} max={todayStr()} onChange={(e) => set('voucher_date', e.target.value)} /></Field></div>
                    <div className="pv-row2"><Field label="Hình thức chi *"><select value={f.method} onChange={(e) => set('method', e.target.value)}>{Object.entries(meta.methods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                        <Field label="Hạn xử lý" hint="Để trống: tự tính theo cấu hình"><input type="date" value={f.due_date} onChange={(e) => set('due_date', e.target.value)} /></Field></div>
                    <div className="pv-row2"><Field label="Số chứng từ / hóa đơn"><input value={f.doc_no} maxLength={60} onChange={(e) => set('doc_no', e.target.value)} placeholder="HĐ số 0001234" /></Field>
                        <Field label="Mô tả thêm"><input value={f.description} maxLength={2000} onChange={(e) => set('description', e.target.value)} /></Field></div>
                </div></section>
                <section className="ta-card"><header><div><h3>2. Người nhận tiền</h3></div></header><div className="ta-card-b">
                    {!locked && <Field label="Chọn từ danh bạ đối tượng nhận tiền"><div className="pv-row2" style={{ gridTemplateColumns: '1fr 1.4fr' }}><input placeholder="Tìm theo tên / MST…" value={q} onChange={(e) => setQ(e.target.value)} /><select value={f.payee_id} onChange={(e) => pickPayee(Number(e.target.value))}><option value={0}>— Nhập tay bên dưới —</option>{pl?.data.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div></Field>}
                    <Field label="Tên người / đơn vị nhận *"><input value={f.payee_name} maxLength={160} onChange={(e) => set('payee_name', e.target.value)} /></Field>
                    <div className="pv-row2"><Field label="Số điện thoại"><input value={f.payee_phone} maxLength={20} onChange={(e) => set('payee_phone', e.target.value)} /></Field><Field label="Ngân hàng"><input value={f.bank_name} maxLength={80} onChange={(e) => set('bank_name', e.target.value)} placeholder="Vietcombank" /></Field></div>
                    <div className="pv-row2"><Field label="Số tài khoản"><input value={f.bank_account} maxLength={40} onChange={(e) => set('bank_account', e.target.value)} /></Field><Field label="Chủ tài khoản"><input value={f.bank_holder} maxLength={120} onChange={(e) => set('bank_holder', e.target.value)} /></Field></div>
                    {f.method === 'bank_transfer' && (!f.bank_account || !f.bank_name || !f.bank_holder) && <p className="ta-mute" style={{ fontSize: 12.5 }}>Chuyển khoản cần đủ ngân hàng, số tài khoản và chủ tài khoản trước khi gửi duyệt.</p>}
                </div></section>
            </div>
            <section className="ta-card"><header><div><h3>3. Chi tiết khoản chi</h3><p>Tối đa 60 dòng · tổng tiền tự cộng</p></div>{!locked && <div className="r"><Btn size="sm" onClick={() => setItems((a) => [...a, { description: '', qty: 1, unit: '', unit_price: 0, note: '' }])}>+ Thêm dòng</Btn></div>}</header>
                <div className="ta-card-b"><div className="ta-tablewrap"><table className="ta-tbl pv-items"><thead><tr><th>#</th><th>Nội dung</th><th>SL</th><th>ĐVT</th><th>Đơn giá</th><th>Thành tiền</th><th /></tr></thead><tbody>
                {items.map((it, i) => <tr key={i}><td>{i + 1}</td><td><input value={it.description} maxLength={255} onChange={(e) => upd(i, 'description', e.target.value)} /></td><td><input className="s" type="number" min={0} step="any" value={it.qty} onChange={(e) => upd(i, 'qty', e.target.value as unknown as number)} /></td><td><input className="s" value={it.unit || ''} maxLength={20} onChange={(e) => upd(i, 'unit', e.target.value)} /></td>
                    <td><input className="m" inputMode="numeric" value={fmtMoneyInput(Number(it.unit_price))} onChange={(e) => upd(i, 'unit_price', toDigits(e.target.value))} /></td><td className="pv-money">{num(Math.round((Number(it.qty) || 0) * (Number(it.unit_price) || 0)))}</td>
                    <td>{items.length > 1 && !locked && <button className="pv-x" onClick={() => setItems((a) => a.filter((_, j) => j !== i))} aria-label="Xóa dòng"><Ico n="x" size={14} /></button>}</td></tr>)}</tbody></table></div>
                    <div className="pv-total"><div><small>Tổng cộng</small><b>{vnd(total)}</b></div><em>{moneyWords(total)}</em></div></div></section>
            <div className="pv-actions"><Btn onClick={onCancel}>Hủy</Btn><Btn busy={busy === 'd'} onClick={() => save(false)}>Lưu nháp</Btn><Btn tone="primary" busy={busy === 's'} onClick={() => save(true)}><Ico n="check" size={15} />Lưu & gửi duyệt</Btn></div>
        </div>
    );
}
export { Empty as PvEmpty };