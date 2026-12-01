'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadCsv, errMsg, get } from '@/modules/accountant-finance/api';
import { fdate, initials, num, vnd, vndShort } from '@/modules/accountant-finance/format';
import { CreateRefundModal, RefundDrawer } from '@/modules/accountant-finance/refunds';
import { useSession } from '@/modules/accountant-finance/session';
import { BASE, notifyChanged, REFUNDS } from '@/modules/accountant-finance/Shell';
import { useToast } from '@/modules/accountant-finance/Toast';
import type { Detail, RefundList, StudentLite } from '@/modules/accountant-finance/types';
import { Empty, Icon, RefundChip, Skeleton } from '@/modules/accountant-finance/ui';
import FinanceFrame from '@/modules/accountant-finance/FinanceFrame';

const PILLS: { v: string; label: string; key: 'all' | 'pending' | 'approved' | 'paid' | 'rejected' | 'cancelled' }[] = [
    { v: '', label: 'Tất cả', key: 'all' }, { v: 'pending', label: 'Chờ duyệt', key: 'pending' }, { v: 'approved', label: 'Chờ chi tiền', key: 'approved' },
    { v: 'paid', label: 'Đã chi', key: 'paid' }, { v: 'rejected', label: 'Từ chối', key: 'rejected' }, { v: 'cancelled', label: 'Đã hủy', key: 'cancelled' },
];

