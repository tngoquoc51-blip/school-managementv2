'use client';

import { Btn, Card, Icon, Skeleton } from '../settings/ui';
import { Bars, Donut, Kpi, Line } from './charts';
import { nf, pct, reportApi, useData, vndShort } from './api';
import { Filters } from './FilterBar';

export interface TabProps { f: Filters; meta: any; tick: number; go: (id: string) => void }

export default function Overview({ f, meta, tick, go }: TabProps) {
    const { data: d, loading, err } = useData(() => reportApi.overview(f), [f.year, f.semester, tick]);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi;
    const fin = meta?.can_finance;

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Học sinh" value={nf(k.students)} sub={`${k.classes} lớp · năm học đang chọn`} color="var(--st-primary)" icon={<Icon name="school" size={44} />} />
                <Kpi label="Giáo viên" value={nf(k.teachers)} sub="trong hệ thống" color="var(--st-accent)" icon={<Icon name="user" size={44} />} />
                <Kpi label="Chuyên cần 30 ngày" value={pct(k.attendance_rate)} sub="tỷ lệ có mặt" color="var(--st-ok)" icon={<Icon name="calendar" size={44} />} />
                <Kpi label={`Điểm TB học kỳ ${d.semester}`} value={nf(k.avg_score, 2)} sub="trung bình các môn tính điểm" color="var(--st-warn)" icon={<Icon name="award" size={44} />} />
                {fin && <Kpi label="Tỷ lệ thu học phí" value={pct(k.collect_rate)} sub={`Còn nợ ${vndShort(k.debt)} đ`} color="var(--st-bad)" icon={<Icon name="database" size={44} />} />}
            </div>

            <div className="rp-grid2">
                <Card icon="school" title="Học sinh theo khối" desc="Số học sinh đang theo học">
                    <Bars data={d.by_grade} height={210} />
                </Card>
                <Card icon="award" title={`Xếp loại học lực – học kỳ ${d.semester}`} desc="Tính theo điểm TB các môn tính điểm của từng học sinh">
                    <Donut data={d.levels} center={{ top: nf(d.levels.reduce((a: number, b: any) => a + b.value, 0)), bottom: 'học sinh' }} />
                </Card>
                <Card icon="calendar" title="Chuyên cần 14 ngày gần nhất" desc="Tỷ lệ học sinh có mặt mỗi ngày (%)">
                    <Line data={d.attendance_trend} fmt={(v) => `${v}%`} />
                </Card>
                <Card icon="user" title="Cơ cấu giới tính">
                    <Donut data={d.gender} />
                </Card>
                {fin && (
                    <Card icon="database" title="Học phí đã thu theo tháng" desc="Các khoản thanh toán đã xác nhận (đồng)">
                        {d.monthly_collection.length ? <Bars data={d.monthly_collection} fmt={vndShort} height={210} color="var(--st-accent)" /> : <div className="st-empty">Chưa có khoản thu</div>}
                    </Card>
                )}
                <Card icon="bell" title="Cần chú ý" desc="Tự động phát hiện từ dữ liệu hiện tại">
                    <div className="rp-alerts">
                        {d.alerts.length === 0 && <div className="rp-alert ok"><span className="dot" /><span>Không có cảnh báo nào. Mọi chỉ số đều ổn.</span></div>}
                        {d.alerts.map((a: any, i: number) => (
                            <div key={i} className={`rp-alert ${a.level}`}><span className="dot" /><span>{a.text}</span><Btn className="sm" onClick={() => go(a.go)}>Xem</Btn></div>
                        ))}
                    </div>
                </Card>
            </div>
        </>
    );
}