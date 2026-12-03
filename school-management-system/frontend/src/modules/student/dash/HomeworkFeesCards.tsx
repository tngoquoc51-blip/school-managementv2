'use client';

import Link from 'next/link';
import { HW_TYPE, daysUntil, dmy, dmyHm, num, vnd } from './format';
import type { SectionProps } from './types';
import { Badge, Empty, Icon, Progress } from './ui';

export function HomeworkCard({ d, onTodo }: SectionProps) {
    const h = d.homework, c = h.counts;
    return (
        <div className="sd-card">
            <h2><span>Bài tập</span><Link href="/student/homework" className="sd-btn sd-btn-sm sd-btn-ghost">Mở trang bài tập</Link></h2>
            <div className="sd-chip-row" style={{ marginBottom: '.8em' }}>
                <span className="sd-chip">Tổng <b>{c.total}</b></span><span className="sd-chip">Đã chấm <b>{c.graded}</b></span><span className="sd-chip">Đã nộp <b>{c.submitted}</b></span>
                <span className="sd-chip" style={c.overdue ? { color: 'var(--sd-bad)' } : undefined}>Quá hạn <b>{c.overdue}</b></span><span className="sd-chip">Sắp đến hạn <b>{c.upcoming}</b></span>
                {h.avg_score !== null && <span className="sd-chip">Điểm bài tập TB <b>{num(h.avg_score, 2)}</b></span>}
            </div>
            {c.total > 0 && <div style={{ marginBottom: '.9em' }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.92em' }}><span>Đã hoàn thành (nộp hoặc đã chấm)</span><b>{c.graded + c.submitted}/{c.total}</b></div><Progress value={((c.graded + c.submitted) / c.total) * 100} tone="ok" /></div>}
            {h.pending.length === 0 ? <Empty icon="check" title="Em đã hoàn thành hết bài tập">Không có bài tập quá hạn hay sắp đến hạn.</Empty> : (
                <div className="sd-stack">{h.pending.map((x: any) => {
                    const n = daysUntil(x.due_at);
                    return (
                        <div key={x.id} className="sd-row"><div><b>{x.title}</b><small>{x.subject} · {HW_TYPE[x.type] || x.type} · hạn {dmyHm(x.due_at)}</small></div>
                            <Badge tone={x.state === 'overdue' ? 'bad' : (n ?? 9) <= 1 ? 'warn' : 'info'}>{x.state === 'overdue' ? `Quá ${Math.abs(n ?? 0)} ngày` : n === 0 ? 'Hôm nay' : `Còn ${n} ngày`}</Badge>
                            <button className="sd-icon-btn" title="Thêm vào kế hoạch của em" aria-label="Thêm vào kế hoạch" onClick={() => onTodo?.({ title: `Làm bài: ${x.title}`, homework_id: x.id, due_date: String(x.due_at).slice(0, 10) >= new Date().toISOString().slice(0, 10) ? String(x.due_at).slice(0, 10) : '', priority: x.state === 'overdue' ? 'high' : 'normal', _new: true })}><Icon name="plus" size={16} /></button></div>
                    );
                })}</div>
            )}
        </div>
    );
}

export function FeesCard({ d }: SectionProps) {
    const f = d.fees;
    return (
        <div className="sd-card">
            <h2><span>Học phí & ví</span><Link href="/student/fees" className="sd-btn sd-btn-sm sd-btn-ghost">Xem hóa đơn</Link></h2>
            <div className="sd-grid sd-g4" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: '.9em' }}>
                <div><small className="sd-muted">Còn nợ</small><div className="sd-big" style={{ color: f.outstanding ? 'var(--sd-bad)' : 'var(--sd-ok)' }}>{vnd(f.outstanding)}</div></div>
                <div><small className="sd-muted">Đã đóng</small><div className="sd-big">{vnd(f.paid_total)}</div></div>
                <div><small className="sd-muted">Ví học phí</small><div className="sd-big">{f.wallet === null ? '—' : vnd(f.wallet)}</div></div>
            </div>
            {f.unpaid.length === 0 ? <Empty icon="check" title="Em đã đóng đủ học phí">Không còn khoản nào chưa thanh toán.</Empty> : (
                <div className="sd-stack">{f.unpaid.map((i: any) => (
                    <div key={i.id} className="sd-row"><div><b>{i.title}</b><small>Hạn {dmy(i.due_date)} · đã đóng {vnd(i.paid)} / {vnd(i.total)}{i.pending ? ` · đang chờ xác nhận ${vnd(i.pending)}` : ''}</small></div>
                        <div style={{ textAlign: 'right', flex: 'none' }}><b style={{ color: 'var(--sd-bad)' }}>{vnd(i.outstanding)}</b>{i.overdue ? <div><Badge tone="bad">Quá hạn</Badge></div> : <div><Badge tone="warn">Chưa đến hạn</Badge></div>}</div></div>
                ))}</div>
            )}
            <div className="sd-note" style={{ marginTop: '.9em' }}><Icon name="info" size={18} /><span>Em có thể nạp tiền vào ví hoặc thanh toán trong mục <Link href="/student/fees" className="sd-chipbtn">Hóa đơn học phí</Link>. Số liệu cập nhật theo phiếu thu đã được kế toán xác nhận.</span></div>
        </div>
    );
}