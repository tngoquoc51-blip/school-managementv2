'use client';

import { useRouter } from 'next/navigation';
import React from 'react';
import { useDx, n0, n1, pc, LEVEL_COLOR, FLAG_SHORT } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, ErrorBox, Head, Initials, LevelPill, PageSkeleton, Pill } from '../_ui/kit';
import { Bars, Columns, Donut, Legend, Line, StackBar } from '../_ui/charts';

export default function Academic() {
    const { q, openStudent } = useDash(); const router = useRouter();
    const { data, error, loading, reload, meta } = useDx<any>('academic', q);
    if (loading && !data) return <PageSkeleton rows={3} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const lv = Object.entries(data.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }));
    const stu = (rows: any[], delta?: boolean) => (
        <table className="dx-tbl"><tbody>{rows.map((s, i) => (
            <tr key={s.id} className="click" onClick={() => openStudent(s.id)}><td style={{ width: 28 }} className="dx-muted">{i + 1}</td>
                <td><div className="dx-who"><Initials name={s.name} /><div><b>{s.name}</b><small>{s.class_name}</small></div></div></td>
                <td className="r"><b>{n1(s.avg, 2)}</b></td>{delta && <td className="r"><Pill tone={s.delta >= 0 ? 'ok' : 'bad'}>{s.delta >= 0 ? '+' : ''}{n1(s.delta, 2)}</Pill></td>}</tr>))}</tbody></table>
    );
    return (
        <>
            <Head title="Phân tích học lực" desc={`Học kỳ ${meta?.semester} · xếp loại theo điểm trung bình các môn tính điểm, cùng ngưỡng với module Báo cáo thống kê (Giỏi ≥ ${data.thresholds.excellent}, Khá ≥ ${data.thresholds.good}, TB ≥ ${data.thresholds.pass}).`} />
            <div className="dx-grid dx-g-12">
                <Card title="Phân bố học lực"><div className="dx-flexrow" style={{ flexDirection: 'column', alignItems: 'stretch' }}><div style={{ alignSelf: 'center' }}><Donut data={lv} size={170} thick={22} center={n0(lv.reduce((a, b) => a + b.value, 0))} sub="học sinh" /></div><Legend data={lv} /></div></Card>
                <Card title="Phân bố điểm trung bình" sub="Số học sinh theo từng mức điểm">
                    <Columns height={190} items={data.histogram.map((v: number, i: number) => ({ label: `${i}–${i + 1}`, value: v, color: i < 5 ? 'var(--dx-coral)' : i < 7 ? 'var(--dx-amber)' : 'var(--dx-teal)' }))} />
                </Card>
            </div>
            <div className="dx-grid dx-g-2">
                <Card title="Theo khối">{data.by_grade.map((g: any) => <div key={g.grade} style={{ marginBottom: 14 }}><div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><b>Khối {g.grade}</b><span className="dx-muted">{g.students} học sinh</span></div><StackBar height={14} data={Object.entries(g.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }))} /></div>)}</Card>
                <Card title="Qua các năm học" sub="Điểm trung bình toàn trường từng học kỳ"><Line height={170} points={data.years.map((y: any) => ({ x: `${y.label.replace(/ /g, '').slice(2, 4)}-${y.label.replace(/ /g, '').slice(-2)} HK${y.semester}`, y: Number(y.avg) }))} color="var(--dx-violet)" /></Card>
            </div>
            <div className="dx-grid dx-g-2">
                <Card title="Điểm trung bình từng môn" sub="Môn thấp nhất cần được chú ý"><Bars max={10} fmt={(v) => n1(v, 2)} items={data.subjects.map((s: any) => ({ label: s.name, sub: `Giỏi/Khá ${pc(s.good_pct, 0)} · Dưới TB ${pc(s.low_pct, 0)}`, value: Number(s.avg), color: Number(s.avg) < 6.8 ? 'var(--dx-amber)' : 'var(--dx-azure)' }))} /></Card>
                <Card title="Xếp hạng lớp" sub="Bấm để mở lớp"><Bars max={10} fmt={(v) => n1(v, 2)} onPick={(id) => router.push(`/admin/dashboard/lop/${id}`)} items={data.class_ranking.map((k: any) => ({ id: k.id, label: k.name, sub: k.gvcn, value: k.avg, color: 'var(--dx-teal)' }))} /></Card>
            </div>
            <div className="dx-grid dx-g-3">
                <Card title="Top 10 điểm cao nhất" flush>{stu(data.top)}</Card>
                <Card title="Tiến bộ nhiều nhất" sub="So sánh HK2 với HK1" flush>{stu(data.improved, true)}</Card>
                <Card title="Giảm điểm nhiều nhất" sub="So sánh HK2 với HK1" flush>{stu(data.declined, true)}</Card>
            </div>
            <Card title={`Học sinh cần hỗ trợ (${data.need_support_total})`} sub="Từ 2 dấu hiệu rủi ro trở lên — hiển thị 15 em nặng nhất" flush>
                <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr><th>Học sinh</th><th>Lớp</th><th className="r">ĐTB</th><th>Học lực</th><th>Dấu hiệu</th></tr></thead><tbody>{data.need_support.map((s: any) => (
                    <tr key={s.id} className="click" onClick={() => openStudent(s.id)}><td><b>{s.name}</b><br /><small className="dx-muted">{s.code}</small></td><td>{s.class_name}</td><td className="r"><b>{n1(s.avg, 2)}</b></td><td><LevelPill v={s.level} /></td><td><div className="dx-flags">{s.flags.map((x: string) => <Pill key={x} tone="warn">{FLAG_SHORT[x]}</Pill>)}</div></td></tr>))}</tbody></table></div>
            </Card>
        </>
    );
}