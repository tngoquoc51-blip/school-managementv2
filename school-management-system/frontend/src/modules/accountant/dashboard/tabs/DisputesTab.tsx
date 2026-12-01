'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { fmtDT, vnd } from '../format';
import type { Dispute } from '../types';
import { Card, Chip, Empty, ErrorBox, Field, Modal, Skeleton, useAsync, useToast } from '../ui';

export default function DisputesTab() {
    const acc = useAcc(); const toast = useToast(); const st = useAsync<Dispute[]>();
    const [status, setStatus] = useState(''); const [rep, setRep] = useState<Dispute | null>(null);
    useEffect(() => { if (acc.tabFilter?.tab === 'disputes' && acc.tabFilter.value) setStatus(acc.tabFilter.value); }, [acc.tabFilter]);
    const load = () => st.run(() => accApi.disputes(acc.yearId, status));
    useEffect(() => { load(); }, [acc.yearId, acc.tick, status]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
        <div className={s.stack}>
            <div className={s.seg}>{[['', 'Tất cả'], ['open', 'Chưa trả lời'], ['answered', 'Đã trả lời']].map(([k, l]) => <button key={k} className={status === k ? s.segOn : ''} onClick={() => setStatus(k)}>{l}</button>)}</div>
            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !st.data ? <Skeleton h={260} /> : st.data.length === 0 ? <Card><Empty icon="chat" title="Không có khiếu nại" hint="Học sinh/phụ huynh gửi khiếu nại từ cổng học sinh sẽ hiện ở đây." /></Card> : (
                <div className={s.stack}>{st.data.map((d) => (
                    <Card key={d.id} title={<>Hóa đơn {d.invoice_code} · {d.student}</>} sub={`${d.student_code} · Lớp ${d.class_name ?? '—'} · ${fmtDT(d.created_at)} · ${vnd(d.total)}`} right={<Chip tone={d.status === 'open' ? 'warn' : 'ok'}>{d.status === 'open' ? 'Chưa trả lời' : 'Đã trả lời'}</Chip>}>
                        <div className={s.quote}><p>{d.message}</p></div>
                        {d.reply && <div className={`${s.quote} ${s.replyBox}`}><p>{d.reply}</p><small>{d.replied_by} · {fmtDT(d.replied_at)}</small></div>}
                        <div className={s.btnRow}>
                            <button className={s.btn} onClick={() => acc.openInvoice(d.invoice_id)}>Xem hóa đơn</button><button className={s.btn} onClick={() => acc.openStudent(d.student_id)}>Hồ sơ học sinh</button>
                            {acc.me.can_write && <button className={`${s.btn} ${s.primary}`} onClick={() => setRep(d)}>{d.status === 'open' ? 'Trả lời' : 'Sửa phản hồi'}</button>}
                        </div>
                    </Card>))}</div>
            )}
            {rep && <ReplyDialog d={rep} onClose={() => setRep(null)} onDone={() => { setRep(null); toast('ok', 'Đã gửi phản hồi'); acc.reloadAll(); }} />}
        </div>
    );
}

function ReplyDialog({ d, onClose, onDone }: { d: Dispute; onClose: () => void; onDone: () => void }) {
    const [v, setV] = useState(d.reply ?? ''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = async () => { if (v.trim().length < 5) { setErr('Nội dung tối thiểu 5 ký tự'); return; } setBusy(true); setErr(''); try { await accApi.reply(d.id, v.trim()); onDone(); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title="Phản hồi khiếu nại" sub={`${d.student} · hóa đơn ${d.invoice_code}`} onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang gửi…' : 'Gửi phản hồi'}</button></>}>
            <div className={s.quote}><p>{d.message}</p></div>
            <Field label="Nội dung trả lời"><textarea className={s.input} rows={5} value={v} onChange={(e) => setV(e.target.value)} maxLength={900} autoFocus /></Field>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}