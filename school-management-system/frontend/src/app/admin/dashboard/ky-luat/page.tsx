'use client';

import { useRouter } from 'next/navigation';
import React from 'react';
import { useDx, n0, dmy } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, Empty, ErrorBox, Head, Kpi, PageSkeleton, Pill } from '../_ui/kit';
import { Bars, Columns, Donut, Legend } from '../_ui/charts';

const SEV: Record<string, [string, any]> = { low: ['Nhẹ', 'info'], medium: ['Vừa', 'warn'], high: ['Nặng', 'bad'], severe: ['Rất nặng', 'bad'] };
const KIND: Record<string, string> = { praise: 'Biểu dương', award: 'Khen thưởng', merit: 'Điểm cộng', commend: 'Tuyên dương' };

export default function Discipline() {
    const { q, openStudent } = useDash(); const router = useRouter();
    const { data, error, loading, reload } = useDx<any>('discipline', q);
    if (loading && !data) return <PageSkeleton rows={2} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const st = data.status || {};
    const pie = [{ label: 'Chờ duyệt', value: st.pending || 0, color: '#e0a100' }, { label: 'Đã duyệt', value: st.approved || 0, color: '#d6403a' }, { label: 'Đã xử lý', value: st.resolved || 0, color: '#0e9f8e' }, { label: 'Từ chối', value: st.rejected || 0, color: '#9aa8bb' }];
    const comm = (data.commendations || []).reduce((a: number, c: any) => a + Number(c.n), 0);
    return (
        <>
            <Head title="Kỷ luật, khen thưởng & thi đua" desc="Biên bản vi phạm do giám thị lập, khen thưởng của nhà trường và điểm thi đua giữa các lớp." />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
                <Kpi label="Tổng vi phạm" value={n0(data.total)} note="Trong năm học đang xem" /><Kpi label="Chờ duyệt" value={st.pending || 0} note="Cần ban giám hiệu quyết định" tone={st.pending ? 'warn' : 'ok'} />
                <Kpi label="Học sinh vi phạm nhiều lần" value={data.repeat.length} note="Từ 2 lần trở lên" tone={data.repeat.length ? 'warn' : 'ok'} /><Kpi label="Khen thưởng" value={n0(comm)} note="Lượt trong năm học" tone="ok" />
            </div>
            <div className="dx-grid dx-g-3">
                <Card title="Trạng thái xử lý"><div className="dx-flexrow"><Donut data={pie} size={120} thick={16} center={data.total} sub="biên bản" /><Legend data={pie} /></div></Card>
                <Card title="Vi phạm theo tháng"><Columns height={130} items={data.monthly.map((m: any) => ({ label: m.m.slice(5), value: Number(m.n), color: 'var(--dx-amber)' }))} /></Card>
                <Card title="Lỗi thường gặp"><Bars items={data.categories.map((c: any) => ({ label: c.name, sub: c.group_name, value: Number(c.n), color: 'var(--dx-coral)' }))} fmt={(v) => String(v)} /></Card>
            </div>
            <div className="dx-grid dx-g-2">
                <Card title="Bảng thi đua các lớp" sub="Tổng điểm thi đua trong năm — bấm để mở lớp"><Bars fmt={(v) => `${n0(v)} đ`} onPick={(id) => router.push(`/admin/dashboard/lop/${id}`)} items={data.emulation.map((k: any, i: number) => ({ id: k.id, label: `${i + 1}. ${k.name}`, sub: k.gvcn, value: k.points, color: i < 3 ? 'var(--dx-teal)' : 'var(--dx-azure)' }))} /></Card>
                <Card title="Vi phạm theo lớp"><Bars fmt={(v) => `${v} lần`} onPick={(id) => router.push(`/admin/dashboard/lop/${id}`)} items={data.by_class.map((k: any) => ({ id: k.id, label: k.name, sub: `${k.points} điểm trừ`, value: k.n, color: 'var(--dx-coral)' }))} /></Card>
            </div>
            <div className="dx-grid dx-g-2">
                <Card title={`Biên bản chờ duyệt (${st.pending || 0})`} flush>{data.pending.length === 0 ? <Empty>Không có biên bản chờ.</Empty> : <table className="dx-tbl"><tbody>{data.pending.map((p: any) => <tr key={p.id} className="click" onClick={() => openStudent(p.student_id)}><td><b>{p.student}</b><br /><small className="dx-muted">{p.class_name} · {dmy(p.occurred_at)}</small></td><td>{p.category}</td><td><Pill tone={SEV[p.severity]?.[1]}>{SEV[p.severity]?.[0] || p.severity}</Pill></td><td className="r">−{p.points}</td></tr>)}</tbody></table>}</Card>
                <Card title="Khen thưởng gần đây" flush>{data.commendation_list.length === 0 ? <Empty>Chưa có.</Empty> : <table className="dx-tbl"><tbody>{data.commendation_list.map((c: any, i: number) => <tr key={i} className="click" onClick={() => openStudent(c.student_id)}><td><b>{c.student}</b><br /><small className="dx-muted">{c.class_name} · {dmy(c.awarded_date)}</small></td><td>{c.title}</td><td className="r"><Pill tone="ok">+{c.points}</Pill></td></tr>)}</tbody></table>}</Card>
            </div>
        </>
    );
}