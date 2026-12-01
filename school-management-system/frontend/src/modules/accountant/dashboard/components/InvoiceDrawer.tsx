'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { useAcc } from '../ctx';
import { METHOD, P_STATUS, TERM, fmtD, fmtDT, vnd } from '../format';
import type { InvDetail } from '../types';
import { accApi } from '../api';
import { Chip, Drawer, ErrorBox, Icon, Skeleton, useAsync } from '../ui';

export default function InvoiceDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const acc = useAcc(); const st = useAsync<InvDetail>();
    const load = () => st.run(() => accApi.invoice(id));
    useEffect(() => { load(); }, [id, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    const [showPrint] = useState(false);
    const d = st.data;
    return (
        <Drawer title={d ? `Hóa đơn ${d.code}` : 'Hóa đơn'} sub={d ? `${d.title}` : undefined} onClose={onClose}
                actions={d && d.balance > 0 && acc.me.can_write ? <button className={`${s.btn} ${s.primary}`} onClick={() => acc.collect(d.id)}><Icon name="coin" size={15} /> Thu tiền</button> : undefined}>
            {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={300} /> : (
                <div className={s.stack}>
                    <div className={s.invHead}>
                        <button className={s.link} onClick={() => acc.openStudent(d.student_id)}><b>{d.student}</b></button>
                        <span>{d.student_code} · Lớp {d.class_name ?? '—'} · GVCN {d.homeroom ?? '—'}</span>
                        <span>{TERM[d.term] ?? d.term} · Năm học {d.year_label}</span>
                    </div>
                    <div className={s.miniStats}>
                        <div><em>Phải thu</em><b>{vnd(d.total)}</b></div><div><em>Đã thu</em><b className={s.pos}>{vnd(d.paid)}</b></div>
                        <div><em>Còn nợ</em><b className={d.balance > 0 ? s.neg : s.pos}>{vnd(d.balance)}</b></div><div><em>Hạn nộp</em><b>{fmtD(d.due_date)}</b>{d.overdue_days > 0 && <small className={s.neg}>Quá hạn {d.overdue_days} ngày</small>}</div>
                    </div>
                    <h4 className={s.h4}>Chi tiết khoản thu</h4>
                    <table className={s.table}><thead><tr><th>Khoản</th><th className={s.r}>SL</th><th className={s.r}>Đơn giá</th><th className={s.r}>Giảm</th><th className={s.r}>Thành tiền</th></tr></thead>
                        <tbody>{d.lines.map((l) => <tr key={l.id}><td>{l.description}</td><td className={s.r}>{l.quantity}</td><td className={s.r}>{vnd(l.unit_price)}</td><td className={s.r}>{l.discount ? '−' + vnd(l.discount) : '—'}</td><td className={s.r}><b>{vnd(l.amount)}</b></td></tr>)}</tbody>
                        <tfoot><tr><td colSpan={4}>Giảm trừ toàn hóa đơn</td><td className={s.r}>{d.discount ? '−' + vnd(d.discount) : '—'}</td></tr></tfoot></table>
                    <h4 className={s.h4}>Lịch sử thanh toán</h4>
                    {d.payments.length === 0 ? <div className={s.muted}>Chưa có phiếu thu nào.</div> : d.payments.map((p) => (
                        <div key={p.id} className={s.rowLine}>
                            <div><b>{p.receipt_code}</b><small>{fmtDT(p.paid_at)} · {METHOD[p.method] ?? p.method}{p.reference ? ' · ' + p.reference : ''}</small>{p.reject_reason && <small className={s.neg}>Lý do: {p.reject_reason}</small>}</div>
                            <div className={s.rowEnd}><b>{vnd(p.amount)}</b><Chip tone={P_STATUS[p.status]?.tone ?? 'mute'}>{P_STATUS[p.status]?.label ?? p.status}</Chip></div>
                        </div>
                    ))}
                    {d.disputes.length > 0 && <><h4 className={s.h4}>Khiếu nại</h4>{d.disputes.map((x) => (
                        <div key={x.id} className={s.quote}><p>{x.message}</p><small>{fmtDT(x.created_at)}</small>{x.reply && <p className={s.reply}><b>{x.replied_by}:</b> {x.reply}</p>}<Chip tone={x.status === 'open' ? 'warn' : 'ok'}>{x.status === 'open' ? 'Chưa trả lời' : 'Đã trả lời'}</Chip></div>
                    ))}</>}
                    {showPrint && null}
                </div>
            )}
        </Drawer>
    );
}