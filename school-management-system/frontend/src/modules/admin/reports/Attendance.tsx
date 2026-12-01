'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../settings/ui';
import { Bars, Donut, HBars, Kpi, Line } from './charts';
import { fmtD, nf, pct, reportApi, useData } from './api';
import { TabProps } from './Overview';

export default function Attendance({ f, tick }: TabProps) {
    const { data: d, loading, err } = useData(() => reportApi.attendance(f), [f.year, f.grade, f.class_id, f.from, f.to, tick]);
    const [all, setAll] = useState(false);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    if (d.empty || !d.kpi?.total) return <div className="st-card"><Empty icon="calendar" text="Chưa có dữ liệu điểm danh trong khoảng thời gian này." /></div>;
    const k = d.kpi;
    const rc = (v: number) => (v >= 95 ? 'var(--st-ok)' : v >= 90 ? 'var(--st-primary)' : v >= 85 ? 'var(--st-warn)' : 'var(--st-bad)');
    const classes = all ? d.by_class : d.by_class.slice(0, 12);

    return (
        <>
            <div className="rp-note">Dữ liệu từ <b>{fmtD(d.range.from)}</b> đến <b>{fmtD(d.range.to)}</b> · {k.late_counts_present ? 'đi muộn được tính là có mặt' : 'đi muộn không tính là có mặt'} (Cài đặt điểm danh){d.partial_days ? <> · đã ẩn <b>{d.partial_days}</b> ngày điểm danh chưa đủ</> : null}</div>
            <div className="rp-kpis">
                <Kpi label="Tỷ lệ chuyên cần" value={pct(k.rate)} sub={`${nf(k.total)} lượt điểm danh`} color="var(--st-ok)" />
                <Kpi label="Đi muộn" value={nf(k.late)} sub="lượt" color="var(--st-warn)" />
                <Kpi label="Vắng có phép" value={nf(k.excused)} sub="lượt" color="var(--st-info)" />
                <Kpi label="Vắng không phép" value={nf(k.unexcused)} sub="lượt" color="var(--st-bad)" />
                <Kpi label="Đơn xin nghỉ chờ duyệt" value={nf(k.leave_pending)} sub="toàn trường" color="var(--st-primary)" />
            </div>

            <div className="rp-grid2">
                <Card icon="calendar" title="Diễn biến chuyên cần theo ngày" desc="Tỷ lệ có mặt mỗi ngày (%)">
                    <Line data={d.trend} fmt={(v) => `${v}%`} />
                </Card>
                <Card icon="dashboard" title="Cơ cấu trạng thái"><Donut data={d.status.map((s: any, i: number) => ({ ...s, color: ['#16a34a', '#f59e0b', '#0284c7', '#e11d48'][i] }))} /></Card>
                <Card icon="school" title="Chuyên cần theo lớp" desc="Xếp từ thấp đến cao — lớp cần quan tâm hiện lên đầu"
                      actions={d.by_class.length > 12 && <Btn className="sm" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem cả ${d.by_class.length} lớp`}</Btn>}>
                    <HBars data={classes.map((c: any) => ({ ...c, color: rc(c.value) }))} max={100} fmt={(v) => `${v}%`} sub={(c) => `vắng KP ${c.unexcused} · CP ${c.excused}`} />
                </Card>
                <Card icon="calendar" title="Theo thứ trong tuần"><Bars data={d.weekday} fmt={(v) => `${v}%`} height={200} color="var(--st-accent)" max={100} /></Card>
            </div>

            <Card icon="bell" title="Học sinh vắng nhiều nhất" desc="Xếp theo số buổi vắng không phép, sau đó vắng có phép" flush>
                {d.top_absent.length === 0 ? <Empty text="Không có học sinh nào vắng" /> : (
                    <div className="st-tw"><table className="st-table">
                        <thead><tr><th>#</th><th>Học sinh</th><th>Lớp</th><th>Vắng không phép</th><th>Vắng có phép</th><th>Đi muộn</th></tr></thead>
                        <tbody>{d.top_absent.map((s: any, i: number) => (
                            <tr key={s.id}><td>{i + 1}</td><td><b>{s.name}</b></td><td>{s.class}</td>
                                <td><Badge kind={s.unexcused >= 5 ? 'bad' : s.unexcused ? 'warn' : ''}>{s.unexcused}</Badge></td><td>{s.excused}</td><td>{s.late}</td></tr>))}</tbody></table></div>
                )}
            </Card>
        </>
    );
}