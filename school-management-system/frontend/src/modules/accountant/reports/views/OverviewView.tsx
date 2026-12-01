// Đặt tại: frontend/src/modules/accountant/reports/views/OverviewView.tsx
'use client';
import { useEffect, useState } from 'react';
import { rp, errMsg } from '../api';
import { BarChart, Donut } from '../charts';
import { CATEGORY, METHOD, TERM, compact, monthLabel, num, pct, vnd } from '../format';
import { Card, Kpi, Progress, Skeleton } from '../ui';
import type { ViewProps } from './shared';

export default function OverviewView({ f, notify, go }: ViewProps) {
    const [d, setD] = useState<any>(null);
    useEffect(() => {
        setD(null);
        rp.overview(f).then(setD).catch((e) => notify('err', errMsg(e)));
    }, [f.year, f.term, f.grade, f.class_id]); // eslint-disable-line
    if (!d) return <Skeleton rows={6} />;
    const k = d.kpi;
    return (
        <>
            <div className="rp-grid-kpi">
                <Kpi icon="🧾" label="Phải thu" value={compact(k.billed)} sub={`${num(k.invoices)} hóa đơn`} />
                <Kpi icon="💰" tone="green" label="Đã thu" value={compact(k.collected)} sub={`Tỷ lệ thu ${pct(k.rate)}`} />
                <Kpi icon="⏳" tone="amber" label="Còn phải thu" value={compact(k.outstanding)} sub={`Quá hạn ${compact(k.overdue)}`} />
                <Kpi icon="🎓" tone="violet" label="Học sinh đã nộp đủ" value={`${num(k.students_paid)}/${num(k.students)}`} sub={`${num(k.students_partial)} nộp một phần · ${num(k.students_unpaid)} chưa nộp`} />
                <Kpi icon="📤" tone="red" label="Tổng chi" value={compact(k.expense)} sub={`Thu khác ${compact(k.other_income)}`} />
                <Kpi icon="📊" tone={k.net >= 0 ? 'green' : 'red'} label="Chênh lệch thu – chi" value={compact(k.net)} sub="Thu học phí + thu khác − chi" />
            </div>

            <div className="rp-cols rp-c32">
                <Card title="Số tiền thu theo tháng"><BarChart data={d.monthly.map((m: any) => ({ label: monthLabel(m.m), value: Number(m.amount) }))} /></Card>
                <Card title="Thông báo hệ thống">
                    <div className="rp-alerts">
                        {d.alerts.length === 0 && <div className="rp-empty">Không có cảnh báo</div>}
                        {d.alerts.map((a: any, i: number) => (
                            <button key={i} className={`rp-alert ${a.level}`} onClick={() => go(a.tab, a.status ? { status: a.status } : undefined)}>
                                <i>{a.level === 'danger' ? '🔴' : a.level === 'warn' ? '🟠' : a.level === 'ok' ? '🟢' : '🔵'}</i>
                                <div><b>{a.title}</b><span>{a.text}</span></div>
                            </button>
                        ))}
                    </div>
                </Card>
            </div>

            <div className="rp-cols rp-c2" style={{ marginTop: 14 }}>
                <Card title="Cơ cấu thu theo nhóm khoản">
                    <Donut data={d.categories.map((c: any) => ({ label: CATEGORY[c.code] ?? c.code, value: c.collected }))} />
                </Card>
                <Card title="Hình thức thanh toán">
                    <Donut data={d.methods.map((m: any) => ({ label: METHOD[m.method] ?? m.method, value: Number(m.amount) }))} />
                </Card>
            </div>

            <div className="rp-cols rp-c2" style={{ marginTop: 14 }}>
                <Card title="Theo đợt thu">
                    {d.terms.map((t: any) => (
                        <div className="rp-bar-row" key={t.term}>
                            <b>{TERM[t.term] ?? t.term}</b>
                            <Progress value={t.billed ? (t.collected * 100) / t.billed : 0} />
                            <span className="rp-sub">{compact(t.collected)}/{compact(t.billed)}</span>
                        </div>
                    ))}
                </Card>
                <Card title="Theo khối lớp">
                    {d.grades.map((g: any) => (
                        <div className="rp-bar-row" key={g.grade}>
                            <b>Khối {g.grade}</b>
                            <Progress value={g.billed ? (g.collected * 100) / g.billed : 0} />
                            <span className="rp-sub">{num(g.students)} HS · còn {compact(g.outstanding)}</span>
                        </div>
                    ))}
                </Card>
            </div>
            <p className="rp-sub">Số liệu tính từ phiếu thu đã xác nhận · {vnd(k.pending_amount)} đang chờ xác nhận chưa tính vào “Đã thu”.</p>
        </>
    );
}