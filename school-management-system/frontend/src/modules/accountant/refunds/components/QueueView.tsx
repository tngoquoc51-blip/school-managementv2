'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, useConfirm } from '@/modules/homeroom/awards/components/Overlay';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Empty, Field, Skel } from '@/modules/homeroom/awards/components/ui';
import { cx, downloadCsv, fmtDate, relTime } from '@/modules/homeroom/awards/utils';
import { errMsg, refundApi } from '../refundService';
import type { Ctx, RefundRow } from '../types';
import R from './ricons';
import { vnd } from './shared';

/** mode = 'approve': hàng đợi chờ duyệt · mode = 'pay': hàng đợi chờ chi */
export default function QueueView({ ctx, mode }: { ctx: Ctx; mode: 'approve' | 'pay' }) {
    const { meta, tick, refresh, openRequest } = ctx;
    const toast = useToast();
    const confirm = useConfirm();
    const [rows, setRows] = useState<RefundRow[] | null>(null);
    const [picked, setPicked] = useState<number[]>([]);
    const [method, setMethod] = useState('');
    const [reject, setReject] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const set = meta.settings;

    const load = useCallback(async () => {
        try { const r = await refundApi.list({ status: mode === 'approve' ? 'pending' : 'approved', per_page: 200 }); setRows([...r.items].reverse()); setPicked([]); }
        catch (e) { toast.error('Không tải được hàng đợi', errMsg(e)); }
    }, [mode, toast]);
    useEffect(() => { load(); }, [load, tick]);

    const shown = useMemo(() => (rows ?? []).filter((r) => !method || r.payout_method === method), [rows, method]);
    const canAct = (r: RefundRow) => meta.actor.is_approver || (meta.actor.role === 'accountant' && r.amount < set.approval_threshold);
    const mine = (r: RefundRow) => meta.actor.id !== null && r.requested_by_id === meta.actor.id && meta.actor.role !== 'super_admin';
    const selectable = shown.filter((r) => (mode === 'pay' ? ['cash', 'wallet', 'offset'].includes(r.payout_method) : canAct(r) && !mine(r)));
    const sum = shown.filter((r) => picked.includes(r.id)).reduce((a, r) => a + r.amount, 0);
    const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
    const overdue = (r: RefundRow) => !!r.submitted_at && Date.now() - new Date(r.submitted_at.replace(' ', 'T')).getTime() > set.sla_days * 86400000;

    const bulk = async (action: 'approve' | 'reject', note?: string) => {
        setBusy(true);
        try {
            const r = await refundApi.bulk(action, picked, note);
            r.ok && toast.success(`Đã ${action === 'approve' ? 'duyệt' : 'từ chối'} ${r.ok} phiếu`);
            r.errors.length && toast.warning(`${r.errors.length} phiếu không xử lý được`, r.errors[0].message);
            setReject(null); refresh();
        } catch (e) { toast.error('Không xử lý được', errMsg(e)); }
        finally { setBusy(false); }
    };

    const payMany = async () => {
        if (!(await confirm({ title: `Chi ${picked.length} phiếu?`, message: `Tổng ${vnd(sum)}. Hệ thống sẽ ghi sổ từng phiếu (cộng ví / bù trừ hóa đơn / xác nhận tiền mặt).`, confirmText: 'Xác nhận chi' }))) return;
        setBusy(true); let ok = 0; const fails: string[] = [];
        for (const id of picked) { try { await refundApi.pay(id); ok++; } catch (e) { fails.push(errMsg(e)); } }
        setBusy(false);
        ok && toast.success(`Đã chi ${ok} phiếu`); fails.length && toast.warning(`${fails.length} phiếu không chi được`, fails[0]); refresh();
    };

    const exportBank = () => {
        const sel = shown.filter((r) => r.payout_method === 'bank_transfer' && (picked.length ? picked.includes(r.id) : true));
        if (!sel.length) { toast.info('Không có phiếu chuyển khoản', 'Chọn nhóm "Chuyển khoản" để xuất danh sách.'); return; }
        downloadCsv('danh-sach-chuyen-khoan.csv', [['STT', 'Tên chủ tài khoản', 'Số tài khoản', 'Ngân hàng', 'Số tiền', 'Nội dung', 'Mã phiếu'], ...sel.map((r, i) => [i + 1, r.bank_account_name, r.bank_account_no, r.bank_name, r.amount, `Hoan tra ${r.student_code} ${r.code}`, r.code])]);
        toast.success(`Đã xuất ${sel.length} dòng chuyển khoản`, 'Dùng file này để chuyển khoản hàng loạt qua ngân hàng điện tử.');
    };

    const methods = Object.entries(meta.methods);

    return (
        <div className="emu-page">
            {mode === 'approve' && !meta.actor.is_approver && <div className="rf-alert"><R name="shield" /> Bạn chỉ duyệt được phiếu dưới {vnd(set.approval_threshold)} và không được duyệt phiếu do chính mình lập.</div>}
            <div className="emu-card">
                <div className="emu-card-h" style={{ flexWrap: 'wrap' }}>
                    <h3>{mode === 'approve' ? 'Phiếu chờ duyệt' : 'Phiếu chờ chi tiền'}</h3><span className="emu-sub">{shown.length} phiếu · {vnd(shown.reduce((a, r) => a + r.amount, 0))}</span><span className="emu-spacer" />
                    {picked.length > 0 && <span className="emu-badge brand">{picked.length} chọn · {vnd(sum)}</span>}
                    {mode === 'approve' && <>
                        <button className="emu-btn danger sm" disabled={!picked.length || busy} onClick={() => setReject('')}>Từ chối</button>
                        <button className="emu-btn gold sm" disabled={!picked.length || busy} onClick={() => bulk('approve')}><R name="shield" size={14} /> Duyệt đã chọn</button>
                    </>}
                    {mode === 'pay' && <>
                        <button className="emu-btn sm" onClick={exportBank}><R name="bank" size={14} /> Xuất file chuyển khoản</button>
                        <button className="emu-btn primary sm" disabled={!picked.length || busy} onClick={payMany}><R name="banknote" size={14} /> Chi đã chọn</button>
                    </>}
                </div>
                <div className="emu-card-b">
                    {mode === 'pay' && <div className="rf-chip-row"><button className={cx('rf-chip', !method && 'on')} onClick={() => setMethod('')}>Tất cả</button>{methods.map(([k, v]) => <button key={k} className={cx('rf-chip', method === k && 'on')} onClick={() => setMethod(k)}>{v} ({(rows ?? []).filter((r) => r.payout_method === k).length})</button>)}</div>}
                    {mode === 'pay' && <p className="emu-muted" style={{ margin: '10px 0 0', fontSize: 12.5 }}>Chi hàng loạt dùng cho tiền mặt, ví và bù trừ. Phiếu chuyển khoản cần nhập mã giao dịch ngân hàng nên chi từng phiếu.</p>}
                </div>
                <div className="emu-tw">
                    {!rows ? <div style={{ padding: 18 }}><Skel h={200} /></div> : shown.length === 0 ? <Empty icon="check" title={mode === 'approve' ? 'Không có phiếu chờ duyệt' : 'Không có phiếu chờ chi'} /> : (
                        <table className="emu-table">
                            <thead><tr><th style={{ width: 40 }}><input type="checkbox" className="emu-check" checked={selectable.length > 0 && picked.length === selectable.length} onChange={() => setPicked(picked.length === selectable.length ? [] : selectable.map((r) => r.id))} /></th><th>Mã phiếu</th><th>Học sinh</th><th>Lý do</th><th>Hình thức</th><th className="r">Số tiền</th><th>{mode === 'approve' ? 'Gửi' : 'Duyệt'}</th><th /></tr></thead>
                            <tbody>{shown.map((r) => {
                                const ok = selectable.includes(r);
                                return (
                                    <tr key={r.id}>
                                        <td><input type="checkbox" className="emu-check" disabled={!ok} checked={picked.includes(r.id)} onChange={() => toggle(r.id)} /></td>
                                        <td><b>{r.code}</b></td><td>{r.student_name}<div className="emu-muted" style={{ fontSize: 11.5 }}>{r.student_code} · {r.class_name ?? '—'}</div></td>
                                        <td>{meta.reasons[r.reason]}</td><td>{meta.methods[r.payout_method]}</td>
                                        <td className="r rf-money">{vnd(r.amount)} {mode === 'approve' && r.amount >= set.approval_threshold && <span className="emu-badge gold" title="Cần Hiệu trưởng / Phó HT">BGH</span>}</td>
                                        <td className="emu-muted" style={{ fontSize: 12 }}>{mode === 'approve' ? <>{relTime(r.submitted_at)} {overdue(r) && <span className="emu-badge bad">Quá hạn</span>}<div>{r.requested_by}</div></> : <>{fmtDate(r.approved_at)}<div>{r.approved_by}</div></>}</td>
                                        <td className="r"><button className="emu-btn sm" onClick={() => openRequest(r.id)}>{mode === 'approve' ? 'Xem / Duyệt' : 'Chi tiền'}</button></td>
                                    </tr>
                                );
                            })}</tbody>
                        </table>
                    )}
                </div>
            </div>

            <Modal open={reject !== null} onClose={() => setReject(null)} width={460} title={`Từ chối ${picked.length} phiếu`}
                   footer={<><button className="emu-btn" onClick={() => setReject(null)}>Đóng</button><button className="emu-btn danger solid" disabled={busy || !(reject ?? '').trim()} onClick={() => bulk('reject', (reject ?? '').trim())}>Xác nhận từ chối</button></>}>
                <Field label="Lý do từ chối (áp dụng cho các phiếu đã chọn)"><textarea className="emu-textarea" maxLength={255} value={reject ?? ''} onChange={(e) => setReject(e.target.value)} autoFocus /></Field>
            </Modal>
        </div>
    );
}