'use client';

import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Donut, HBars, Kpi } from '../../admin/reports/charts';
import { fmtD, hcApi, LV_COLOR, LV_KIND, NOTE_TYPES, nf, PageProps, useData } from './api';

export default function Overview({ ctx, tick, go }: PageProps) {
    const { data: d, loading, err } = useData(() => hcApi.overview(ctx), [ctx.class_id, ctx.semester, ctx.year, tick]);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi; const col = (l: any[]) => l.map((x) => ({ ...x, color: LV_COLOR[x.label] }));
    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Sĩ số" value={nf(k.students)} sub={`Đã xếp loại ${k.reviewed}/${k.students} · có nhận xét ${k.commented}`} icon={<Icon name="user" size={30} />} />
                <Kpi label="Điểm rèn luyện TB" value={nf(k.avg_score, 1)} sub="theo các em đã nhập điểm" color="var(--st-warn)" icon={<Icon name="award" size={30} />} />
                <Kpi label="Cần quan tâm" value={nf(k.attention)} sub="học sinh có cảnh báo" color="var(--st-bad)" icon={<Icon name="alert" size={30} />} />
                <Kpi label="Vắng không phép" value={nf(k.unexcused)} sub={`${nf(k.late)} lượt đi muộn`} color="var(--st-accent)" icon={<Icon name="calendar" size={30} />} />
                <Kpi label="Khen thưởng / kỷ luật" value={`${k.praise} / ${k.discipline}`} sub="đã được Ban giám hiệu duyệt" color="var(--st-ok)" icon={<Icon name="star" size={30} />} />
            </div>

            <div className="rp-grid3">
                <Card icon="award" title="Hạnh kiểm đã xếp loại"><Donut data={col(d.dist)} center={{ top: nf(k.reviewed), bottom: 'học sinh' }} /></Card>
                <Card icon="star" title="Hệ thống gợi ý" desc="Tính từ điểm thi đua, chuyên cần, kỷ luật"><Donut data={col(d.suggest_dist)} center={{ top: nf(k.students), bottom: 'học sinh' }} /></Card>
                <Card icon="award" title="Điểm thi đua cao nhất" desc="Trong học kỳ đang chọn">
                    {d.top.length ? <HBars data={d.top.map((x: any) => ({ label: x.name, value: Math.max(0, x.emu) }))} fmt={(v) => `+${v}`} color="var(--st-ok)" /> : <Empty text="Chưa có dữ liệu thi đua" />}
                </Card>
            </div>

            <div className="rp-grid2">
                <Card icon="alert" title="Học sinh cần quan tâm" desc="Bấm để mở hồ sơ và nhận xét" flush
                      actions={<Btn className="sm" onClick={() => go('evaluate', { only: 'attention' })}>Xem tất cả</Btn>}>
                    {d.attention.length === 0 ? <Empty icon="check" text="Không có học sinh nào cần lưu ý" /> : (
                        <div className="rp-alerts" style={{ padding: 14 }}>
                            {d.attention.map((x: any) => (
                                <div key={x.id} className="rp-alert warn rp-click" onClick={() => go('evaluate', { student_id: x.id })}>
                                    <span className="dot" /><span><b>{x.name}</b> <small>{x.code}</small><br /><small>{x.reasons.join(' · ')}</small></span>
                                    {x.conduct ? <Badge kind={LV_KIND[x.conduct]}>{x.conduct}</Badge> : <Badge>Chưa xếp</Badge>}
                                </div>))}
                        </div>)}
                </Card>
                <Card icon="clipboard" title="Ghi nhận gần đây" desc="Từ sổ theo dõi của lớp" actions={<Btn className="sm" onClick={() => go('notes')}>Mở sổ</Btn>}>
                    {d.notes.length === 0 ? <Empty icon="clipboard" text="Chưa có ghi nhận nào" /> : (
                        <div style={{ display: 'grid', gap: 8 }}>{d.notes.map((n: any) => (
                            <div key={n.id} className={`hc-note ${(NOTE_TYPES[n.type] || ['', ''])[1]}`}><div><b>{n.student}</b> · <Badge kind={(NOTE_TYPES[n.type] || ['', ''])[1] as any}>{(NOTE_TYPES[n.type] || [n.type])[0]}</Badge> <small className="rp-note">{fmtD(n.note_date)}</small></div><div>{n.content}</div></div>))}</div>)}
                </Card>
            </div>
        </>
    );
}