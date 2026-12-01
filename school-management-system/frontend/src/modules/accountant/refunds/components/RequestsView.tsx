'use client';

import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Empty, Skel } from '@/modules/homeroom/awards/components/ui';
import { cx, downloadCsv, fmtDate, useDebounced } from '@/modules/homeroom/awards/utils';
import { errMsg, refundApi } from '../refundService';
import type { Ctx, RefundPage } from '../types';
import R from './ricons';
import { StatusBadge, vnd } from './shared';

export default function RequestsView({ ctx }: { ctx: Ctx }) {
    const { meta, tick, openRequest, newRequest } = ctx;
    const toast = useToast();
    const [data, setData] = useState<RefundPage | null>(null);
    const [f, setF] = useState({ status: '', reason: '', payout_method: '', from: '', to: '', q: '' });
    const [page, setPage] = useState(1);
    const dq = useDebounced(f.q, 300);

    const load = useCallback(async () => {
        try { setData(await refundApi.list({ ...f, q: dq, page, per_page: 15 })); } catch (e) { toast.error('Không tải được danh sách', errMsg(e)); }
    }, [f.status, f.reason, f.payout_method, f.from, f.to, dq, page, toast]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { load(); }, [load, tick]);
    useEffect(() => { setPage(1); }, [f.status, f.reason, f.payout_method, f.from, f.to, dq]);

    const exportCsv = async () => {
        try {
            const all = await refundApi.list({ ...f, q: dq, page: 1, per_page: 200 });
            downloadCsv('phieu-hoan-tra.csv', [
                ['Mã phiếu', 'Mã HS', 'Học sinh', 'Lớp', 'Lý do', 'Số tiền', 'Hình thức', 'Trạng thái', 'Người lập', 'Người duyệt', 'Ngày chi', 'Phiếu chi'],
                ...all.items.map((r) => [r.code, r.student_code, r.student_name, r.class_name, meta.reasons[r.reason], r.amount, meta.methods[r.payout_method], meta.statuses[r.status], r.requested_by, r.approved_by, r.paid_at, r.voucher_no]),
            ]);
            toast.success(`Đã xuất ${all.items.length} phiếu`, all.total > 200 ? 'Chỉ xuất tối đa 200 phiếu mỗi lần, hãy lọc theo ngày.' : undefined);
        } catch (e) { toast.error('Không xuất được', errMsg(e)); }
    };

    const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1;
    const chips: [string, string][] = [['', 'Tất cả'], ['draft', 'Nháp'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['paid', 'Đã chi'], ['rejected', 'Từ chối'], ['cancelled', 'Đã hủy']];

    return (
        <div className="emu-page">
            <div className="emu-card">
                <div className="emu-card-h" style={{ flexWrap: 'wrap' }}>
                    <h3>Phiếu hoàn trả</h3><span className="emu-sub">{data?.total ?? 0} phiếu · tổng {vnd(data?.sum_amount ?? 0)}</span><span className="emu-spacer" />
                    <button className="emu-btn sm" onClick={exportCsv}><R name="download" size={14} /> CSV</button>
                    <button className="emu-btn primary sm" onClick={() => newRequest()}><R name="plus" size={14} /> Lập đề nghị</button>
                </div>
                <div className="emu-card-b emu-col">
                    <div className="rf-chip-row">{chips.map(([k, l]) => <button key={k} className={cx('rf-chip', f.status === k && 'on')} onClick={() => setF({ ...f, status: k })}>{l}</button>)}</div>
                    <div className="emu-row emu-wrap">
                        <div className="emu-search" style={{ width: 260 }}><R name="search" size={15} /><input className="emu-input" style={{ height: 34 }} placeholder="Mã phiếu, tên, mã HS…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
                        <select className="emu-select" style={{ width: 200, height: 34 }} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })}><option value="">Mọi lý do</option>{Object.entries(meta.reasons).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <select className="emu-select" style={{ width: 200, height: 34 }} value={f.payout_method} onChange={(e) => setF({ ...f, payout_method: e.target.value })}><option value="">Mọi hình thức chi</option>{Object.entries(meta.methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <input type="date" className="emu-input" style={{ width: 150, height: 34 }} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} title="Từ ngày" />
                        <input type="date" className="emu-input" style={{ width: 150, height: 34 }} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} title="Đến ngày" />
                    </div>
                </div>
                <div className="emu-tw">
                    {!data ? <div style={{ padding: 18 }}><Skel h={220} /></div> : (
                        <table className="emu-table">
                            <thead><tr><th>Mã phiếu</th><th>Học sinh</th><th>Lý do</th><th>Hình thức</th><th className="r">Số tiền</th><th>Trạng thái</th><th>Người lập</th><th>Ngày lập</th></tr></thead>
                            <tbody>{data.items.map((r) => (
                                <tr key={r.id} className="click" onClick={() => openRequest(r.id)}>
                                    <td><b>{r.code}</b>{r.voucher_no && <div className="emu-muted" style={{ fontSize: 11.5 }}>{r.voucher_no}</div>}</td>
                                    <td>{r.student_name}<div className="emu-muted" style={{ fontSize: 11.5 }}>{r.student_code} · {r.class_name ?? '—'}</div></td>
                                    <td>{meta.reasons[r.reason]}<div className="emu-muted" style={{ fontSize: 11.5 }}>{r.source === 'wallet' ? 'Ví học sinh' : r.invoice_code}</div></td>
                                    <td>{meta.methods[r.payout_method]}</td><td className="r rf-money">{vnd(r.amount)}</td><td><StatusBadge meta={meta} status={r.status} /></td>
                                    <td className="emu-muted">{r.requested_by}</td><td className="emu-num">{fmtDate(r.created_at)}</td>
                                </tr>
                            ))}</tbody>
                        </table>
                    )}
                    {data && data.items.length === 0 && <Empty icon="receipt" title="Không có phiếu phù hợp" text="Thử đổi bộ lọc hoặc lập đề nghị hoàn trả mới." />}
                </div>
                {pages > 1 && <div className="emu-row" style={{ justifyContent: 'center', padding: 12 }}><button className="emu-btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button><span className="emu-muted">Trang {page}/{pages}</span><button className="emu-btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau</button></div>}
            </div>
        </div>
    );
}