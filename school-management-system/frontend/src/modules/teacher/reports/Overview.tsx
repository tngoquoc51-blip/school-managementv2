'use client';

import { Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Bars, Donut, HBars, Kpi, Line } from '../../admin/reports/charts';
import { nf, pct, trApi, TabProps, useData } from './api';

const WD = ['', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

export default function Overview({ f, tick, go }: TabProps) {
    const { data: d, loading, err } = useData(() => trApi.overview(f), [f.year, f.semester, f.teacher_id, tick]);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const k = d.kpi;
    if (!d.classes.length) return <Card><Empty icon="school" text="Giáo viên chưa được phân công lớp nào trong năm học này. Vào Quản trị › Phân công giảng dạy để thêm." /></Card>;
    const icon: Record<string, string> = { bad: 'alert', warn: 'alert', info: 'bell', ok: 'check' };

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Lớp đang dạy" value={nf(k.classes)} sub={`${nf(k.students)} học sinh · ${k.periods} tiết/tuần`} icon={<Icon name="school" size={30} />} />
                <Kpi label="Điểm TB môn" value={nf(k.avg, 2)} sub="trung bình theo sĩ số các lớp" color="var(--st-warn)" icon={<Icon name="award" size={30} />} />
                <Kpi label="Tỷ lệ đạt (≥ 5,0)" value={pct(k.pass_rate)} sub={`Khá giỏi ${pct(k.good_rate)}`} color="var(--st-ok)" icon={<Icon name="check" size={30} />} />
                <Kpi label="Chuyên cần" value={pct(k.att_rate)} sub="có mặt + đi muộn, theo tiết" color="var(--st-accent)" icon={<Icon name="calendar" size={30} />} />
                <Kpi label="Nộp bài tập" value={pct(k.hw_submit_rate)} sub={`${k.hw_total} bài · ${k.hw_pending} chưa chấm`} color="var(--st-bad)" icon={<Icon name="clipboard" size={30} />} />
                <Kpi label="Giáo án đã duyệt" value={`${k.plans_ok}/${k.plans_total}`} sub={`${k.plans_pending} chờ duyệt · ${k.plans_rejected} bị trả`} color="#8b5cf6" icon={<Icon name="file" size={30} />} />
            </div>

            <div className="rp-grid3">
                <Card icon="award" title="Điểm TB theo lớp" desc="So với điểm TB toàn trường cùng môn (vạch cuối)">
                    <Bars data={d.classes.filter((c: any) => c.avg != null).map((c: any) => ({ label: `${c.class}`, value: c.avg, color: c.avg < 5 ? 'var(--st-bad)' : c.avg >= (c.bench ?? 0) ? 'var(--st-primary)' : 'var(--st-warn)' }))}
                          height={210} max={10} fmt={(v) => nf(v, 1)} />
                    <div className="rp-note" style={{ marginTop: 8 }}>Xanh: bằng hoặc hơn TB trường · Cam: thấp hơn · Đỏ: dưới 5,0</div>
                </Card>
                <Card icon="clipboard" title="Xếp loại học lực" desc="Theo điểm TBM các lớp đang dạy">
                    <Donut data={d.dist} center={{ top: nf(d.dist.reduce((a: number, x: any) => a + x.value, 0)), bottom: 'học sinh' }} />
                </Card>
                <Card icon="calendar" title="Chuyên cần 14 ngày gần nhất" desc="Tỷ lệ có mặt trong các tiết bạn dạy (%)">
                    {d.trend.length ? <Line data={d.trend} fmt={(v) => `${v}%`} /> : <Empty icon="calendar" text="Chưa có dữ liệu điểm danh theo tiết" />}
                </Card>
            </div>

            <div className="rp-grid2">
                <Card icon="bell" title="Cần chú ý" desc="Tự động phát hiện từ dữ liệu thực tế">
                    <div className="rp-alerts">
                        {d.alerts.map((a: any, i: number) => (
                            <div key={i} className={`rp-alert ${a.level}`}>
                                <span className="dot" /><span>{a.text}</span>
                                {a.tab && <Btn className="sm" onClick={() => go(a.tab, a.cs_id ? { cs_id: a.cs_id } : undefined)}>Xem</Btn>}
                            </div>
                        ))}
                    </div>
                </Card>
                <Card icon="calendar" title={`Lịch dạy hôm nay · ${WD[d.weekday]}`} desc="Lấy từ thời khóa biểu">
                    {d.today.length === 0 ? <Empty icon="calendar" text="Hôm nay bạn không có tiết dạy" /> :
                        d.today.map((t: any, i: number) => <div key={i} className="tr-lesson"><span className="p">Tiết {t.period}</span><span><b>{t.subject}</b> · lớp {t.class}</span></div>)}
                </Card>
            </div>

            <Card icon="user" title="Tóm tắt từng lớp" desc="Bấm vào một lớp để xem bảng điểm chi tiết" flush>
                <div className="st-tw"><table className="st-table">
                    <thead><tr><th>Lớp – Môn</th><th>Sĩ số</th><th>Điểm TB</th><th>Đạt</th><th>Nhập điểm</th><th>Chuyên cần</th><th>Nộp bài</th></tr></thead>
                    <tbody>{d.classes.map((c: any) => (
                        <tr key={c.cs_id} className="rp-click" onClick={() => go('results', { cs_id: c.cs_id })}>
                            <td><b>{c.class}</b><div className="rp-note">{c.subject}</div></td><td>{c.students}</td>
                            <td><b>{nf(c.avg, 2)}</b></td><td>{pct(c.pass_rate)}</td>
                            <td style={{ minWidth: 120 }}><HBars data={[{ label: '', value: c.fill }]} max={100} fmt={(v) => `${v}%`} color={c.fill < 70 ? 'var(--st-warn)' : 'var(--st-ok)'} /></td>
                            <td>{pct(c.att_rate)}</td><td>{pct(c.hw_submit_rate)}</td></tr>))}</tbody></table></div>
            </Card>
        </>
    );
}