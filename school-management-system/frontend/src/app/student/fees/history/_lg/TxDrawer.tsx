'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Btn, Drawer, Empty, Icon, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { feeApi } from '../../_shared/api';
import { printReceipt } from './exportLg';
import { api, Detail, fmtDT, fmtDate, KIND, LgError, signed, vnd } from './lib';

export default function TxDrawer({ source, id, onClose, onChanged }: { source: 'payment' | 'wallet'; id: number; onClose: () => void; onChanged: () => void }) {
    const { toast, confirm } = useFeedback();
    const [d, setD] = useState<Detail | null>(null);
    const [err, setErr] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState('');
    const load = () => api.detail(source, id).then((x) => { setD(x); setNote(x.item.note ?? ''); }).catch((e) => setErr(e instanceof LgError ? e.message : 'Không tải được giao dịch.'));
    useEffect(() => { void load(); }, [source, id]); // eslint-disable-line react-hooks/exhaustive-deps

    const fail = (e: unknown, t: string) => toast({ tone: 'error', title: t, text: e instanceof Error ? e.message : 'Vui lòng thử lại.' });
    const saveNote = async (patch: { note?: string; starred?: boolean }, ok: string) => {
        setBusy('note');
        try { const r = await api.note(source, id, patch); setD((x) => (x ? { ...x, item: { ...x.item, note: r.note, starred: r.starred } } : x)); toast({ tone: 'success', title: ok }); onChanged(); }
        catch (e) { fail(e, 'Chưa lưu được'); } finally { setBusy(''); }
    };
    const cancel = async () => {
        const c = await confirm({ title: 'Hủy giao dịch này?', text: 'Giao dịch đang chờ kế toán xác nhận sẽ bị hủy. Em có thể nộp lại sau.', confirmLabel: 'Hủy giao dịch', tone: 'danger' });
        if (!c.ok) return;
        setBusy('cancel');
        try { await feeApi(`payments/${id}/cancel`, { method: 'POST' }); toast({ tone: 'success', title: 'Đã hủy giao dịch' }); onChanged(); await load(); }
        catch (e) { fail(e, 'Chưa hủy được'); } finally { setBusy(''); }
    };
    const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast({ tone: 'success', title: 'Đã sao chép mã giao dịch' }); } catch { toast({ tone: 'warn', title: 'Không sao chép được', text }); } };

    const r = d?.item;
    return (
        <Drawer title="Chi tiết giao dịch" sub={r ? `${KIND[r.kind].label} · ${fmtDT(r.at)}` : undefined} onClose={onClose}
                actions={r && <Btn size="sm" icon="star" onClick={() => saveNote({ starred: !r.starred }, r.starred ? 'Đã bỏ gắn sao' : 'Đã gắn sao')}>{r.starred ? 'Bỏ sao' : 'Gắn sao'}</Btn>}
                foot={d && (d.actions.can_cancel || d.actions.can_print || d.actions.continue_url) ? <>
                    {d.actions.can_cancel && <Btn kind="danger" icon="x" busy={busy === 'cancel'} onClick={cancel}>Hủy giao dịch</Btn>}
                    {d.actions.can_print && <Btn icon="print" onClick={() => { if (!printReceipt(d)) toast({ tone: 'warn', title: 'Trình duyệt chặn cửa sổ in' }); }}>In biên lai</Btn>}
                    {d.actions.continue_url && <Link href={d.actions.continue_url} className="lg-btn solid">Thanh toán tiếp</Link>}
                </> : undefined}>
            {err ? <Empty icon="alert" title="Không mở được giao dịch" text={err} /> : !d || !r ? <Skeleton rows={4} h={70} /> : (
                <div className="lg-dr">
                    <div className={`lg-dr-amt ${r.direction} ${r.status}`}>
                        <span>{r.title}</span><b>{signed(r)}</b><span className={`lg-badge ${r.status}`}><i />{r.status_label}</span>
                    </div>
                    {r.status === 'failed' && r.reason && <div className="gn-callout warn"><Icon n="alert" s={16} /><p><b>Lý do từ chối:</b> {r.reason}</p></div>}
                    {r.status === 'pending' && <div className="gn-callout info"><Icon n="clock" s={16} /><p>{r.source === 'payment' ? 'Đang chờ kế toán xác nhận đã nhận tiền. Em sẽ nhận thông báo khi có kết quả.' : 'Đang chờ cổng thanh toán xác nhận. Nếu đã trừ tiền nhưng chưa thấy cộng ví, hãy liên hệ kế toán kèm mã giao dịch.'}</p></div>}

                    <dl className="lg-kv">
                        <div><dt>Mã giao dịch</dt><dd>{r.ref ?? '—'}{r.ref && <button className="lg-copy" onClick={() => copy(r.ref!)} aria-label="Sao chép mã"><Icon n="copy" s={14} /></button>}</dd></div>
                        <div><dt>Phương thức</dt><dd>{r.method_label}</dd></div>
                        <div><dt>Thời gian</dt><dd>{fmtDT(r.at)}</dd></div>
                        <div><dt>Học sinh</dt><dd>{d.student.name} ({d.student.code})</dd></div>
                        <div><dt>Số dư ví hiện tại</dt><dd>{vnd(d.balance)}</dd></div>
                    </dl>

                    {d.invoice && (
                        <section className="lg-inv">
                            <h4><Icon n="file" s={16} />Hóa đơn liên quan</h4>
                            <b>{d.invoice.title}</b><em>{d.invoice.code} · hạn {fmtDate(d.invoice.due_date)}</em>
                            <div className="lg-bar"><i style={{ width: `${Math.min(100, (d.invoice.paid / Math.max(1, d.invoice.total)) * 100)}%` }} /></div>
                            <p>Đã nộp {vnd(d.invoice.paid)} / {vnd(d.invoice.total)}{d.invoice.remaining > 0 ? ` · còn ${vnd(d.invoice.remaining)}` : ' · đã nộp đủ'}</p>
                            {d.actions.invoice_url && <Link href={d.actions.invoice_url} className="lg-link">Mở hóa đơn, khiếu nại nếu sai</Link>}
                        </section>
                    )}

                    <section><h4><Icon n="history" s={16} />Tiến trình</h4>
                        <ol className="gn-tl">{d.timeline.map((t, i) => (<li key={i} className={i === d.timeline.length - 1 ? 'ac-approved' : 'ac-created'}><i /><div><p>{t.text}</p><time>{fmtDT(t.at)}{t.actor ? ` · ${t.actor}` : ''}</time></div></li>))}</ol>
                    </section>

                    <section><h4><Icon n="comment" s={16} />Ghi chú của em</h4>
                        <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: đã chuyển khoản cho cô thủ quỹ ngày 5/12, giữ lại ảnh chụp màn hình…" />
                        <Btn size="sm" icon="save" busy={busy === 'note'} disabled={note.trim() === (r.note ?? '')} onClick={() => saveNote({ note }, 'Đã lưu ghi chú')}>Lưu ghi chú</Btn>
                    </section>
                </div>
            )}
        </Drawer>
    );
}