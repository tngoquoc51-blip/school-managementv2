'use client';
import { useCallback, useEffect, useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { METHOD, fmtDateTime, money } from './format';
import { Avatar, Empty, Icon, PayBadge, Pager, Skeleton, useDebounced, useUI } from './ui';
import CollectModal, { CollectTarget } from './CollectModal';
import { printReceipt } from './receipt';
import type { Paged, PaymentRow, StudentHit } from './types';

export default function PaymentsTab() {
    const { campaign, tick, refresh, canWrite, meta } = useBh();
    const { toast, confirm } = useUI();
    const [sq, setSq] = useState('');
    const dsq = useDebounced(sq, 300);
    const [hits, setHits] = useState<StudentHit[]>([]);
    const [target, setTarget] = useState<CollectTarget | null>(null);

    const [f, setF] = useState({ q: '', status: '', method: '', from: '', to: '' });
    const dq = useDebounced(f.q, 300);
    const [page, setPage] = useState(1);
    const [res, setRes] = useState<Paged<PaymentRow> | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!campaign || dsq.trim().length < 2) { setHits([]); return; }
        bApi.searchStudents(campaign.id, dsq).then(setHits).catch(() => setHits([]));
    }, [campaign, dsq, tick]);

    const load = useCallback(async () => {
        if (!campaign) return;
        setLoading(true);
        try { setRes(await bApi.payments({ ...f, q: dq, campaign_id: campaign.id, page, per_page: 20 })); }
        catch (e) { toast('error', 'Không tải được phiếu thu', errMsg(e)); } finally { setLoading(false); }
    }, [campaign, f, dq, page, toast]);
    useEffect(() => { load(); }, [load, tick]);

    const set = (k: keyof typeof f, v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };

    const cancel = async (p: PaymentRow) => {
        const c = await confirm({ title: `Hủy phiếu thu ${p.receipt_code}`, message: `${p.full_name} · ${money(p.amount)}. Phiếu bị hủy sẽ không còn được tính vào số tiền đã đóng.`, okText: 'Hủy phiếu', danger: true, reason: { label: 'Lý do hủy', required: true, placeholder: 'Ví dụ: nhập sai số tiền' } });
        if (!c.ok) return;
        try { await bApi.cancelPayment(p.id, c.text); toast('success', 'Đã hủy phiếu thu', p.receipt_code); refresh(); }
        catch (e) { toast('error', 'Chưa hủy được phiếu', errMsg(e)); }
    };
    const reprint = (p: PaymentRow) => printReceipt({ code: p.receipt_code, student: p.full_name || '', studentCode: p.student_code, className: p.class_name, amount: p.amount, method: p.method, reference: p.reference, campaign: campaign?.name || '', by: p.created_by, at: p.paid_at }) || toast('warning', 'Trình duyệt đang chặn cửa sổ in');

    const open = campaign?.status === 'open';

    return (
        <div className="bh-stack">
            {canWrite && (
                <section className="bh-card">
                    <div className="hd"><h3>Lập phiếu thu BHYT</h3><span className="bh-sub">Gõ tên hoặc mã học sinh (từ 2 ký tự). Chỉ hiện học sinh đóng BHYT qua trường.</span></div>
                    {!open && <div className="bh-callout warn"><Icon n="alert" /><div>Đợt <b>{campaign?.name}</b> đang ở trạng thái “{campaign?.status === 'closed' ? 'đã chốt' : 'nháp'}” nên chưa lập được phiếu thu. Mở thu ở tab <b>Đợt tham gia</b>.</div></div>}
                    <div className="bh-search" style={{ maxWidth: 520 }}><Icon n="search" /><input className="bh-input" value={sq} onChange={(e) => setSq(e.target.value)} placeholder="Ví dụ: Nguyễn Văn A hoặc HS250126" aria-label="Tìm học sinh để thu tiền" disabled={!open} /></div>
                    {hits.length > 0 && (
                        <div className="bh-todo" style={{ marginTop: 12 }}>
                            {hits.map((h) => (
                                <button key={h.enrollment_id} disabled={h.due <= 0} onClick={() => setTarget({ enrollment_id: h.enrollment_id, full_name: h.full_name, student_code: h.student_code, class_name: h.class_name, premium: h.premium, due: h.due })}>
                                    <Avatar name={h.full_name} />
                                    <span className="t"><b>{h.full_name}</b><span>{h.student_code} · Lớp {h.class_name || '—'}</span></span>
                                    <PayBadge s={h.pay_status} />
                                    <b style={{ minWidth: 110, textAlign: 'right' }}>{h.due > 0 ? money(h.due) : 'Đã đủ'}</b>
                                </button>
                            ))}
                        </div>
                    )}
                    {dsq.trim().length >= 2 && hits.length === 0 && <p className="bh-sub" style={{ marginTop: 10 }}>Không tìm thấy học sinh đóng BHYT qua trường với từ khóa này.</p>}
                </section>
            )}

            <section>
                <div className="bh-bar2">
                    <div className="bh-search"><Icon n="search" /><input className="bh-input" placeholder="Tìm số phiếu, tên, mã giao dịch…" value={f.q} onChange={(e) => set('q', e.target.value)} aria-label="Tìm phiếu thu" /></div>
                    <select className="bh-sel" value={f.status} onChange={(e) => set('status', e.target.value)} aria-label="Trạng thái"><option value="">Mọi trạng thái</option><option value="confirmed">Hiệu lực</option><option value="cancelled">Đã hủy</option></select>
                    <select className="bh-sel" value={f.method} onChange={(e) => set('method', e.target.value)} aria-label="Hình thức"><option value="">Mọi hình thức</option>{meta.methods.map((m) => <option key={m} value={m}>{METHOD[m] || m}</option>)}</select>
                    <input type="date" className="bh-input" style={{ width: 'auto' }} value={f.from} onChange={(e) => set('from', e.target.value)} aria-label="Từ ngày" />
                    <input type="date" className="bh-input" style={{ width: 'auto' }} value={f.to} onChange={(e) => set('to', e.target.value)} aria-label="Đến ngày" />
                    <span style={{ flex: 1 }} />
                    <button className="bh-btn" onClick={() => campaign && bApi.exportCsv('payments', campaign.id).catch((e) => toast('error', 'Chưa xuất được file', errMsg(e)))}><Icon n="download" /> Xuất Excel</button>
                </div>
                <div className="bh-card flush">
                    {loading && !res ? <Skeleton rows={7} /> : !res || res.data.length === 0 ? (
                        <Empty icon="wallet" title="Chưa có phiếu thu nào" hint="Phiếu thu lập ở trên sẽ hiện tại đây. Khoản BHYT nằm trong hóa đơn đầu năm không tạo phiếu riêng." />
                    ) : (
                        <>
                            <div className="bh-tablewrap" style={{ opacity: loading ? 0.6 : 1 }}>
                                <table className="bh-table">
                                    <thead><tr><th>Số phiếu</th><th>Học sinh</th><th>Hình thức</th><th className="bh-num">Số tiền</th><th>Thời gian</th><th>Người thu</th><th>Trạng thái</th><th /></tr></thead>
                                    <tbody>
                                    {res.data.map((p) => (
                                        <tr key={p.id} style={p.status === 'cancelled' ? { opacity: 0.6 } : undefined}>
                                            <td><b className="bh-code">{p.receipt_code}</b></td>
                                            <td><div className="who"><Avatar name={p.full_name || '?'} /><div><b>{p.full_name}</b><span>{p.student_code} · {p.class_name || '—'}</span></div></div></td>
                                            <td>{METHOD[p.method] || p.method}{p.reference && <div className="bh-sub">{p.reference}</div>}</td>
                                            <td className="bh-num"><b>{money(p.amount)}</b></td>
                                            <td>{fmtDateTime(p.paid_at)}</td>
                                            <td>{p.created_by}</td>
                                            <td>{p.status === 'confirmed' ? <span className="bh-chip okc">Hiệu lực</span> : <span className="bh-chip expired" title={`${p.cancel_reason || ''} (${p.cancelled_by || ''})`}>Đã hủy</span>}</td>
                                            <td className="bh-num">
                                                {p.status === 'confirmed' && <button className="bh-btn sm" onClick={() => reprint(p)} title="In lại biên lai"><Icon n="print" /></button>}{' '}
                                                {canWrite && p.status === 'confirmed' && <button className="bh-btn bad sm" onClick={() => cancel(p)}>Hủy</button>}
                                            </td>
                                        </tr>
                                    ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="bh-foot"><span>Tổng tiền các phiếu còn hiệu lực theo bộ lọc: <b>{money(res.summary?.amount)}</b></span></div>
                            <Pager page={res.page} last={res.last_page} total={res.total} onPage={setPage} unit="phiếu" />
                        </>
                    )}
                </div>
            </section>

            {target && <CollectModal target={target} onClose={() => setTarget(null)} onDone={() => { refresh(); setSq(''); }} />}
        </div>
    );
}