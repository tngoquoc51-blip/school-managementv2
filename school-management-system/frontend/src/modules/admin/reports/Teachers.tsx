'use client';

import { useState } from 'react';
import { Badge, Card, Empty, Icon, Skeleton } from '../settings/ui';
import { Bars, Donut, HBars, Kpi } from './charts';
import { nf, reportApi, useData } from './api';
import { TabProps } from './Overview';

export default function Teachers({ f, tick }: TabProps) {
    const { data: d, loading, err } = useData(() => reportApi.teachers(f), [f.year, tick]);
    const [q, setQ] = useState('');
    const [st, setSt] = useState('');
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi;
    const rows = d.rows.filter((t: any) => (!q || (t.name + t.code + t.subject).toLowerCase().includes(q.toLowerCase())) && (!st || t.status === st));
    const badge: Record<string, [string, any]> = { ok: ['Phù hợp', 'ok'], over: ['Quá tải', 'bad'], none: ['Chưa phân công', 'warn'] };

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Tổng giáo viên" value={nf(k.total)} sub={`${k.homeroom} giáo viên chủ nhiệm`} />
                <Kpi label="Đã phân công" value={nf(k.assigned)} sub="có tiết dạy năm học này" color="var(--st-ok)" />
                <Kpi label="Chưa phân công" value={nf(k.unassigned)} sub="chưa có tiết nào" color="var(--st-warn)" />
                <Kpi label="Số tiết TB / tuần" value={nf(k.avg_periods, 1)} sub="của giáo viên có tiết" color="var(--st-accent)" />
                <Kpi label={`Vượt ${k.limit} tiết/tuần`} value={nf(k.over)} sub="cần cân đối lại" color="var(--st-bad)" />
            </div>

            <div className="rp-grid3">
                <Card icon="user" title="Giới tính"><Donut data={d.gender} /></Card>
                <Card icon="clipboard" title="Giáo viên theo bộ môn"><Bars data={d.by_subject} height={210} color="var(--st-accent)" /></Card>
                <Card icon="dashboard" title="Số tiết / tuần (cao nhất)"><HBars data={d.periods_chart.map((x: any) => ({ ...x, color: x.value > k.limit ? 'var(--st-bad)' : 'var(--st-primary)' }))} max={Math.max(k.limit, ...d.periods_chart.map((x: any) => x.value))} fmt={(v) => `${v}`} /></Card>
            </div>

            <Card icon="user" title="Bảng phân công giảng dạy" desc="Số lớp, môn và tiết/tuần của từng giáo viên trong năm học đang chọn" flush
                  actions={<div style={{ display: 'flex', gap: 8 }}>
                      <input className="st-in" style={{ width: 200, padding: '6px 12px' }} placeholder="Tìm giáo viên, môn…" value={q} onChange={(e) => setQ(e.target.value)} />
                      <select className="st-in" style={{ width: 160, padding: '6px 12px' }} value={st} onChange={(e) => setSt(e.target.value)}><option value="">Mọi trạng thái</option><option value="ok">Phù hợp</option><option value="over">Quá tải</option><option value="none">Chưa phân công</option></select>
                  </div>}>
                {rows.length === 0 ? <Empty text="Không có giáo viên phù hợp" /> : (
                    <div className="st-tw"><table className="st-table">
                        <thead><tr><th>Giáo viên</th><th>Bộ môn</th><th>Số lớp</th><th>Số môn</th><th>Tiết/tuần</th><th>GVCN</th><th>Trạng thái</th></tr></thead>
                        <tbody>{rows.map((t: any) => (
                            <tr key={t.id}><td><b>{t.name}</b><div className="rp-note">{t.code} · {t.gender}</div></td><td>{t.subject}</td><td>{t.classes}</td><td>{t.subjects}</td><td><b>{t.periods}</b></td>
                                <td>{t.homeroom ? <Badge kind="pri">{t.homeroom}</Badge> : '—'}</td><td><Badge kind={badge[t.status][1]}>{badge[t.status][0]}</Badge></td></tr>))}</tbody></table></div>
                )}
            </Card>
        </>
    );
}