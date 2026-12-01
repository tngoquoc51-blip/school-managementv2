'use client';

import { useEffect } from 'react';
import s from '../acc.module.css';
import { accApi } from '../api';
import { useAcc } from '../ctx';
import { CHANNEL, METHOD, P_STATUS, TERM, fmtD, fmtDT, vnd } from '../format';
import type { StudentFin } from '../types';
import { Chip, Drawer, ErrorBox, Icon, Skeleton, useAsync } from '../ui';

/** Hồ sơ tài chính từng học sinh: hóa đơn các năm, phiếu thu, miễn giảm, lịch sử nhắc nợ. */
export default function StudentDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const acc = useAcc(); const st = useAsync<StudentFin>();
    const load = () => st.run(() => accApi.student(id, acc.yearId));
    useEffect(() => { load(); }, [id, acc.tick, acc.yearId]); // eslint-disable-line react-hooks/exhaustive-deps
    const d = st.data;
    return (
        <Drawer title={d ? d.full_name : 'Hồ sơ học sinh'} sub={d ? `${d.code} · Lớp ${d.class?.name ?? '—'} · GVCN ${d.class?.homeroom ?? '—'}` : undefined} onClose={onClose}
                actions={d && d.totals.balance > 0 && acc.me.can_write ? <><button className={s.btn} onClick={() => acc.remind([d.id])}><Icon name="bell" size={15} /> Nhắc nợ</button><button className={`${s.btn} ${s.primary}`} onClick={() => acc.collect()}><Icon name="coin" size={15} /> Thu tiền</button></> : undefined}>
            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={340} /> : (
                <div className={s.stack}>
                    <div className={s.miniStats}>
                        <div><em>Tổng phải thu</em><b>{vnd(d.totals.invoiced)}</b></div><div><em>Đã thu</em><b className={s.pos}>{vnd(d.totals.paid)}</b></div>
                        <div><em>Còn nợ</em><b className={d.totals.balance > 0 ? s.neg : s.pos}>{vnd(d.totals.balance)}</b></div><div><em>Nợ quá hạn</em><b className={d.totals.overdue > 0 ? s.neg : ''}>{vnd(d.totals.overdue)}</b></div>
                    </div>
                    {d.wallet !== null && <div className={s.infoLine}><Icon name="wallet" size={16} /> Số dư ví điện tử của học sinh: <b>{vnd(d.wallet)}</b></div>}
                    <h4 className={s.h4}>Hóa đơn ({d.invoices.length})</h4>
                    <table className={s.table}><thead><tr><th>Mã</th><th>Kỳ</th><th>Hạn</th><th className={s.r}>Phải thu</th><th className={s.r}>Còn nợ</th></tr></thead>
                        <tbody>{d.invoices.map((i) => <tr key={i.id} className={s.click} onClick={() => acc.openInvoice(i.id)}><td><b>{i.code}</b></td><td>{TERM[i.term] ?? i.term}<small className={s.sub}>{i.year_label}</small></td><td>{fmtD(i.due_date)}</td><td className={s.r}>{vnd(i.total)}</td><td className={`${s.r} ${i.balance > 0 ? s.neg : s.pos}`}><b>{i.balance > 0 ? vnd(i.balance) : 'Đủ'}</b></td></tr>)}</tbody></table>
                    <h4 className={s.h4}>Phiếu thu gần đây</h4>
                    {d.payments.length === 0 ? <div className={s.muted}>Chưa có phiếu thu.</div> : d.payments.slice(0, 8).map((p) => (
                        <div key={p.id} className={s.rowLine}><div><b>{p.receipt_code}</b><small>{fmtDT(p.paid_at)} · {METHOD[p.method] ?? p.method} · {p.invoice_code}</small></div><div className={s.rowEnd}><b>{vnd(p.amount)}</b><Chip tone={P_STATUS[p.status]?.tone ?? 'mute'}>{P_STATUS[p.status]?.label ?? p.status}</Chip></div></div>
                    ))}
                    {d.waivers.length > 0 && <><h4 className={s.h4}>Miễn giảm</h4>{d.waivers.map((w) => <div key={w.id} className={s.rowLine}><div><b>{w.label}</b><small>{w.year_label}{w.note ? ' · ' + w.note : ''}</small></div><Chip tone="info">{w.percent}%</Chip></div>)}</>}
                    {d.reminders.length > 0 && <><h4 className={s.h4}>Lịch sử nhắc nợ</h4>{d.reminders.map((r) => <div key={r.id} className={s.quote}><p>{r.message}</p><small>{fmtDT(r.created_at)} · {CHANNEL[r.channel] ?? r.channel} · {r.created_by}</small></div>)}</>}
                    {d.disputes.length > 0 && <><h4 className={s.h4}>Khiếu nại</h4>{d.disputes.map((x) => <div key={x.id} className={s.quote}><p>{x.message}</p><small>{fmtD(x.created_at)} · {x.status === 'open' ? 'Chưa trả lời' : 'Đã trả lời'}</small></div>)}</>}
                </div>
            )}
        </Drawer>
    );
}