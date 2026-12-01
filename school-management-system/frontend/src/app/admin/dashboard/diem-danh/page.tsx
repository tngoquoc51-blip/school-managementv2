'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useDx, n0, pc, dmy, ago, WEEKDAY } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Head, Kpi, PageSkeleton, Empty, Pill } from '../_ui/kit';
import { Bars, Columns, Donut, Heat, Legend, Line } from '../_ui/charts';

export default function Attendance() {
    const { q, openStudent } = useDash(); const router = useRouter();
    const [days, setDays] = useState(30);
    const { data, error, loading, reload } = useDx<any>('attendance', { ...q, days });
    if (loading && !data) return <PageSkeleton rows={2} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const st = data.status || {}; const total = Object.values(st).reduce((a: number, b: any) => a + Number(b), 0) as number;
    const pie = [{ label: 'Có mặt', value: st.present || 0, color: '#0e9f8e' }, { label: 'Đi muộn', value: st.late || 0, color: '#e0a100' }, { label: 'Vắng có phép', value: st.excused || 0, color: '#2f6fe4' }, { label: 'Vắng không phép', value: st.unexcused || 0, color: '#d6403a' }];
    const rate = total ? (((st.present || 0) + (data.late_counts_as_present ? st.late || 0 : 0)) / total) * 100 : null;
    return (
        <>
            <Head title="Chuyên cần" desc={data.ref?.ref ? `Dữ liệu điểm danh có ngày mới nhất đầy đủ: ${dmy(data.ref.ref)}. Khoảng xem: ${dmy(data.from)} – ${dmy(data.to)}.` : 'Chưa có dữ liệu điểm danh.'}
                  right={<div style={{ display: 'flex', gap: 6 }}>{[7, 14, 30, 60, 90].map((d) => <button key={d} className={`dx-chip ${days === d ? 'on' : ''}`} onClick={() => setDays(d)}>{d} ngày</button>)}</div>} />
            {data.ref?.stale_days > 14 && <div className="dx-note"><span>⚠</span><span><b>Điểm danh đã {data.ref.stale_days} ngày chưa được cập nhật đầy đủ.</b> Bản ghi gần nhất (có thể chỉ một vài lớp) là {dmy(data.ref.last_any)}.</span></div>}
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
                <Kpi label="Tỷ lệ chuyên cần" value={pc(rate)} note={data.late_counts_as_present ? 'Đi muộn tính là có mặt' : 'Đi muộn không tính'} tone={rate && rate >= 95 ? 'ok' : 'warn'} />
                <Kpi label="Lượt điểm danh" value={n0(total)} note={`${data.trend.length} ngày học`} />
                <Kpi label="Vắng không phép" value={n0(st.unexcused || 0)} note="Cần liên hệ phụ huynh" tone={(st.unexcused || 0) > 0 ? 'warn' : 'ok'} />
                <Kpi label="Đơn xin nghỉ chờ duyệt" value={data.pending_leaves.length} note="Từ cổng học sinh" />
            </div>
            <div className="dx-grid dx-g-21">
                <Card title="Chuyên cần theo ngày"><Line points={data.trend.map((t: any) => ({ x: t.date.slice(8, 10) + '/' + t.date.slice(5, 7), y: t.rate }))} min={80} max={100} color="var(--dx-teal)" unit="%" /></Card>
                <Card title="Cơ cấu"><div className="dx-flexrow"><Donut data={pie} size={130} thick={18} center={pc(rate, 0)} sub="chuyên cần" /><Legend data={pie} /></div></Card>
            </div>
            <Card title="Bản đồ nhiệt: lớp × ngày" sub="14 ngày gần nhất có dữ liệu — số trong ô là % chuyên cần; bấm tên lớp để mở"><Heat cols={data.heat.dates} rows={data.heat.rows} onRow={(id) => router.push(`/admin/dashboard/lop/${id}`)} /></Card>
            <div style={{ height: 16 }} />
            <div className="dx-grid dx-g-2">
                <Card title="Chuyên cần từng lớp"><Bars max={100} fmt={(v) => `${v.toFixed(1)}%`} onPick={(id) => router.push(`/admin/dashboard/lop/${id}`)} items={data.by_class.map((k: any) => ({ id: k.id, label: k.name, sub: `${k.unexcused} vắng KP`, value: k.rate, color: k.rate >= 95 ? 'var(--dx-teal)' : 'var(--dx-amber)' }))} /></Card>
                <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
                    <Card title="Theo thứ trong tuần"><Columns height={110} fmt={(v) => v.toFixed(1)} items={data.weekday.map((w: any) => ({ label: WEEKDAY[w.weekday], value: Number(w.rate), color: 'var(--dx-azure)' }))} /></Card>
                    <Card title="Vắng không phép nhiều nhất" flush>{data.top_absent.length === 0 ? <Empty>Không có.</Empty> : <table className="dx-tbl"><tbody>{data.top_absent.map((s: any) => <tr key={s.id} className="click" onClick={() => openStudent(s.id)}><td><b>{s.name}</b></td><td>{s.class_name}</td><td className="r"><Pill tone="bad">{s.unexcused} KP</Pill></td><td className="r dx-muted">{s.late} muộn</td></tr>)}</tbody></table>}</Card>
                </div>
            </div>
            {data.pending_leaves.length > 0 && <Card title="Đơn xin nghỉ chờ duyệt" flush><table className="dx-tbl"><tbody>{data.pending_leaves.map((l: any) => <tr key={l.id} className="click" onClick={() => openStudent(l.student_id)}><td><b>{l.full_name}</b><br /><small className="dx-muted">{l.class_name}</small></td><td>{dmy(l.from_date)} – {dmy(l.to_date)}</td><td>{l.reason}</td><td className="dx-muted">{ago(l.created_at)}</td></tr>)}</tbody></table></Card>}
        </>
    );
}