function RefundsPageInner() {
    const { meta, canWrite } = useSession();
    const toast = useToast();
    const router = useRouter();
    const path = usePathname();
    const sp = useSearchParams();

    const q = sp.get('q') || '';
    const status = sp.get('status') || '';
    const reason = sp.get('reason') || '';
    const method = sp.get('method') || '';
    const from = sp.get('from') || '';
    const to = sp.get('to') || '';
    const page = Number(sp.get('page') || 1);
    const perPage = Number(sp.get('per_page') || 20);
    const openId = Number(sp.get('open') || 0);
    const wantNew = sp.get('new') === '1';

    const [data, setData] = useState<RefundList | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [text, setText] = useState(q);
    const [exporting, setExporting] = useState(false);
    const [create, setCreate] = useState<{ student?: StudentLite | null; paymentId?: number | null } | null>(null);

    const setParams = useCallback((patch: Record<string, string | number | null>, resetPage = true) => {
        const n = new URLSearchParams(sp.toString());
        Object.entries(patch).forEach(([k, v]) => (v === null || v === '' ? n.delete(k) : n.set(k, String(v))));
        if (resetPage) n.delete('page');
        router.replace(`${path}${n.toString() ? '?' + n.toString() : ''}`);
    }, [sp, router, path]);

    const first = useRef(true);
    useEffect(() => {
        if (first.current) { first.current = false; return; }
        const t = setTimeout(() => setParams({ q: text.trim() || null }), 350);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [text]);
    useEffect(() => setText(q), [q]);

    const params = useMemo(() => ({ status, q, reason, method, from, to, page, per_page: perPage }), [status, q, reason, method, from, to, page, perPage]);
    const load = useCallback(() => {
        setLoading(true); setError('');
        get<RefundList>('/refunds', params).then(setData).catch((e) => setError(errMsg(e))).finally(() => setLoading(false));
    }, [params]);
    useEffect(load, [load]);

    // /accountant/refunds?new=1&student_id=12&payment_id=34 → mở sẵn form tạo yêu cầu (từ hồ sơ học sinh)
    useEffect(() => {
        if (!wantNew || !canWrite) return;
        const sid = Number(sp.get('student_id') || 0);
        const pid = Number(sp.get('payment_id') || 0) || null;
        const clear = () => setParams({ new: null, student_id: null, payment_id: null }, false);
        if (!sid) { setCreate({}); clear(); return; }
        get<Detail>(`/students/${sid}`).then((d) => {
            setCreate({ student: { id: d.student.id, code: d.student.code, full_name: d.student.full_name, class_name: d.class?.name || null }, paymentId: pid });
        }).catch((e) => toast.error('Không mở được form', errMsg(e))).finally(clear);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [wantNew]);

    const k = data?.kpi;
    const m = data?.meta;
    const maxMonth = Math.max(1, ...(k?.monthly.map((x) => x.amount) || [0]));
    const maxReason = Math.max(1, ...(k?.reasons.map((x) => x.amount) || [0]));

    const doExport = async () => {
        setExporting(true);
        try { await downloadCsv({ status, q, reason, method, from, to }, 'hoan-tra.csv', '/refunds/export'); toast.success('Đã xuất file hoàn trả'); }
        catch (e) { toast.error('Không xuất được file', errMsg(e)); } finally { setExporting(false); }
    };
    const refresh = () => { load(); notifyChanged(); };

    return (
        <>
            <div className="fx-between">
                <div>
                    <h1 className="fx-h1">Hoàn trả</h1>
                    <p className="fx-sub">Hoàn tiền nộp thừa, nộp trùng, chuyển trường, thôi học · duyệt – chi tiền – cập nhật công nợ tự động</p>
                </div>
                <div className="fx-row">
                    <button className="fx-btn" onClick={refresh}><Icon name="refresh" /> Làm mới</button>
                    <button className="fx-btn" onClick={doExport} disabled={exporting}><Icon name="download" /> Xuất Excel</button>
                    {canWrite && <button className="fx-btn pri" onClick={() => setCreate({})}><Icon name="plus" /> Tạo yêu cầu hoàn trả</button>}
                </div>
            </div>

            <div className="fx-kpis">
                {[
                    { l: 'Chờ duyệt', v: k ? String(k.counts.pending) : '', s: k ? vnd(k.amounts.pending) : '', i: 'clock', c: '#d97706', t: 'rgba(217,119,6,.14)', go: 'pending' },
                    { l: 'Đã duyệt, chờ chi tiền', v: k ? String(k.counts.approved) : '', s: k ? vnd(k.amounts.approved) : '', i: 'wallet', c: '#2563eb', t: 'rgba(37,99,235,.13)', go: 'approved' },
                    { l: 'Đã hoàn tháng này', v: k ? vnd(k.paid_month) : '', s: 'tiền đã chi trong tháng', i: 'refund', c: '#0e9f9a', t: 'rgba(14,159,154,.13)', go: 'paid' },
                    { l: 'Đã hoàn năm nay', v: k ? vnd(k.paid_year) : '', s: k ? `${num(k.counts.paid)} yêu cầu đã chi (theo bộ lọc)` : '', i: 'check', c: '#059669', t: 'rgba(5,150,105,.14)', go: 'paid' },
                ].map((x) => (
                    <div key={x.l} className="fx-card fx-kpi lift" style={{ ['--tint' as string]: x.t, ['--c' as string]: x.c, cursor: 'pointer' }} onClick={() => setParams({ status: x.go })}>
                        <small><span className="ic"><Icon name={x.i} size={16} /></span>{x.l}</small>
                        {k ? <div className="v">{x.v}</div> : <Skeleton h={30} w="60%" style={{ margin: '10px 0' }} />}
                        <div className="s">{x.s}</div>
                    </div>
                ))}
            </div>

            {k && (
                <div className="fx-grid fx-g2">
                    <div className="fx-card fx-pad">
                        <div className="fx-between"><span className="fx-h2">Tiền đã hoàn 6 tháng gần nhất</span></div>
                        <div className="fx-bars">{k.monthly.map((x) => (
                            <div key={x.ym} title={`${x.count} yêu cầu`}><b>{x.amount ? vndShort(x.amount) : ''}</b><i style={{ height: `${Math.max(3, (x.amount / maxMonth) * 82)}%` }} /><small>{x.label}</small></div>
                        ))}</div>
                    </div>
                    <div className="fx-card fx-pad fx-col">
                        <span className="fx-h2">Lý do hoàn trả (đã duyệt + đã chi)</span>
                        {k.reasons.length === 0 ? <span className="fx-muted">Chưa có dữ liệu.</span> : k.reasons.slice(0, 5).map((x) => (
                            <div key={x.reason} className="fx-hbar"><span>{x.label}</span><div className="fx-bar"><i style={{ width: `${(x.amount / maxReason) * 100}%` }} /></div><b className="fx-num">{vndShort(x.amount)}</b></div>
                        ))}
                    </div>
                </div>
            )}

            <div className="fx-card fx-pad fx-col">
                <div className="fx-row">
                    <div className="fx-search"><Icon name="search" /><input className="fx-in" placeholder="Tìm mã hoàn trả, học sinh, phiếu thu, hóa đơn…" value={text} onChange={(e) => setText(e.target.value)} /></div>
                    <select className="fx-sel" style={{ width: 230 }} value={reason} onChange={(e) => setParams({ reason: e.target.value })}>
                        <option value="">Mọi lý do</option>{Object.entries(meta.refund_reasons).map(([key, l]) => <option key={key} value={key}>{l}</option>)}
                    </select>
                    <select className="fx-sel" style={{ width: 190 }} value={method} onChange={(e) => setParams({ method: e.target.value })}>
                        <option value="">Mọi hình thức</option>{Object.entries(meta.refund_methods).map(([key, l]) => <option key={key} value={key}>{l}</option>)}
                    </select>
                    <input className="fx-in" type="date" style={{ width: 160 }} value={from} onChange={(e) => setParams({ from: e.target.value })} title="Từ ngày đề nghị" />
                    <input className="fx-in" type="date" style={{ width: 160 }} value={to} onChange={(e) => setParams({ to: e.target.value })} title="Đến ngày đề nghị" />
                </div>
                <div className="fx-seg">{PILLS.map((p) => (
                    <button key={p.v} className={`fx-pill ${status === p.v ? 'on' : ''}`} onClick={() => setParams({ status: p.v })}>{p.label}{k && <b>{k.counts[p.key]}</b>}</button>
                ))}</div>
            </div>

            <div className="fx-card" style={{ overflow: 'hidden' }}>
                {error ? <Empty icon="alert" title="Không tải được dữ liệu" text={error} action={<button className="fx-btn pri" onClick={load}>Thử lại</button>} /> : (
                    <div className="fx-tw"><table className="fx-table">
                        <thead><tr><th>Yêu cầu</th><th>Học sinh</th><th>Phiếu thu / Hóa đơn</th><th>Lý do</th><th>Hình thức</th><th className="fx-r">Số tiền</th><th>Trạng thái</th><th /></tr></thead>
                        <tbody>
                        {loading && !data && Array.from({ length: 7 }).map((_, i) => <tr key={i}><td colSpan={8}><Skeleton h={34} /></td></tr>)}
                        {data?.items.map((r) => (
                            <tr key={r.id} className="click" style={{ opacity: loading ? 0.55 : 1 }} onClick={() => setParams({ open: r.id }, false)}>
                                <td><b>{r.code}</b><div className="fx-muted fx-small">{fdate(r.requested_at)} · {r.requested_by}</div></td>
                                <td onClick={(e) => e.stopPropagation()}><div className="fx-who"><div className="fx-ava">{initials(r.student_name)}</div>
                                    <div><Link href={`${BASE}/${r.student_id}`}><b style={{ color: 'var(--brand)' }}>{r.student_name}</b></Link><small>{r.student_code} · {r.class_name || '—'}</small></div></div></td>
                                <td>{r.receipt_code}<div className="fx-muted fx-small">{r.invoice_code}</div></td>
                                <td style={{ maxWidth: 220 }}>{r.reason_label}{r.cancel_invoice && <div><span className="fx-tag w">Hủy hóa đơn</span></div>}</td>
                                <td>{r.method_label}</td>
                                <td className="fx-r fx-num fx-strong">{vnd(r.amount)}</td>
                                <td><RefundChip s={r.status} /></td>
                                <td className="fx-r" onClick={(e) => e.stopPropagation()}>
                                    {r.abilities?.approve ? <button className="fx-btn sm ok" onClick={() => setParams({ open: r.id }, false)}>Duyệt</button>
                                        : r.abilities?.pay ? <button className="fx-btn sm pri" onClick={() => setParams({ open: r.id }, false)}>Chi tiền</button>
                                            : <button className="fx-btn sm" onClick={() => setParams({ open: r.id }, false)}>Xem <Icon name="arrow" size={14} /></button>}
                                </td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                        {data && data.items.length === 0 && <Empty icon="refund" title="Chưa có yêu cầu hoàn trả" text="Thử đổi bộ lọc, hoặc tạo yêu cầu mới khi cần hoàn tiền cho học sinh."
                                                                   action={canWrite ? <button className="fx-btn pri" onClick={() => setCreate({})}>Tạo yêu cầu hoàn trả</button> : undefined} />}
                    </div>
                )}
                {m && m.total > 0 && (
                    <div className="fx-pager">
                        <span>Hiển thị {(m.page - 1) * m.per_page + 1}–{Math.min(m.page * m.per_page, m.total)} / {num(m.total)} yêu cầu</span>
                        <div className="fx-row">
                            <select className="fx-sel" style={{ width: 120, height: 34 }} value={perPage} onChange={(e) => setParams({ per_page: e.target.value })}>
                                {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n} / trang</option>)}
                            </select>
                            <div className="fx-pages">
                                <button disabled={m.page <= 1} onClick={() => setParams({ page: m.page - 1 }, false)}>‹</button>
                                <button className="on">{m.page} / {m.last_page}</button>
                                <button disabled={m.page >= m.last_page} onClick={() => setParams({ page: m.page + 1 }, false)}>›</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {openId > 0 && <RefundDrawer id={openId} onClose={() => setParams({ open: null }, false)} onChanged={refresh} />}
            {create && <CreateRefundModal student={create.student} paymentId={create.paymentId} onClose={() => setCreate(null)}
                                          onDone={(id) => { setCreate(null); refresh(); setParams({ open: id }, false); }} />}
        </>
    );
}

/** Tự bọc khung kế toán (an toàn kể cả khi layout.tsx chưa được chép / bị layout cũ ghi đè). */
export default function RefundsPage() {
    return <FinanceFrame><RefundsPageInner /></FinanceFrame>;
}