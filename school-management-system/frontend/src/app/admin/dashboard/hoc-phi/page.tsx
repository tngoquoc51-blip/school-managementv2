'use client';

import { useRouter } from 'next/navigation';
import React from 'react';
import { useDx, n0, n1, pc, money, vnd, dmy, csv, METHOD } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Head, Kpi, PageSkeleton, Pill, Empty } from '../_ui/kit';
import { Bars, Columns, Donut, Legend } from '../_ui/charts';

export default function Finance() {
    const { q, openStudent } = useDash(); const router = useRouter();
    const { data, error, loading, reload } = useDx<any>('finance', q);
    if (loading && !data) return <PageSkeleton rows={2} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const aging = Object.entries(data.aging as Record<string, number>);
    const meth = data.by_method.map((m: any, i: number) => ({ label: METHOD[m.method] || m.method, value: Number(m.amount), color: ['#2f6fe4', '#0e9f8e', '#6b57d6', '#e0a100', '#d6403a'][i % 5] }));
    return (
        <>
            <Head title="Học phí & công nợ" desc="Tổng hợp từ hóa đơn và phiếu thu đã xác nhận. Phiếu đang chờ xác nhận chưa được tính vào số đã thu."
                  right={<button className="dx-btn ghost" onClick={() => csv('cong-no.csv', data.debtors.map((s: any) => ({ Ma: s.code, HoTen: s.name, Lop: s.class_name, ConNo: s.debt })))}>Xuất danh sách nợ</button>} />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
                <Kpi label="Phải thu" value={money(data.billed)} note={`${n0(data.billed)} đ`} /><Kpi label="Đã thu" value={money(data.paid)} note={pc(data.paid_pct) + ' tổng phải thu'} tone="ok" />
                <Kpi label="Còn nợ" value={money(data.debt)} note={`${data.debtor_total} học sinh còn nợ`} tone={data.debt ? 'warn' : 'ok'} /><Kpi label="Phiếu chờ xác nhận" value={data.pending_total} note="Cần kế toán đối soát" tone={data.pending_total ? 'warn' : 'ok'} />
            </div>
            <div className="dx-grid dx-g-3">
                <Card title="Theo đợt thu"><Bars max={100} fmt={(v) => `${v.toFixed(0)}%`} items={data.terms.map((t: any) => ({ label: t.title, sub: `${money(t.paid)} / ${money(t.billed)}`, value: (t.paid / t.billed) * 100, color: 'var(--dx-teal)' }))} /></Card>
                <Card title="Tuổi nợ" sub="Số ngày quá hạn so với hôm nay"><Bars fmt={(v) => money(v)} items={aging.map(([k, v]) => ({ label: `${k} ngày`, sub: `${data.aging_n[k]} hóa đơn`, value: v, color: k === '>90' ? 'var(--dx-coral)' : k === '61-90' ? 'var(--dx-amber)' : 'var(--dx-azure)' }))} /></Card>
                <Card title="Hình thức thanh toán">{meth.length ? <div className="dx-flexrow"><Donut data={meth} size={120} thick={16} /><Legend data={meth} /></div> : <Empty>Chưa có.</Empty>}</Card>
            </div>
            <div className="dx-grid dx-g-2">
                <Card title="Công nợ theo lớp" sub="Bấm để mở lớp"><Bars fmt={(v) => money(v)} onPick={(id) => router.push(`/admin/dashboard/lop/${id}`)} items={data.classes.map((k: any) => ({ id: k.id, label: k.name, sub: k.gvcn, value: k.debt, color: 'var(--dx-amber)' }))} /></Card>
                <Card title="Thu theo tháng">{data.monthly.length ? <Columns height={170} fmt={(v) => money(v)} items={data.monthly.map((m: any) => ({ label: m.m.slice(5) + '/' + m.m.slice(2, 4), value: Number(m.amount), color: 'var(--dx-azure)' }))} /> : <Empty>Chưa có.</Empty>}</Card>
            </div>
            <div className="dx-grid dx-g-2">
                <Card title={`Học sinh còn nợ nhiều nhất (${data.debtor_total})`} flush><table className="dx-tbl"><tbody>{data.debtors.map((s: any) => <tr key={s.id} className="click" onClick={() => openStudent(s.id)}><td><b>{s.name}</b><br /><small className="dx-muted">{s.code}</small></td><td>{s.class_name}</td><td className="r"><b>{vnd(s.debt)}</b></td></tr>)}</tbody></table></Card>
                <Card title="Phiếu thu chờ xác nhận" flush>{data.pending_payments.length === 0 ? <Empty>Không có phiếu chờ.</Empty> : <table className="dx-tbl"><tbody>{data.pending_payments.map((p: any) => <tr key={p.id} className="click" onClick={() => openStudent(p.student_id)}><td><b>{p.full_name}</b><br /><small className="dx-muted">{p.receipt_code} · {p.class_name}</small></td><td>{METHOD[p.method] || p.method}</td><td className="r"><b>{vnd(p.amount)}</b></td><td><Pill tone="warn">Chờ</Pill></td></tr>)}</tbody></table>}</Card>
            </div>
        </>
    );
}