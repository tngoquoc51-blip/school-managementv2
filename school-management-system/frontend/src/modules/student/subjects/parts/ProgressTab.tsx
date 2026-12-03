// Đặt tại: frontend/src/modules/student/subjects/parts/ProgressTab.tsx
'use client';
import { fmt, rankOf, tone } from '../format';
import { Card, LineChart } from '../ui';

export default function ProgressTab({ d }: { d: any }) {
    const labels: string[] = []; const mine: (number | null)[] = []; const cls: (number | null)[] = [];
    d.history.forEach((h: any) => {
        const y = h.label.replace(/\s/g, '').replace('-', '–').replace(/20(\d\d)/g, '$1');
        labels.push(`HK1 ${y}`); mine.push(h.hk1); cls.push(h.class_hk1);
        labels.push(`HK2 ${y}`); mine.push(h.hk2); cls.push(h.class_hk2);
    });
    const real = mine.filter((v): v is number => v !== null);
    const trend = real.length >= 2 ? Math.round((real[real.length - 1] - real[0]) * 10) / 10 : null;
    return (
        <>
            {d.subject.kind === 'pass' ? <Card title="Quá trình đánh giá"><div className="sb-empty">Môn đánh giá Đạt / Chưa đạt nên không có biểu đồ điểm.</div></Card> : (
                <Card title="Điểm của bạn qua các học kỳ" right={<div className="sb-legend"><span><i style={{ background: '#0284c7' }} />Bạn</span><span><i style={{ background: '#f59e0b' }} />Trung bình lớp</span></div>}>
                    <LineChart labels={labels} series={[{ name: 'Bạn', color: '#0284c7', values: mine }, { name: 'Trung bình lớp', color: '#f59e0b', values: cls, dashed: true }]} />
                    {trend !== null && <div className={trend >= 0 ? 'sb-ok' : 'sb-err'} style={{ marginTop: 12 }}>{trend === 0 ? 'Điểm giữ ổn định so với học kỳ đầu tiên.' : trend > 0 ? `Tiến bộ ${trend.toFixed(1)} điểm so với học kỳ đầu tiên. Tiếp tục phát huy!` : `Giảm ${Math.abs(trend).toFixed(1)} điểm so với học kỳ đầu tiên. Hãy trao đổi với giáo viên để cải thiện.`}</div>}
                </Card>
            )}
            <Card title="Bảng tổng hợp theo năm học">
                <div className="sb-tw"><table className="sb-t" style={{ minWidth: 560 }}>
                    <thead><tr><th>Năm học</th><th>Lớp</th><th className="n">HK1</th><th className="n">HK2</th><th className="n">Cả năm</th><th>Xếp loại</th></tr></thead>
                    <tbody>{d.history.map((h: any) => (
                        <tr key={h.year_id}><td><b>{h.label.replace('-', ' – ')}</b></td><td>{h.class_name}</td>
                            <td className="n">{d.subject.kind === 'pass' ? h.assess1 ?? '—' : <b className={`sb-score ${tone(h.hk1)}`} style={{ fontSize: 17 }}>{fmt(h.hk1)}</b>}</td>
                            <td className="n">{d.subject.kind === 'pass' ? h.assess2 ?? '—' : <b className={`sb-score ${tone(h.hk2)}`} style={{ fontSize: 17 }}>{fmt(h.hk2)}</b>}</td>
                            <td className="n"><b>{d.subject.kind === 'pass' ? '—' : fmt(h.year)}</b></td>
                            <td>{d.subject.kind === 'pass' ? h.assess2 ?? '—' : rankOf(h.year) ?? '—'}</td></tr>))}</tbody>
                </table></div>
            </Card>
        </>
    );
}