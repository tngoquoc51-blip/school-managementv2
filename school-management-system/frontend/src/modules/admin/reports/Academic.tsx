'use client';

import { useState } from 'react';
import { Badge, Card, Empty, Icon, Skeleton } from '../settings/ui';
import { Bars, Donut, HBars, Kpi, LEVEL_COLORS, Meter } from './charts';
import { nf, pct, reportApi, useData } from './api';
import { TabProps } from './Overview';

export default function Academic({ f, tick }: TabProps) {
    const { data: d, loading, err } = useData(() => reportApi.academic(f), [f.year, f.semester, f.grade, f.class_id, f.subject_id, tick]);
    const [cm, setCm] = useState<'term' | 'year'>('term');
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi;
    if (!k.students) return <div className="st-card"><Empty icon="award" text="Chưa có điểm cho bộ lọc này." /></div>;
    const conduct = cm === 'term' ? d.conduct : d.conduct_year;
    const scoreCol = (v: number) => (v >= 8 ? 'var(--st-ok)' : v >= 6.5 ? 'var(--st-primary)' : v >= 5 ? 'var(--st-warn)' : 'var(--st-bad)');

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Học sinh có điểm" value={nf(k.students)} sub={`học kỳ ${d.semester}`} />
                <Kpi label="Điểm trung bình" value={nf(k.avg, 2)} sub="các môn tính điểm" color="var(--st-accent)" />
                <Kpi label="Đạt từ Trung bình" value={pct(k.pass_rate)} sub="tỷ lệ học sinh" color="var(--st-ok)" />
                <Kpi label="Học lực Giỏi" value={pct(k.excellent_rate)} sub="tỷ lệ học sinh" color="var(--st-warn)" />
                <Kpi label="Yếu / Kém" value={nf(k.weak)} sub="cần hỗ trợ học tập" color="var(--st-bad)" />
            </div>

            <div className="rp-grid2">
                <Card icon="award" title="Xếp loại học lực" desc="Ngưỡng lấy từ Cài đặt hệ thống › Quy chế học vụ">
                    <Donut data={d.levels} center={{ top: nf(k.students), bottom: 'học sinh' }} />
                </Card>
                <Card icon="dashboard" title="Phổ điểm trung bình môn" desc="Số lượt điểm theo từng khoảng (0–10)">
                    <Bars data={d.histogram.map((x: any, i: number) => ({ ...x, color: i < 5 ? 'var(--st-bad)' : i < 7 ? 'var(--st-warn)' : 'var(--st-ok)' }))} height={200} />
                </Card>
                <Card icon="clipboard" title="Điểm trung bình theo môn" desc="Sắp xếp theo thứ tự môn học">
                    <HBars data={d.by_subject.map((x: any) => ({ ...x, color: scoreCol(x.value) }))} max={10} fmt={(v) => v.toFixed(2)} sub={(x) => `${x.n} lượt · thấp ${x.min} · cao ${x.max}`} />
                </Card>
                <Card icon="school" title="Điểm trung bình theo lớp">
                    <Bars data={d.by_class} height={230} max={10} fmt={(v) => v.toFixed(1)} />
                </Card>
                <Card icon="shield" title="Hạnh kiểm" actions={<div className="rp-seg"><button className={cm === 'term' ? 'on' : ''} onClick={() => setCm('term')}>Học kỳ {d.semester}</button><button className={cm === 'year' ? 'on' : ''} onClick={() => setCm('year')}>Cả năm</button></div>}>
                    <Donut data={conduct} />
                </Card>
                <Card icon="file" title="Tiến độ nhập điểm" desc="Tỷ lệ ô điểm trung bình môn đã nhập so với số cần nhập">
                    <div className="rp-hbars" style={{ maxHeight: 320, overflow: 'auto', paddingRight: 6 }}>
                        {d.progress.map((p: any) => (
                            <div key={p.label} className="rp-hrow" title={`${p.filled}/${p.expected}`}>
                                <span className="rp-hlab">{p.label}</span><Meter value={p.value} warnBelow={80} /><b className="rp-hval">{p.value}%</b>
                            </div>))}
                    </div>
                </Card>
                <Card icon="star" title="Top 10 học sinh điểm cao nhất">
                    <ol className="rp-rank">{d.top.map((s: any, i: number) => (
                        <li key={s.id}><span className="no">{i + 1}</span><div><b>{s.name}</b><small>Lớp {s.class}</small></div><Badge kind="ok">{s.avg}</Badge></li>))}</ol>
                </Card>
                <Card icon="bell" title="Học sinh cần hỗ trợ" desc="Điểm trung bình thấp hơn ngưỡng Trung bình">
                    {d.support.length === 0 ? <div className="rp-alert ok"><span className="dot" /><span>Không có học sinh nào dưới ngưỡng.</span></div> : (
                        <ol className="rp-rank">{d.support.map((s: any, i: number) => (
                            <li key={s.id}><span className="no" style={{ background: 'color-mix(in srgb,var(--st-bad) 14%,transparent)', color: 'var(--st-bad)' }}>{i + 1}</span><div><b>{s.name}</b><small>Lớp {s.class}</small></div><Badge kind="bad">{s.avg}</Badge></li>))}</ol>
                    )}
                </Card>
            </div>
        </>
    );
}