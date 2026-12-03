'use client';

import Link from 'next/link';
import { Btn, Icon } from '@/app/teacher/lesson-notes/_components/ui';
import { MethodBars, MonthChart } from './charts';
import { fmtDate, fmtDT, KIND, Overview as OV, Row, signed, vnd } from './lib';

export function RowIcon({ r }: { r: Pick<Row, 'kind' | 'status' | 'direction'> }) {
    return <span className={`lg-ic ${r.kind} ${r.status}`}><Icon n={KIND[r.kind].icon} s={18} /></span>;
}

export default function Overview({ ov, onOpen, goList, onShift }: { ov: OV; onOpen: (r: Row) => void; goList: (preset: Record<string, string>) => void; onShift: (dir: -1 | 1) => void }) {
    const f = ov.fee;
    return (
        <div className="lg-over">
            <section className="lg-hero">
                <div className="lg-hero-b">
                    <small>Số dư ví học phí</small>
                    <b>{vnd(ov.balance)}</b>
                    <p>Mã học sinh {ov.student.code}. Ví dùng để nộp học phí nhanh, không cần chuyển khoản từng lần.</p>
                    <div className="lg-hero-a">
                        <Link href="/student/fees/wallet" className="lg-btn white"><Icon n="plus" s={17} />Nạp tiền vào ví</Link>
                        <Link href="/student/fees" className="lg-btn glass"><Icon n="file" s={17} />Hóa đơn học phí</Link>
                    </div>
                </div>
                <div className="lg-hero-s">
                    <div><span>Ví đã nạp</span><b>{vnd(ov.wallet.topup)}</b></div>
                    <div><span>Ví đã trừ</span><b>{vnd(ov.wallet.spent)}</b></div>
                    <div><span>Đã hoàn về ví</span><b>{vnd(ov.wallet.refund)}</b></div>
                </div>
            </section>

            {f.pending_count > 0 && (
                <div className="gn-banner info"><Icon n="clock" s={18} /><p><b>{f.pending_count} giao dịch học phí ({vnd(f.pending_amount)}) đang chờ kế toán xác nhận.</b> Em sẽ nhận thông báo ngay khi có kết quả.</p>
                    <Btn size="sm" onClick={() => goList({ status: 'pending' })}>Xem các giao dịch chờ</Btn></div>
            )}
            {f.rejected_count > 0 && (
                <div className="gn-banner warn"><Icon n="alert" s={18} /><p><b>{f.rejected_count} giao dịch bị từ chối.</b> Mở giao dịch để xem lý do và nộp lại.</p><Btn size="sm" onClick={() => goList({ status: 'failed' })}>Xem giao dịch bị từ chối</Btn></div>
            )}

            <section className="lg-stats">
                <div className="lg-stat ok"><span>Học phí đã nộp</span><b>{vnd(f.paid)}</b><em>Đã được kế toán xác nhận</em></div>
                <div className="lg-stat warn"><span>Chờ xác nhận</span><b>{vnd(f.pending_amount)}</b><em>{f.pending_count} giao dịch</em></div>
                <div className={`lg-stat ${f.overdue > 0 ? 'bad' : ''}`}><span>Còn phải nộp</span><b>{vnd(f.outstanding)}</b><em>{f.overdue > 0 ? `Quá hạn ${vnd(f.overdue)}` : f.outstanding > 0 ? 'Chưa có khoản quá hạn' : 'Đã nộp đủ'}</em></div>
                <div className="lg-stat"><span>Tổng số giao dịch</span><b>{ov.total_count}</b><em>{ov.starred_count} đã gắn sao</em></div>
            </section>

            <div className={`lg-cols eq ${ov.due.length === 0 ? 'one' : ''}`}>
                {ov.due.length > 0 && (
                    <section className="lg-panel">
                        <header><h3><Icon n="calendar" s={18} />Khoản cần thanh toán</h3><Link href="/student/fees" className="lg-link">Tất cả hóa đơn</Link></header>
                        <ul className="lg-due">
                            {ov.due.map((d) => (
                                <li key={d.id} className={d.overdue ? 'late' : ''}>
                                    <div><b>{d.title}</b><em>{d.code} · hạn {fmtDate(d.due_date)}{d.overdue ? ` · quá hạn ${Math.abs(d.days_left)} ngày` : d.days_left <= 7 ? ` · còn ${d.days_left} ngày` : ''}</em>
                                        <div className="lg-bar"><i style={{ width: `${Math.min(100, (d.paid / Math.max(1, d.total)) * 100)}%` }} /></div></div>
                                    <span className="lg-due-amt">{vnd(d.remaining)}<small>của {vnd(d.total)}</small></span>
                                    {d.pending > 0 ? <span className="lg-badge pending"><i />Chờ xác nhận</span> : <Link href={`/student/fees/${d.id}/pay`} className="lg-btn solid sm">Thanh toán</Link>}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
                <section className="lg-panel">
                    <header><h3><Icon n="history" s={18} />Giao dịch gần đây</h3><button className="lg-link" onClick={() => goList({})}>Xem tất cả</button></header>
                    {ov.recent.length === 0 ? (
                        <div className="lg-empty"><Icon n="inbox" s={26} /><h4>Chưa có giao dịch nào</h4><p>Khi em nạp ví hoặc nộp học phí, giao dịch sẽ hiện ở đây.</p></div>
                    ) : (
                        <ul className="lg-rows">
                            {ov.recent.map((r) => (
                                <li key={r.key} onClick={() => onOpen(r)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(r)}>
                                    <RowIcon r={r} /><div><b>{r.title}</b><em>{r.subtitle} · {fmtDT(r.at)}</em></div>
                                    <span className={`lg-amt ${r.direction} ${r.status}`}>{signed(r)}</span><span className={`lg-badge ${r.status}`}><i />{r.status_label}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            <div className="lg-cols">
                <section className="lg-panel">
                    <header><h3><Icon n="chart" s={18} />Dòng tiền 12 tháng</h3>
                        <div className="lg-range"><button onClick={() => onShift(-1)} disabled={!ov.range.has_prev} aria-label="12 tháng trước"><Icon n="chevL" s={15} /></button><span>{ov.range.label}</span><button onClick={() => onShift(1)} disabled={!ov.range.has_next} aria-label="12 tháng sau"><Icon n="chevR" s={15} /></button></div>
                        <div className="lg-legend"><span><i className="fee" />Học phí đã nộp</span><span><i className="top" />Nạp ví</span></div></header>
                    <MonthChart data={ov.months} />
                </section>
                <section className="lg-panel">
                    <header><h3><Icon n="layers" s={18} />Theo phương thức</h3></header>
                    <MethodBars data={ov.by_method} />
                </section>
            </div>

        </div>
    );
}