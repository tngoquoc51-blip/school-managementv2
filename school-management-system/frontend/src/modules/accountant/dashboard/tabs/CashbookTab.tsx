'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { fmtD, fmtDT, isoToday, vnd } from '../format';
import type { Cashbook } from '../types';
import { Card, Chip, Empty, ErrorBox, Field, Icon, Modal, Skeleton, Stat, useAsync, useToast } from '../ui';

export default function CashbookTab() {
    const acc = useAcc(); const toast = useToast(); const st = useAsync<Cashbook>();
    const [date, setDate] = useState(isoToday()); const [close, setClose] = useState(false);
    useEffect(() => { if (acc.tabFilter?.tab === 'cashbook' && acc.tabFilter.value) setDate(acc.tabFilter.value); }, [acc.tabFilter]);
    const load = () => st.run(() => accApi.cashbook(date));
    useEffect(() => { load(); }, [date, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    return (
        <div className={s.stack}>
            <div className={s.seg}><label className={s.dateLbl}><Icon name="calendar" size={15} /> Ngày <input className={s.input} type="date" max={isoToday()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label><span className={s.grow} />
                <button className={s.btn} onClick={() => window.print()}><Icon name="print" size={15} /> In sổ quỹ</button>
                {acc.me.can_write && d && !d.closing && <button className={`${s.btn} ${s.primary}`} onClick={() => setClose(true)}><Icon name="lock" size={15} /> Chốt quỹ ngày</button>}</div>
            {!d ? <Skeleton h={320} /> : (
                <>
                    <div className={s.stats}>
                        <Stat icon="wallet" tone="ok" label="Tổng thu trong ngày" value={vnd(d.total)} sub={`${d.receipts} phiếu thu`} />
                        {d.by_method.map((m) => <Stat key={m.key} icon={m.key === 'cash' ? 'coin' : 'receipt'} tone={m.key === 'cash' ? 'warn' : 'info'} label={m.label} value={vnd(m.amount)} />)}
                    </div>
                    {d.closing ? <div className={s.okLine}><Icon name="lock" size={16} /> Đã chốt quỹ lúc {fmtDT(d.closing.created_at)} bởi {d.closing.closed_by}. Tiền mặt kiểm đếm {vnd(d.closing.cash_counted)} — {d.closing.diff === 0 ? 'khớp sổ' : `lệch ${vnd(d.closing.diff)}`}.{d.closing.note ? ' Ghi chú: ' + d.closing.note : ''}</div> : d.receipts > 0 ? <div className={s.infoLine}><Icon name="info" size={16} /> Ngày này chưa được chốt quỹ. Tiền mặt theo sổ: <b>{vnd(d.cash_expected)}</b>.</div> : null}
                    <div className={s.grid2}>
                        <Card title="Phiếu thu trong ngày" sub={fmtD(d.date)} flush>
                            {d.items.length === 0 ? <Empty icon="receipt" title="Không có phiếu thu trong ngày" /> : <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Giờ</th><th>Số phiếu</th><th>Học sinh</th><th>Hình thức</th><th className={s.r}>Số tiền</th></tr></thead>
                                <tbody>{d.items.map((i) => <tr key={i.id}><td>{fmtDT(i.paid_at).split(' ')[1]}</td><td><b>{i.receipt_code}</b><small className={s.sub}>{i.invoice_code}</small></td><td>{i.student}<small className={s.sub}>{i.student_code}</small></td><td>{acc.lk.methods[i.method] ?? i.method}</td><td className={s.r}><b>{vnd(i.amount)}</b></td></tr>)}</tbody></table></div>}
                        </Card>
                        <div className={s.stack}>
                            <Card title="Theo người thu">{d.by_staff.length === 0 ? <Empty title="Chưa có dữ liệu" /> : d.by_staff.map((x) => <div key={x.name} className={s.rowLine}><div><b>{x.name}</b><small>{x.count} phiếu</small></div><b>{vnd(x.amount)}</b></div>)}</Card>
                            <Card title="Lịch sử chốt quỹ" sub="30 lần gần nhất">{d.closings.length === 0 ? <Empty icon="lock" title="Chưa có lần chốt nào" /> : d.closings.slice(0, 8).map((c) => <button key={c.id} className={`${s.rowLine} ${s.rowBtn}`} onClick={() => setDate(c.close_date)}><div><b>{fmtD(c.close_date)}</b><small>{c.receipts} phiếu · {c.closed_by}</small></div><div className={s.rowEnd}><b>{vnd(c.total_collected)}</b><Chip tone={c.diff === 0 ? 'ok' : 'warn'}>{c.diff === 0 ? 'Khớp' : 'Lệch ' + vnd(c.diff)}</Chip></div></button>)}</Card>
                        </div>
                    </div>
                    {close && <CloseDialog d={d} onClose={() => setClose(false)} onDone={() => { setClose(false); toast('ok', 'Đã chốt quỹ ngày ' + fmtD(d.date)); acc.reloadAll(); }} />}
                </>
            )}
        </div>
    );
}

function CloseDialog({ d, onClose, onDone }: { d: Cashbook; onClose: () => void; onDone: () => void }) {
    const [counted, setCounted] = useState(String(d.cash_expected)); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const diff = Number(counted || 0) - d.cash_expected;
    const go = async () => { setBusy(true); setErr(''); try { await accApi.closeDay({ date: d.date, cash_counted: Number(counted || 0), note: note.trim() }); onDone(); } catch (e) { setErr(errorMessage(e)); setBusy(false); } };
    return (
        <Modal title={`Chốt quỹ ngày ${fmtD(d.date)}`} sub="Đối chiếu tiền mặt thực tế với sổ phiếu thu" onClose={onClose} foot={<><button className={s.btn} onClick={onClose}>Hủy bỏ</button><button className={`${s.btn} ${s.primary}`} disabled={busy} onClick={go}>{busy ? 'Đang chốt…' : 'Chốt quỹ'}</button></>}>
            <div className={s.kv}><span>Tổng thu trong ngày</span><b>{vnd(d.total)}</b><span>Tiền mặt theo sổ</span><b>{vnd(d.cash_expected)}</b></div>
            <Field label="Tiền mặt kiểm đếm thực tế (đ)"><input className={s.input} inputMode="numeric" value={counted} onChange={(e) => setCounted(e.target.value.replace(/[^\d]/g, ''))} autoFocus /></Field>
            <div className={diff === 0 ? s.okLine : s.errLine}>{diff === 0 ? 'Khớp với sổ quỹ' : `Chênh lệch ${diff > 0 ? 'thừa' : 'thiếu'} ${vnd(Math.abs(diff))} — bắt buộc ghi rõ nguyên nhân`}</div>
            <Field label="Ghi chú"><input className={s.input} value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} /></Field>
            {err && <div className={s.errLine}>{err}</div>}
        </Modal>
    );
}