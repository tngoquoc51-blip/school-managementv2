'use client';
// Đặt tại: frontend/src/modules/accountant/invoices/InvoiceList.tsx
// Tab "Hóa đơn": thẻ KPI, bộ lọc, bảng, thao tác hàng loạt.
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { errMsg } from '../studentFinance/service';
import { toast } from '../studentFinance/Toast';
import { fmtDate, fmtMoney, fmtShort, TERM_LABEL } from '../studentFinance/types';
import { Avatar, Badge, Field, Modal, Progress } from '../studentFinance/ui';
import { invoiceApi } from './service';
import { InvList, InvMeta, InvOverview, SEND_CHANNELS, STATE_LABEL } from './types';

const CHIPS = [['', 'Tất cả'], ['unpaid', 'Chưa thanh toán'], ['partial', 'Một phần'], ['overdue', 'Quá hạn'], ['paid', 'Đã thanh toán'], ['cancelled', 'Đã hủy']];

export default function InvoiceListTab({ meta, year, setYear, periodId, setPeriodId }:
                                       { meta: InvMeta | null; year?: number; setYear: (y: number) => void; periodId: string; setPeriodId: (v: string) => void }) {
    const router = useRouter();
    const [f, setF] = useState({ q: '', term: '', grade: '', class_id: '', state: '', has_dispute: false, due_from: '', due_to: '', sort: 'issue_desc', page: 1, per_page: 20 });
    const [qIn, setQIn] = useState('');
    const [ov, setOv] = useState<InvOverview | null>(null);
    const [list, setList] = useState<InvList | null>(null);
    const [loading, setLoading] = useState(true);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [sendOpen, setSendOpen] = useState(false);
    const [channel, setChannel] = useState('zalo');
    const first = useRef(true);

    useEffect(() => { if (first.current) { first.current = false; return; } const t = setTimeout(() => setF((p) => ({ ...p, q: qIn, page: 1 })), 350); return () => clearTimeout(t); }, [qIn]);

    const params = { ...f, year, period_id: periodId };
    const load = useCallback(async () => {
        if (!year) return;
        setLoading(true);
        try { const [o, l] = await Promise.all([invoiceApi.overview(params), invoiceApi.list(params)]); setOv(o.data); setList(l.data); setSel(new Set()); }
        catch (e) { toast.error('Không tải được hóa đơn', errMsg(e)); } finally { setLoading(false); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(params)]);
    useEffect(() => { load(); }, [load]);

    const set = (patch: Partial<typeof f>) => setF((p) => ({ ...p, ...patch, page: patch.page ?? 1 }));
    const items = list?.items ?? [];
    const allOn = items.length > 0 && sel.size === items.length;
    const toggle = (id: number) => setSel((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const classes = (meta?.classes || []).filter((c) => !f.grade || c.grade === Number(f.grade));
    const selCodes = items.filter((x) => sel.has(x.id)).map((x) => x.code);

    const bulkPrint = async () => {
        window.open(`/accountant/print/invoices?codes=${encodeURIComponent(selCodes.join(','))}`, '_blank');
        try { await invoiceApi.logEvent({ ids: [...sel], type: 'print' }); } catch { /* không chặn việc in */ }
    };
    const bulkSend = async () => {
        try { const r = await invoiceApi.logEvent({ ids: [...sel], type: 'send', channel }); toast.success('Đã ghi nhận gửi hóa đơn', r.message); setSendOpen(false); setSel(new Set()); }
        catch (e) { toast.error('Thao tác thất bại', errMsg(e)); }
    };
    const doExport = async () => { try { await invoiceApi.exportCsv(params); toast.success('Đã xuất CSV', 'Mở bằng Excel để xem.'); } catch (e) { toast.error('Xuất file thất bại', errMsg(e)); } };

    const count = (s: string) => !ov ? '' : ` (${{ '': ov.total_count, unpaid: ov.c_unpaid, partial: ov.c_partial, overdue: ov.c_overdue, paid: ov.c_paid, cancelled: ov.c_cancelled }[s]})`;
    const kpis = ov && [
        { l: 'Số hóa đơn', v: ov.total_count.toLocaleString('vi-VN'), s: `${ov.c_cancelled} đã hủy`, c: '#2563eb' },
        { l: 'Tổng phát hành', v: fmtShort(ov.billed) + ' đ', s: fmtMoney(ov.billed), c: '#12327a' },
        { l: 'Đã thu', v: fmtShort(ov.collected) + ' đ', s: `Tỷ lệ thu ${ov.rate}%`, c: '#16a34a' },
        { l: 'Còn phải thu', v: fmtShort(ov.outstanding) + ' đ', s: `${ov.c_unpaid + ov.c_partial + ov.c_overdue} hóa đơn chưa đủ`, c: '#d97706' },
        { l: 'Quá hạn', v: fmtShort(ov.overdue_amt) + ' đ', s: `${ov.c_overdue} hóa đơn`, c: '#dc2626' },
        { l: 'Cần xử lý', v: String(ov.pending_payments + ov.open_disputes), s: `${ov.pending_payments} phiếu chờ · ${ov.open_disputes} khiếu nại`, c: '#7c3aed' },
    ];

    return (
        <>
            <div className="sf-kpis">{kpis ? kpis.map((k, n) => <div key={k.l} className="sf-kpi" style={{ ['--c' as any]: k.c }}><div className="sf-kpi-top"><span className="ic">{['🧾', '💰', '✅', '⏳', '⚠️', '🔔'][n]}</span><span>{k.l}</span></div><b>{k.v}</b><em>{k.s}</em></div>)
                : Array.from({ length: 6 }).map((_, i) => <div key={i} className="sf-kpi"><div className="sf-skel" style={{ width: '60%' }} /><div className="sf-skel" style={{ height: 26, marginTop: 10 }} /></div>)}</div>

            {ov && ov.by_term.length > 0 && (
                <div className="sf-card" style={{ padding: '14px 18px', marginBottom: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 18 }}>
                    {ov.by_term.map((t) => <div key={t.term}><div className="sf-row" style={{ border: 0, padding: 0 }}><b>{TERM_LABEL[t.term] || t.term}</b><span>{t.n} HĐ · {fmtShort(t.collected)} / {fmtShort(t.billed)} đ</span></div><Progress paid={t.collected} billed={t.billed} /></div>)}
                </div>)}

            <div className="sf-card">
                <div className="sf-bar">
                    <input className="sf-in search" placeholder="🔍 Số hóa đơn, tên hoặc mã học sinh..." value={qIn} onChange={(e) => setQIn(e.target.value)} />
                    <select className="sf-sel" value={year ?? ''} onChange={(e) => { setYear(Number(e.target.value)); setPeriodId(''); set({ class_id: '' }); }}>
                        <option value="">Chọn năm học</option>
                        {(meta?.years ?? []).map((y) => (
                            <option key={y.id} value={y.id}>Năm học {y.label}</option>
                        ))}
                    </select>
                    <select className="sf-sel" value={f.term} onChange={(e) => set({ term: e.target.value })}>
                        <option value="">Mọi kỳ</option>
                        <option value="YEAR">Đầu năm</option>
                        <option value="HK1">Học kỳ 1</option>
                        <option value="HK2">Học kỳ 2</option>
                    </select>
                    <select className="sf-sel" value={periodId} onChange={(e) => { setPeriodId(e.target.value); set({}); }}>
                        <option value="">Mọi đợt thu</option>
                        {(meta?.periods ?? []).map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                    </select>
                </div>
                <div className="sf-bar" style={{ paddingTop: 0 }}>
                    <label style={{ color: '#64748b' }}>Hạn nộp từ</label><input type="date" className="sf-in" value={f.due_from} onChange={(e) => set({ due_from: e.target.value })} />
                    <label style={{ color: '#64748b' }}>đến</label><input type="date" className="sf-in" value={f.due_to} onChange={(e) => set({ due_to: e.target.value })} />
                    <select className="sf-sel" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>
                        <option value="issue_desc">Mới lập nhất</option><option value="due_asc">Sắp đến hạn</option><option value="balance_desc">Còn nợ nhiều nhất</option><option value="total_desc">Giá trị lớn nhất</option><option value="name">Tên A → Z</option><option value="code">Theo số HĐ</option></select>
                    <button className={`sf-chip ${f.has_dispute ? 'on' : ''}`} onClick={() => set({ has_dispute: !f.has_dispute })}>Có khiếu nại</button>
                    <span style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button className="sf-btn ghost" onClick={doExport}>⬇ Xuất CSV</button>
            <Link className="sf-btn" href="/accountant/invoices/new">＋ Lập hóa đơn</Link></span>
                </div>
                <div className="sf-chips">{CHIPS.map(([v, l]) => <button key={v} className={`sf-chip ${f.state === v ? 'on' : ''}`} onClick={() => set({ state: v })}>{l}{count(v)}</button>)}</div>

                {sel.size > 0 && <div style={{ padding: '10px 16px', background: '#eaf1ff', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <b>{sel.size} hóa đơn được chọn</b>
                    <button className="sf-btn sm" onClick={bulkPrint}>🖨 In hàng loạt</button>
                    <button className="sf-btn ghost sm" onClick={() => setSendOpen(true)}>✉ Ghi nhận đã gửi</button>
                    <button className="sf-btn ghost sm" onClick={() => setSel(new Set())}>Bỏ chọn</button></div>}

                <div className="sf-tbl-wrap">
                    <table className="sf-tbl" style={{ minWidth: 1040 }}>
                        <thead><tr><th style={{ width: 34 }}><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(items.map((x) => x.id)))} /></th>
                            <th>Số hóa đơn</th><th>Học sinh</th><th>Kỳ</th><th>Hạn nộp</th><th className="r">Phải thu</th><th style={{ minWidth: 120 }}>Đã thu</th><th className="r">Còn lại</th><th>Tình trạng</th></tr></thead>
                        <tbody>
                        {loading && !list && Array.from({ length: 8 }).map((_, i) => <tr key={i}><td colSpan={9}><div className="sf-skel" /></td></tr>)}
                        {items.map((x) => { const st = STATE_LABEL[x.state]; const bal = ['paid', 'cancelled'].includes(x.state) ? 0 : Math.max(x.total - x.paid, 0); return (
                            <tr key={x.id} onClick={() => router.push(`/accountant/invoices/${x.code}`)} style={{ opacity: loading ? .55 : 1 }}>
                                <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(x.id)} onChange={() => toggle(x.id)} /></td>
                                <td><b>{x.code}</b><div style={{ color: '#64748b', fontSize: 12, maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.title}</div></td>
                                <td><div className="sf-who"><Avatar name={x.full_name} /><div><b>{x.full_name}</b><small>{x.student_code} · {x.class_name || '—'}</small></div></div></td>
                                <td>{TERM_LABEL[x.term] || x.term}</td><td>{fmtDate(x.due_date)}</td>
                                <td className="r">{fmtMoney(x.total)}</td><td><Progress paid={x.paid} billed={x.total} /><small style={{ color: '#64748b' }}>{fmtMoney(x.paid)}</small></td>
                                <td className="r"><b style={{ color: bal ? '#d97706' : '#16a34a' }}>{fmtMoney(bal)}</b></td>
                                <td><div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}><Badge kind={st.kind}>{st.label}</Badge>
                                    {x.pending > 0 && <Badge kind="warn">Chờ xác nhận</Badge>}{x.open_disputes > 0 && <Badge kind="bad">Khiếu nại</Badge>}</div></td>
                            </tr>); })}
                        </tbody></table>
                    {list && items.length === 0 && <div className="sf-empty">Không có hóa đơn nào khớp bộ lọc.</div>}
                </div>
                {list && <div className="sf-pager"><span>{list.meta.total.toLocaleString('vi-VN')} hóa đơn · trang {list.meta.page}/{Math.max(list.meta.last_page, 1)}</span>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <select className="sf-sel" value={f.per_page} onChange={(e) => set({ per_page: Number(e.target.value) })}>{[20, 50, 100].map((n) => <option key={n} value={n}>{n} dòng/trang</option>)}</select>
                        <button className="sf-btn ghost sm" disabled={list.meta.page <= 1} onClick={() => set({ page: list.meta.page - 1 })}>‹ Trước</button>
                        <button className="sf-btn ghost sm" disabled={list.meta.page >= list.meta.last_page} onClick={() => set({ page: list.meta.page + 1 })}>Sau ›</button></div></div>}
            </div>

            {sendOpen && <Modal title={`Ghi nhận đã gửi ${sel.size} hóa đơn`} onClose={() => setSendOpen(false)}
                                footer={<><button className="sf-btn ghost" onClick={() => setSendOpen(false)}>Hủy</button><button className="sf-btn" onClick={bulkSend}>Ghi nhận</button></>}>
                <Field label="Đã gửi qua kênh"><select className="sf-sel" value={channel} onChange={(e) => setChannel(e.target.value)}>{Object.entries(SEND_CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <small style={{ color: '#64748b' }}>Mỗi hóa đơn được ghi một dòng “Gửi hóa đơn điện tử” vào lịch sử để bạn theo dõi.</small></Modal>}
        </>
    );
}