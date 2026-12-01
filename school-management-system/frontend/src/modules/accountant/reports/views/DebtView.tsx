// Đặt tại: frontend/src/modules/accountant/reports/views/DebtView.tsx
'use client';
import { useEffect, useState } from 'react';
import { rp, errMsg } from '../api';
import { STU_STATUS, dmy, num, vnd } from '../format';
import { Badge, Card, Skeleton } from '../ui';
import StudentDrawer from './StudentDrawer';
import type { ViewProps } from './shared';

export default function DebtView({ f, notify }: ViewProps) {
    const [d, setD] = useState<any>(null);
    const [open, setOpen] = useState<number | null>(null);
    useEffect(() => { setD(null); rp.debt(f).then(setD).catch((e) => notify('err', errMsg(e))); }, [f.year, f.term, f.grade, f.class_id]); // eslint-disable-line
    if (!d) return <Skeleton rows={5} />;
    const total = d.aging.reduce((s: number, a: any) => s + a.amount, 0);
    return (
        <>
            <div className="rp-aging">
                {d.aging.map((a: any) => (
                    <div key={a.key} className={`rp-ag ${a.key}`}>
                        <span className="rp-sub">{a.label}</span><b>{vnd(a.amount)}</b>
                        <span className="rp-sub">{num(a.invoices)} hóa đơn · {num(a.students)} học sinh</span>
                    </div>
                ))}
            </div>
            <Card title={`Học sinh còn nợ nhiều nhất · tổng nợ ${vnd(total)}`}
                  right={<a className="rp-btn sm" href="/accountant/reminders">Gửi nhắc nợ →</a>}>
                <div className="rp-table-wrap">
                    <table className="rp-table">
                        <thead><tr><th>#</th><th>Mã HS</th><th>Họ tên</th><th>Lớp</th><th className="r">Còn nợ</th><th className="r">Quá hạn</th><th>Trạng thái</th><th>Nộp gần nhất</th></tr></thead>
                        <tbody>
                        {d.debtors.length === 0 && <tr><td colSpan={8} className="rp-empty">Không có học sinh nợ 🎉</td></tr>}
                        {d.debtors.map((s: any, i: number) => (
                            <tr key={s.id} className="click" onClick={() => setOpen(s.id)}>
                                <td>{i + 1}</td><td>{s.code}</td><td><b>{s.full_name}</b></td><td>{s.class_name}</td>
                                <td className="r rp-money r">{vnd(s.outstanding)}</td><td className="r">{vnd(s.overdue)}</td>
                                <td><Badge c={STU_STATUS[s.status].c}>{STU_STATUS[s.status].l}</Badge></td><td>{dmy(s.last_paid)}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            </Card>
            {open && <StudentDrawer id={open} f={f} onClose={() => setOpen(null)} notify={notify} />}
        </>
    );
}