'use client';

import { useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Bars, Donut, Kpi, Line } from '../../admin/reports/charts';
import { nf, pct, trApi, TabProps, useData } from './api';

export default function Attendance({ f, tick, focus }: TabProps) {
    const [cs, setCs] = useState<string>(focus?.cs_id ? String(focus.cs_id) : '');
    const [from, setFrom] = useState(''); const [to, setTo] = useState('');
    const p = { ...f, cs_id: cs, from, to };
    const { data: d, loading, err } = useData(() => trApi.attendance(p), [f.year, f.semester, f.teacher_id, cs, from, to, tick]);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const s = d.summary;
    const rate = s.total ? Math.round(((s.present + s.late) / s.total) * 1000) / 10 : null;

    return (
        <>
            <div className="rp-filters">
                <div className="f"><label>Lớp – Môn</label>
                    <select className="st-in" value={cs} onChange={(e) => setCs(e.target.value)}><option value="">Tất cả lớp</option>{d.rows.map((r: any) => <option key={r.cs_id} value={r.cs_id}>{r.class} · {r.subject}</option>)}</select></div>
                <div className="f"><label>Từ ngày</label><input type="date" className="st-in" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
                <div className="f"><label>Đến ngày</label><input type="date" className="st-in" value={to} onChange={(e) => setTo(e.target.value)} /></div>
                <span className="grow" />
                <div className="acts"><Btn icon="download" onClick={() => trApi.download('attendance', p)}>Xuất CSV</Btn></div>
            </div>

            <div className="rp-kpis">
                <Kpi label="Chuyên cần" value={pct(rate)} sub={`${nf(s.total)} lượt điểm danh`} color="var(--st-ok)" />
                <Kpi label="Có mặt" value={nf(s.present)} color="var(--st-primary)" />
                <Kpi label="Đi muộn" value={nf(s.late)} color="var(--st-warn)" />
                <Kpi label="Vắng có phép" value={nf(s.excused)} color="var(--st-accent)" />
                <Kpi label="Vắng không phép" value={nf(s.unexcused)} color="var(--st-bad)" />
            </div>

            <div className="rp-grid3">
                <Card icon="calendar" title="Diễn biến theo ngày" desc="30 ngày có điểm danh gần nhất (%)">{d.trend.length ? <Line data={d.trend} fmt={(v) => `${v}%`} /> : <Empty icon="calendar" text="Chưa có dữ liệu" />}</Card>
                <Card icon="clipboard" title="Theo tiết học" desc="Tiết nào học sinh hay vắng">{d.by_period.length ? <Bars data={d.by_period} height={210} fmt={(v) => `${v}%`} max={100} color="var(--st-accent)" /> : <Empty text="Chưa có dữ liệu" />}</Card>
                <Card icon="user" title="Cơ cấu điểm danh">
                    <Donut data={[{ label: 'Có mặt', value: s.present, color: '#16a34a' }, { label: 'Đi muộn', value: s.late, color: '#f59e0b' }, { label: 'Vắng có phép', value: s.excused, color: '#06b6d4' }, { label: 'Vắng không phép', value: s.unexcused, color: '#e11d48' }]} center={{ top: pct(rate), bottom: 'chuyên cần' }} />
                </Card>
            </div>

            <div className="rp-grid2">
                <Card icon="calendar" title="Theo thứ trong tuần">{d.by_weekday.length ? <Bars data={d.by_weekday} height={200} fmt={(v) => `${v}%`} max={100} /> : <Empty text="Chưa có dữ liệu" />}</Card>
                <Card icon="alert" title="Học sinh vắng nhiều nhất" desc="Trong các tiết bạn dạy" flush>
                    {d.top_absent.length === 0 ? <Empty icon="check" text="Không có học sinh nào vắng" /> : (
                        <div className="st-tw"><table className="st-table"><thead><tr><th>Học sinh</th><th>Lớp</th><th>Vắng</th><th>Không phép</th></tr></thead>
                            <tbody>{d.top_absent.map((x: any) => <tr key={x.id}><td><b>{x.name}</b><div className="rp-note">{x.code}</div></td><td>{x.class}</td><td><b>{x.absent}</b></td><td>{x.unexcused > 0 ? <Badge kind="bad">{x.unexcused}</Badge> : '0'}</td></tr>)}</tbody></table></div>
                    )}
                </Card>
            </div>

            <Card icon="school" title="Chuyên cần từng lớp" flush>
                <div className="st-tw"><table className="st-table"><thead><tr><th>Lớp – Môn</th><th>Số tiết đã dạy</th><th>Lượt điểm danh</th><th>Chuyên cần</th><th>Muộn</th><th>Có phép</th><th>Không phép</th></tr></thead>
                    <tbody>{d.rows.map((r: any) => <tr key={r.cs_id}><td><b>{r.class}</b><div className="rp-note">{r.subject}</div></td><td>{r.lessons}</td><td>{nf(r.att_total)}</td>
                        <td><Badge kind={r.att_rate == null ? '' : r.att_rate >= 95 ? 'ok' : r.att_rate >= 90 ? 'warn' : 'bad'}>{pct(r.att_rate)}</Badge></td><td>{r.att_late}</td><td>{r.att_excused}</td><td>{r.att_unexcused}</td></tr>)}</tbody></table></div>
            </Card>
        </>
    );
}