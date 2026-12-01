// Đặt tại: frontend/src/modules/accountant/reports/views/TransactionsView.tsx
'use client';
import { useEffect, useState } from 'react';
import { rp, errMsg } from '../api';
import { METHOD, PAY_STATUS, dmyHm, vnd } from '../format';
import { Badge, Card, Modal, Pager, Skeleton } from '../ui';
import type { ViewProps } from './shared';

export default function TransactionsView({ f, notify, nav }: ViewProps) {
    const [q, setQ] = useState(''); const [status, setStatus] = useState<string>(nav?.status ?? '');
    const [method, setMethod] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
    const [page, setPage] = useState(1); const [d, setD] = useState<any>(null); const [tick, setTick] = useState(0);
    const [rej, setRej] = useState<any>(null); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
    const PER = 25;

    useEffect(() => { setPage(1); }, [f.year, f.term, f.grade, f.class_id, q, status, method, from, to]);
    useEffect(() => {
        const h = setTimeout(() => { setD(null); rp.transactions({ ...f, q, status, method, from, to, page, per_page: PER }).then(setD).catch((e) => notify('err', errMsg(e))); }, q ? 300 : 0);
        return () => clearTimeout(h);
    }, [f.year, f.term, f.grade, f.class_id, q, status, method, from, to, page, tick]); // eslint-disable-line

    const confirm = async (p: any) => {
        setBusy(true);
        try { await rp.confirmPayment(p.id); notify('ok', `Đã xác nhận phiếu ${p.receipt_code}`); setTick((t) => t + 1); }
        catch (e) { notify('err', errMsg(e)); } finally { setBusy(false); }
    };
    const doReject = async () => {
        if (!reason.trim()) return notify('err', 'Nhập lý do từ chối');
        setBusy(true);
        try { await rp.rejectPayment(rej.id, reason.trim()); notify('ok', `Đã từ chối phiếu ${rej.receipt_code}`); setRej(null); setReason(''); setTick((t) => t + 1); }
        catch (e) { notify('err', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Card title="Giao dịch / phiếu thu" right={d && <span className="rp-sub">{d.total} phiếu · tổng {vnd(d.sum_amount)}</span>}>
            <div className="rp-toolbar">
                <input type="search" placeholder="Số phiếu, tên, mã HS, hóa đơn…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
                <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Mọi trạng thái</option><option value="confirmed">Đã xác nhận</option><option value="pending">Chờ xác nhận</option><option value="rejected">Từ chối</option></select>
                <select value={method} onChange={(e) => setMethod(e.target.value)}><option value="">Mọi hình thức</option>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            {!d ? <Skeleton rows={6} /> : (
                <>
                    <div className="rp-table-wrap">
                        <table className="rp-table">
                            <thead><tr><th>Số phiếu</th><th>Học sinh</th><th>Lớp</th><th>Hóa đơn</th><th className="r">Số tiền</th><th>Hình thức</th><th>Ngày nộp</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {d.rows.length === 0 && <tr><td colSpan={9} className="rp-empty">Không có giao dịch</td></tr>}
                            {d.rows.map((p: any) => (
                                <tr key={p.id}>
                                    <td><b>{p.receipt_code}</b></td><td>{p.full_name}<div className="rp-sub">{p.student_code}</div></td><td>{p.class_name ?? '—'}</td><td>{p.invoice_code}</td>
                                    <td className="r rp-money g">{vnd(p.amount)}</td><td>{METHOD[p.method] ?? p.method ?? '—'}</td><td>{dmyHm(p.paid_at)}</td>
                                    <td><Badge c={PAY_STATUS[p.status]?.c ?? 'mute'}>{PAY_STATUS[p.status]?.l ?? p.status}</Badge></td>
                                    <td style={{ whiteSpace: 'nowrap' }}>{p.status === 'pending' && <>
                                        <button className="rp-btn sm ok" disabled={busy} onClick={() => confirm(p)}>Xác nhận</button>{' '}
                                        <button className="rp-btn sm bad" disabled={busy} onClick={() => setRej(p)}>Từ chối</button></>}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                    <Pager page={page} total={d.total} per={PER} onPage={setPage} />
                </>
            )}
            {rej && (
                <Modal title={`Từ chối phiếu ${rej.receipt_code}`} onClose={() => setRej(null)}
                       foot={<><button className="rp-btn" onClick={() => setRej(null)}>Hủy</button><button className="rp-btn bad" disabled={busy} onClick={doReject}>Xác nhận từ chối</button></>}>
                    <p>{rej.full_name} · {vnd(rej.amount)}</p>
                    <label className="rp-field"><span>Lý do từ chối *</span><textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: Không nhận được tiền chuyển khoản" /></label>
                </Modal>
            )}
        </Card>
    );
}