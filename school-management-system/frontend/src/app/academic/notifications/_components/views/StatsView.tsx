
'use client';

import { useState } from 'react';
import { A } from '../../_lib/api';
import { CAT_COLOR, fInt, fPct, USER_TYPE } from '../../_lib/format';
import { useReport } from '../../_lib/useReport';
import { BarChart, Donut, HBars } from '../charts';
import { useHub } from '../context';
import { DataTable } from '../DataTable';
import { Badge, Card, ErrorBox, Progress, Seg, Skeleton, Stat } from '../ui';

export function StatsView() {
    const { openNotice, version } = useHub();
    const [days, setDays] = useState(30);
    const { data: d, loading, error, reload } = useReport(() => A.stats(days), [days, version]);
    if (loading && !d) return <Skeleton rows={4} h={110} />;
    if (error || !d) return <ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} />;
    const hrs = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, value: d.hours[h] || 0 }));
    const peak = hrs.reduce((a, b) => (b.value > a.value ? b : a), hrs[0]);
    const types = Object.entries(d.by_type as Record<string, number>).map(([k, v]) => ({ label: USER_TYPE[k] || k, value: v }));
    const minutes = d.avg_read_minutes;

    return (
        <div className="an-stack-y">
            <div className="an-toolbar"><b>Thống kê hiệu quả truyền thông</b><span className="an-grow" /><Seg small value={days} onChange={setDays} options={[{ v: 7, label: '7 ngày' }, { v: 30, label: '30 ngày' }, { v: 90, label: '90 ngày' }]} /></div>
            <div className="an-stats">
                <Stat icon="clock" label="Thời gian đọc trung bình" value={minutes == null ? '—' : minutes < 60 ? `${minutes} phút` : `${Math.round(minutes / 60)} giờ`} sub="tính từ lúc gửi tới lúc đọc" tone="sky" />
                <Stat icon="eye" label="Giờ đọc nhiều nhất" value={peak.value ? peak.label : '—'} sub={`${fInt(peak.value)} lượt đọc`} tone="violet" />
                <Stat icon="check" label="Thông báo yêu cầu xác nhận" value={fInt(d.ack_notices)} sub={`${fInt(d.ack_total)} lượt đã xác nhận`} tone="ok" />
                <Stat icon="send" label="Thông báo nổi bật" value={fInt(d.top.length)} sub={`trong ${d.days} ngày`} tone="warn" />
            </div>
            <div className="an-grid3">
                <Card title="Lượt đọc theo giờ trong ngày" icon="clock" sub="Giờ Việt Nam – gợi ý khung giờ nên gửi"><BarChart height={190} color="#6366f1" data={hrs} /></Card>
                <Card title="Ai đang đọc thông báo" icon="users"><Donut data={types} center={fInt(types.reduce((a, x) => a + x.value, 0))} sub="lượt đọc" /></Card>
                <Card title="Người soạn nhiều nhất" icon="edit"><HBars sub data={d.senders.map((s: any) => ({ label: s.name, value: s.n }))} color="#0ea5e9" /></Card>
            </div>
            <Card title="Hiệu quả theo chuyên mục" icon="layers" flush>
                <DataTable dense rows={d.categories.map((c: any) => ({ ...c, id: c.key }))} pageSize={10} cols={[
                    { key: 'label', label: 'Chuyên mục', render: (r: any) => <span className="an-dotname"><i style={{ background: CAT_COLOR[r.key] || '#0ea5e9' }} />{r.label}</span> },
                    { key: 'n', label: 'Số thông báo', align: 'center', sort: (r: any) => r.n }, { key: 'recipients', label: 'Lượt nhận', align: 'center', render: (r: any) => fInt(r.recipients) }, { key: 'reads', label: 'Lượt đọc', align: 'center', render: (r: any) => fInt(r.reads) },
                    { key: 'rate', label: 'Tỷ lệ đọc', width: 220, sort: (r: any) => r.rate, render: (r: any) => <span className="an-fill"><Progress value={r.rate} tone={r.rate < 50 ? 'warn' : 'ok'} /><b>{fPct(r.rate)}</b></span> },
                ]} />
            </Card>
            <div className="an-grid2">
                <Card title="Được đọc nhiều nhất" icon="trendUp" flush>
                    <DataTable dense rows={d.top} pageSize={8} onRow={(r: any) => openNotice(r.id)} cols={[{ key: 'title', label: 'Thông báo', render: (r: any) => <span><b>{r.title}</b><small className="an-sub">{r.code} · {r.audience_label}</small></span> }, { key: 'reads_count', label: 'Lượt đọc', align: 'center', render: (r: any) => <Badge tone="ok">{fInt(r.reads_count)}</Badge> }]} />
                </Card>
                <Card title="Tỷ lệ đọc thấp – cần nhắc" icon="alert" flush>
                    <DataTable dense rows={d.low} pageSize={8} onRow={(r: any) => openNotice(r.id)} cols={[{ key: 'title', label: 'Thông báo', render: (r: any) => <span><b>{r.title}</b><small className="an-sub">{r.code} · {r.audience_label}</small></span> }, { key: 'rate', label: 'Đã đọc', align: 'center', render: (r: any) => <Badge tone="warn">{fPct(r.recipients_total ? (r.reads_count / r.recipients_total) * 100 : null)}</Badge> }]} />
                </Card>
            </div>
        </div>
    );
}