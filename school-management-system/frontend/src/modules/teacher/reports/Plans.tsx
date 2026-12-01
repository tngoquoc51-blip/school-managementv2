'use client';

import { Badge, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Bars, Donut, Kpi } from '../../admin/reports/charts';
import { fmtDT, trApi, TabProps, useData } from './api';

const ST: Record<string, [string, any]> = { approved: ['Đã duyệt', 'ok'], pending: ['Chờ duyệt', 'warn'], rejected: ['Bị trả lại', 'bad'] };

export default function Plans({ f, tick }: TabProps) {
    const { data: d, loading, err } = useData(() => trApi.plans(f), [f.teacher_id, tick]);
    if (loading && !d) return <Skeleton rows={3} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const s = d.summary;
    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Tổng giáo án" value={d.items.length} />
                <Kpi label="Đã duyệt" value={s.approved} color="var(--st-ok)" />
                <Kpi label="Chờ duyệt" value={s.pending} color="var(--st-warn)" />
                <Kpi label="Bị trả lại" value={s.rejected} color="var(--st-bad)" />
            </div>
            <div className="rp-grid2">
                <Card icon="file" title="Trạng thái giáo án"><Donut data={[{ label: 'Đã duyệt', value: s.approved, color: '#16a34a' }, { label: 'Chờ duyệt', value: s.pending, color: '#f59e0b' }, { label: 'Bị trả lại', value: s.rejected, color: '#e11d48' }]} /></Card>
                <Card icon="calendar" title="Số giáo án theo tuần">{d.by_week.length ? <Bars data={d.by_week} height={200} /> : <Empty text="Chưa có giáo án" />}</Card>
            </div>
            <Card icon="file" title="Danh sách giáo án" desc="Nộp và chỉnh giáo án tại mục Giáo án của giáo viên" flush>
                {d.items.length === 0 ? <Empty icon="file" text="Chưa có giáo án nào" /> : (
                    <div className="st-tw"><table className="st-table"><thead><tr><th>Giáo án</th><th>Khối</th><th>Tuần</th><th>Trạng thái</th><th>Người duyệt</th><th>Ngày nộp</th></tr></thead>
                        <tbody>{d.items.map((x: any) => (
                            <tr key={x.id}><td><b>{x.title}</b><div className="rp-note">{x.subject}</div>{x.status === 'rejected' && x.review_note && <div style={{ color: 'var(--st-bad)', fontSize: 12.5 }}>Lý do: {x.review_note}</div>}</td>
                                <td>{x.grade}</td><td>{x.week_no}</td><td><Badge kind={(ST[x.status] || ['', ''])[1]}>{(ST[x.status] || [x.status])[0]}</Badge></td><td>{x.reviewer_name || '—'}</td><td>{fmtDT(x.submitted_at)}</td></tr>))}</tbody></table></div>
                )}
            </Card>
        </>
    );
}