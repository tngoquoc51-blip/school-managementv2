'use client';

import { useState } from 'react';
import s from '../portal.module.css';
import { api } from '../api';
import { useLoad } from '../hooks';
import { fmtDate, fmtDateTime, vnd } from '../format';
import type { Invoice } from '../types';
import { Card, Empty, ErrorBox, Ico, Modal, Pill, Ring, Skeleton } from '../ui';

const STATE: Record<Invoice['state'], { l: string; t: 'good' | 'warn' | 'bad' | 'mute' }> = {
    paid: { l: 'Đã nộp đủ', t: 'good' }, partial: { l: 'Nộp một phần', t: 'warn' }, unpaid: { l: 'Chưa nộp', t: 'bad' }, cancelled: { l: 'Đã hủy', t: 'mute' },
};
const PAY: Record<string, 'good' | 'warn' | 'bad' | 'mute'> = { confirmed: 'good', pending: 'warn', rejected: 'bad', cancelled: 'mute' };

export default function FeesView({ childId, refreshKey }: { childId: number; refreshKey: number }) {
    const { data: d, err, reload } = useLoad(() => api.fees(childId), [childId, refreshKey]);
    const [sel, setSel] = useState<Invoice | null>(null);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={7} />;
    const sm = d.summary;

    return (
        <div className={s.stack}>
            <div className={s.kpis}>
                <div className={s.kpi}><small>Tiến độ hoàn thành</small><div className={s.kpiRing}><Ring value={sm.percent} color={sm.percent >= 100 ? '#059669' : '#0ea5e9'} /></div></div>
                <div className={`${s.kpi} ${s.kpiSky}`}><small>Tổng phải nộp</small><strong className={s.kpiMoney}>{vnd(sm.total)}</strong><span className={s.kpiFoot}>{d.invoices.filter((i) => i.state !== 'cancelled').length} hóa đơn</span></div>
                <div className={`${s.kpi} ${s.kpiGreen}`}><small>Đã nộp</small><strong className={s.kpiMoney}>{vnd(sm.paid)}</strong><span className={s.kpiFoot}>đã được kế toán ghi nhận</span></div>
                <div className={`${s.kpi} ${sm.debt ? s.kpiRose : s.kpiGreen}`}><small>Còn phải nộp</small><strong className={s.kpiMoney}>{vnd(sm.debt)}</strong><span className={s.kpiFoot}>{sm.overdue ? `Quá hạn ${vnd(sm.overdue)}` : sm.next_due ? `Hạn ${fmtDate(sm.next_due.due_date)}` : 'Không còn nợ'}</span></div>
                <div className={`${s.kpi} ${s.kpiAmber}`}><small>Đang chờ xác nhận</small><strong className={s.kpiMoney}>{vnd(sm.pending)}</strong><span className={s.kpiFoot}>kế toán đang đối soát</span></div>
            </div>

            <Card title="Hóa đơn học phí" icon="wallet">
                {d.invoices.length === 0 ? <Empty text="Chưa có hóa đơn nào." icon="wallet" /> : (
                    <div className={s.tableWrap}>
                        <table className={s.table}>
                            <thead><tr><th>Hóa đơn</th><th>Năm học</th><th>Hạn nộp</th><th className={s.r}>Phải nộp</th><th className={s.r}>Đã nộp</th><th className={s.r}>Còn lại</th><th>Trạng thái</th><th /></tr></thead>
                            <tbody>
                            {d.invoices.map((i) => (
                                <tr key={i.id}>
                                    <td><b>{i.title}</b><small className={s.sub}>{i.code}</small></td><td>{i.year ?? '—'}</td>
                                    <td className={i.overdue ? s.down : ''}>{fmtDate(i.due_date)}{i.overdue && ' · quá hạn'}</td>
                                    <td className={s.r}>{vnd(i.total)}</td><td className={s.r}>{vnd(i.paid)}</td><td className={`${s.r} ${i.remain ? s.down : ''}`}><b>{vnd(i.remain)}</b></td>
                                    <td><Pill tone={STATE[i.state].t}>{STATE[i.state].l}</Pill>{i.pending > 0 && <Pill tone="warn">Chờ xác nhận</Pill>}</td>
                                    <td><button className={s.link} onClick={() => setSel(i)}>Chi tiết</button></td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Card title="Lịch sử nộp tiền" icon="clock">
                {d.payments.length === 0 ? <Empty text="Chưa có giao dịch nào." icon="clock" /> : (
                    <div className={s.tableWrap}>
                        <table className={s.table}>
                            <thead><tr><th>Thời gian</th><th>Biên lai</th><th>Nội dung</th><th>Hình thức</th><th className={s.r}>Số tiền</th><th>Trạng thái</th></tr></thead>
                            <tbody>
                            {d.payments.map((p) => (
                                <tr key={p.id}>
                                    <td>{fmtDateTime(p.paid_at)}</td><td>{p.receipt_code ?? '—'}</td><td>{p.title ?? p.invoice_code ?? '—'}</td><td>{p.method_label}</td>
                                    <td className={s.r}><b>{vnd(p.amount)}</b></td>
                                    <td><Pill tone={PAY[p.status] ?? 'mute'}>{p.status_label}</Pill>{p.reject_reason && <small className={s.sub}>{p.reject_reason}</small>}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className={s.muted}><Ico name="info" size={15} /> Khoản nộp được kế toán đối soát với sổ quỹ rồi mới chuyển sang “Đã ghi nhận”. Nếu có sai lệch, vui lòng liên hệ Phòng Kế toán.</p>
            </Card>

            {sel && (
                <Modal title={sel.title} onClose={() => setSel(null)} small>
                    <dl className={s.dl}>
                        <dt>Mã hóa đơn</dt><dd>{sel.code}</dd><dt>Ngày lập</dt><dd>{fmtDate(sel.issue_date)}</dd><dt>Hạn nộp</dt><dd>{fmtDate(sel.due_date)}</dd>
                        <dt>Tạm tính</dt><dd>{vnd(sel.subtotal)}</dd><dt>Miễn giảm</dt><dd>- {vnd(sel.discount)}</dd><dt>Phải nộp</dt><dd><b>{vnd(sel.total)}</b></dd>
                        <dt>Đã nộp</dt><dd>{vnd(sel.paid)}</dd><dt>Còn lại</dt><dd><b className={sel.remain ? s.down : s.up}>{vnd(sel.remain)}</b></dd>
                    </dl>
                    <p className={s.muted}>Thanh toán trực tiếp tại Phòng Kế toán hoặc chuyển khoản theo hướng dẫn của nhà trường, ghi rõ mã học sinh và mã hóa đơn.</p>
                </Modal>
            )}
        </div>
    );
}