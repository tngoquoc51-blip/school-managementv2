'use client';

import { useEffect, useMemo, useState } from 'react';
import { useConfirm } from '@/modules/homeroom/awards/components/Overlay';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Empty, Skel } from '@/modules/homeroom/awards/components/ui';
import { errMsg, refundApi } from '../refundService';
import type { Ctx, Suggestion } from '../types';
import R from './ricons';
import { vnd } from './shared';

export default function SuggestionsView({ ctx }: { ctx: Ctx }) {
    const { meta, tick, refresh, newRequest } = ctx;
    const toast = useToast();
    const confirm = useConfirm();
    const [rows, setRows] = useState<Suggestion[] | null>(null);
    const [picked, setPicked] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);

    useEffect(() => { refundApi.suggestions().then((r) => { setRows(r); setPicked([]); }).catch((e) => toast.error('Không tải được gợi ý', errMsg(e))); }, [tick, toast]);

    const total = useMemo(() => (rows ?? []).filter((r) => picked.includes(r.invoice_id)).reduce((a, r) => a + r.excess, 0), [rows, picked]);
    const all = rows && rows.length > 0 && picked.length === rows.length;
    const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

    const one = (s: Suggestion) => newRequest({
        student: { id: s.student_id, code: s.student_code, full_name: s.full_name, class_name: null }, source: 'invoice', invoice_id: s.invoice_id,
        amount: s.excess, reason: s.reason, evidence: `Hóa đơn ${s.invoice_code}: đã nộp ${vnd(s.paid)}, phải nộp ${vnd(s.invoice_status === 'cancelled' ? 0 : s.total)}`,
    });

    const createDrafts = async () => {
        const sel = (rows ?? []).filter((r) => picked.includes(r.invoice_id));
        if (!sel.length || !(await confirm({ title: `Lập ${sel.length} phiếu nháp?`, message: `Tổng ${vnd(total)}. Hình thức chi mặc định là tiền mặt, bạn có thể sửa từng phiếu trước khi gửi duyệt.`, confirmText: 'Lập phiếu nháp' }))) return;
        setBusy(true);
        let ok = 0; const fails: string[] = [];
        for (const s of sel) {
            try {
                await refundApi.create({
                    student_id: s.student_id, source: 'invoice', invoice_id: s.invoice_id, reason: s.reason, amount: s.excess, payout_method: 'cash', offset_invoice_id: null,
                    evidence: `Hệ thống phát hiện: hóa đơn ${s.invoice_code} đã nộp ${vnd(s.paid)}, phải nộp ${vnd(s.invoice_status === 'cancelled' ? 0 : s.total)}`, note: 'Lập tự động từ gợi ý hoàn trả', submit: false,
                });
                ok++;
            } catch (e) { fails.push(`${s.student_code}: ${errMsg(e)}`); }
        }
        setBusy(false);
        ok && toast.success(`Đã lập ${ok} phiếu nháp`, 'Vào tab Phiếu hoàn trả để kiểm tra và gửi duyệt.');
        fails.length && toast.warning(`${fails.length} phiếu không lập được`, fails[0]);
        refresh();
    };

    return (
        <div className="emu-page">
            <div className="rf-alert"><R name="sparkles" /> Hệ thống đối chiếu hóa đơn với các khoản đã thu (đã xác nhận) và phát hiện học sinh nộp thừa hoặc hóa đơn đã hủy nhưng còn tiền chưa hoàn.</div>
            <div className="emu-card">
                <div className="emu-card-h" style={{ flexWrap: 'wrap' }}>
                    <h3>Khoản nộp thừa chưa hoàn</h3><span className="emu-sub">{rows?.length ?? 0} hóa đơn</span><span className="emu-spacer" />
                    {picked.length > 0 && <span className="emu-badge brand">{picked.length} chọn · {vnd(total)}</span>}
                    <button className="emu-btn primary sm" disabled={!picked.length || busy} onClick={createDrafts}><R name="plus" size={14} /> Lập phiếu nháp cho mục đã chọn</button>
                </div>
                <div className="emu-tw" style={{ marginTop: 10 }}>
                    {!rows ? <div style={{ padding: 18 }}><Skel h={200} /></div> : rows.length === 0 ? <Empty icon="check" title="Không có khoản nào cần hoàn" text="Tất cả khoản nộp thừa đã có phiếu hoàn trả." /> : (
                        <table className="emu-table">
                            <thead><tr><th style={{ width: 40 }}><input type="checkbox" className="emu-check" checked={!!all} onChange={() => setPicked(all ? [] : rows.map((r) => r.invoice_id))} /></th><th>Học sinh</th><th>Hóa đơn</th><th className="r">Phải nộp</th><th className="r">Đã nộp</th><th className="r">Đang/đã hoàn</th><th className="r">Có thể hoàn</th><th /></tr></thead>
                            <tbody>{rows.map((s) => (
                                <tr key={s.invoice_id}>
                                    <td><input type="checkbox" className="emu-check" checked={picked.includes(s.invoice_id)} onChange={() => toggle(s.invoice_id)} /></td>
                                    <td><b>{s.full_name}</b><div className="emu-muted" style={{ fontSize: 11.5 }}>{s.student_code}</div></td>
                                    <td>{s.invoice_code} {s.invoice_status === 'cancelled' && <span className="emu-badge bad">Đã hủy</span>}<div className="emu-muted emu-clip" style={{ fontSize: 11.5, maxWidth: 260 }}>{s.title}</div></td>
                                    <td className="r rf-money">{vnd(s.invoice_status === 'cancelled' ? 0 : s.total)}</td><td className="r rf-money">{vnd(s.paid)}</td><td className="r rf-money">{vnd(s.refunded)}</td>
                                    <td className="r rf-money" style={{ color: 'var(--ok)' }}>{vnd(s.excess)}</td>
                                    <td className="r"><button className="emu-btn sm" onClick={() => one(s)}>Lập phiếu</button></td>
                                </tr>
                            ))}</tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
}