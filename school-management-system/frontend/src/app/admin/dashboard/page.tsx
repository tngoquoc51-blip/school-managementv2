'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useDx, n0, n1, pc, money, dmy, hm, ago, LEVEL_COLOR, CONDUCT_COLOR } from './_lib/api';
import { useDash } from './_lib/ctx';
import { Card, ErrorBox, Head, Kpi, PageSkeleton, Pill } from './_ui/kit';
import { Donut, Legend, Line, StackBar, Bars, Spark, scale, scaleInk } from './_ui/charts';

type Metric = 'avg' | 'att' | 'debt' | 'risk' | 'rw';
const METRICS: Record<Metric, { label: string; get: (k: any) => number | null; fmt: (v: number | null) => string; lo: number; hi: number; invert?: boolean }> = {
    avg: { label: 'Điểm TB', get: (k) => k.avg, fmt: (v) => n1(v, 2), lo: 6.6, hi: 7.9 },
    att: { label: 'Chuyên cần', get: (k) => k.att_rate, fmt: (v) => pc(v), lo: 90, hi: 98 },
    debt: { label: 'Công nợ', get: (k) => k.debt, fmt: (v) => money(v), lo: 10e6, hi: 40e6, invert: true },
    risk: { label: 'Cần hỗ trợ', get: (k) => k.at_risk, fmt: (v) => `${v} em`, lo: 0, hi: 4, invert: true },
    rw: { label: 'Thi đua', get: (k) => k.rw_points, fmt: (v) => `${n0(v)} đ`, lo: 40, hi: 110 },
};

export default function Overview() {
    const { q } = useDash();
    const router = useRouter();
    const { data, error, loading, reload, updated, meta } = useDx<any>('overview', q, { every: 120000 });
    const [metric, setMetric] = useState<Metric>('avg');
    if (loading && !data) return <PageSkeleton rows={3} />;
    if (error || !data) return <ErrorBox msg={error || 'Không có dữ liệu'} retry={reload} />;
    const { kpi, classes, levels, conduct, attendance, attention, activity, exams, grades, trend } = data;
    const M = METRICS[metric];
    const lvData = Object.entries(levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }));
    const stale = attendance.ref?.stale_days > 14;
    const spark = (key: string) => (trend || []).map((t: any) => Number(t[key])).filter((v: number) => !isNaN(v));
    const examsNext = (exams || []).filter((e: any) => e.exam_date >= new Date().toISOString().slice(0, 10)).slice(0, 6);
    const examsShow = examsNext.length ? examsNext : (exams || []).slice(0, 6);

    return (
        <>
            <Head title="Tổng quan toàn trường" desc={`Năm học ${meta?.year_label || ''} · Học kỳ ${meta?.semester || ''} · Số liệu trực tiếp từ cơ sở dữ liệu nhà trường`}
                  right={<><span className="dx-fresh"><i />Cập nhật {updated ? updated.toLocaleTimeString('vi-VN') : ''}</span><button className="dx-btn ghost" onClick={reload}>Làm mới</button></>} />

            <div className="dx-kpis">
                <Kpi label="Học sinh" value={n0(kpi.students)} note={`${kpi.boys} nam · ${kpi.girls} nữ · ${kpi.classes} lớp`} />
                <Kpi label="Giáo viên" value={n0(kpi.teachers)} note={`${kpi.homeroom}/${kpi.classes} lớp đã có GVCN`} tone={kpi.homeroom === kpi.classes ? 'ok' : 'bad'} />
                <Kpi label="Điểm trung bình" value={n1(kpi.avg, 2)} note={`${pc(kpi.pass_rate)} đạt từ TB trở lên`} spark={<Spark values={spark('avg_score')} />} />
                <Kpi label="Chuyên cần" value={pc(kpi.att_rate)} note={`${kpi.att_window_days} ngày có dữ liệu gần nhất`} tone={kpi.att_rate >= 95 ? 'ok' : 'warn'} spark={<Spark values={spark('attendance_pct')} color="var(--dx-teal)" />} />
                <Kpi label="Học phí đã thu" value={pc(kpi.fee_paid_pct)} note={`Còn nợ ${money(kpi.debt)}`} tone={kpi.fee_paid_pct >= 90 ? 'ok' : 'warn'} />
                <Kpi label="Cần hỗ trợ" value={n0(kpi.at_risk)} note="≥ 2 dấu hiệu rủi ro" tone={kpi.at_risk > 0 ? 'warn' : 'ok'} />
            </div>

            {stale && (
                <div className="dx-note"><span>⚠</span><span><b>Điểm danh dừng ở ngày {dmy(attendance.ref.ref)}</b> ({attendance.ref.stale_days} ngày trước). Biểu đồ chuyên cần lấy theo ngày đó; hãy nhắc giáo viên chủ nhiệm cập nhật điểm danh.</span></div>
            )}

            <div className="dx-grid dx-g-21">
                <Card title="Bản đồ 18 lớp" sub="Chọn chỉ số để tô màu; bấm vào lớp để mở chi tiết từng học sinh"
                      actions={<div className="dx-map-h">{(Object.keys(METRICS) as Metric[]).map((m) => <button key={m} className={`dx-chip ${metric === m ? 'on' : ''}`} onClick={() => setMetric(m)}>{METRICS[m].label}</button>)}</div>}>
                    <div className="dx-map">
                        {[10, 11, 12].map((g) => (
                            <div className="dx-map-row" key={g}>
                                <div className="dx-map-grade">{g}<small>Khối</small></div>
                                {classes.filter((k: any) => k.grade === g).map((k: any) => {
                                    const v = M.get(k);
                                    return (
                                        <button key={k.id} className="dx-tile" style={{ background: scale(v, M.lo, M.hi, M.invert), color: scaleInk(v, M.lo, M.hi, M.invert) }} onClick={() => router.push(`/admin/dashboard/lop/${k.id}`)} title={`${k.name} · GVCN ${k.gvcn?.name || 'chưa có'}`}>
                                            <span className="nm">{k.name}{k.disc_pending > 0 && <em>{k.disc_pending}</em>}</span>
                                            <span className="vl">{M.fmt(v)}</span>
                                            <span className="gv">{k.gvcn?.name || 'Chưa có GVCN'}</span>
                                            <StackBar height={5} data={Object.entries(k.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }))} />
                                        </button>
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                    <div className="dx-map-key"><span>Thấp</span><i /><span>Cao</span>{M.invert && <span>(chỉ số càng thấp càng tốt — màu được đảo)</span>}<span style={{ marginLeft: 'auto' }}>Thanh dưới mỗi ô: tỷ lệ Giỏi · Khá · TB · Yếu</span></div>
                </Card>

                <Card title="Việc cần xử lý" sub={`${attention.length} nhóm công việc`} flush>
                    {attention.length === 0 ? <div className="dx-empty">Không có việc tồn đọng 🎉</div> : (
                        <ul className="dx-todo">{attention.map((a: any) => (
                            <li key={a.key}><Link href={a.href} className={a.level}><span className="bar" /><span><b>{a.title}</b><span className="d">{a.detail}</span></span><span className="c">{a.count}</span></Link></li>
                        ))}</ul>
                    )}
                </Card>
            </div>

            <div className="dx-grid dx-g-3">
                <Card title="Học lực toàn trường" sub={`Học kỳ ${meta?.semester}`} actions={<Link className="dx-btn ghost sm" href="/admin/dashboard/hoc-luc">Chi tiết</Link>}>
                    <div className="dx-flexrow"><Donut data={lvData} center={n1(kpi.avg, 2)} sub="điểm TB" size={150} thick={20} /><Legend data={lvData} /></div>
                </Card>
                <Card title="Hạnh kiểm" sub="Theo học kỳ đang xem">
                    <div className="dx-flexrow"><Donut data={Object.entries(conduct).map(([label, value]) => ({ label, value: value as number, color: CONDUCT_COLOR[label] }))} center={pc(((conduct['Tốt'] + conduct['Khá']) / kpi.students) * 100, 0)} sub="Tốt + Khá" size={150} thick={20} /><Legend data={Object.entries(conduct).map(([label, value]) => ({ label, value: value as number, color: CONDUCT_COLOR[label] }))} /></div>
                </Card>
                <Card title="Theo khối lớp" sub="Điểm trung bình và tỷ lệ Giỏi">
                    <Bars max={10} fmt={(v) => n1(v, 2)} items={grades.map((g: any) => ({ label: `Khối ${g.grade}`, sub: `${g.students} em · ${g.classes} lớp`, value: g.avg, color: 'var(--dx-violet)' }))} />
                    <div style={{ height: 10 }} />
                    {grades.map((g: any) => <div key={g.grade} style={{ marginBottom: 8 }}><div className="dx-muted" style={{ fontSize: 12, marginBottom: 3 }}>Khối {g.grade}</div><StackBar data={Object.entries(g.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }))} /></div>)}
                </Card>
            </div>

            <div className="dx-grid dx-g-21">
                <Card title="Chuyên cần theo ngày" sub={attendance.ref?.ref ? `${attendance.trend.length} ngày học gần nhất có dữ liệu, đến ${dmy(attendance.ref.ref)}` : 'Chưa có dữ liệu'} actions={<Link className="dx-btn ghost sm" href="/admin/dashboard/diem-danh">Chi tiết</Link>}>
                    <Line points={attendance.trend.map((t: any) => ({ x: t.date.slice(8, 10) + '/' + t.date.slice(5, 7), y: t.rate }))} min={80} max={100} color="var(--dx-teal)" unit="%" />
                </Card>
                <Card title="Lịch thi sắp tới" flush>
                    {examsShow.length === 0 ? <div className="dx-empty">Chưa có lịch thi.</div> : (
                        <table className="dx-tbl"><tbody>{examsShow.map((e: any, i: number) => <tr key={i}><td style={{ width: 84 }}><b>{dmy(e.exam_date)}</b><br /><small className="dx-muted">{String(e.start_time).slice(0, 5)}</small></td><td>{e.subject}<br /><small className="dx-muted">{e.period} · Khối {e.grade} · {e.duration_minutes}′</small></td></tr>)}</tbody></table>
                    )}
                </Card>
            </div>

            <div className="dx-grid dx-g-21">
                <Card title="Nhật ký hoạt động gần đây" sub="Trích từ nhật ký hệ thống thật" actions={<Link className="dx-btn ghost sm" href="/admin/logs">Xem tất cả</Link>} flush>
                    <ul className="dx-tl">{activity.map((a: any, i: number) => (
                        <li key={i} className={a.level}><time>{hm(a.time)}</time><div className="tx"><b>{a.actor}</b> {a.summary}<small>{a.role || 'Hệ thống'} · {a.module} · {ago(a.time)}</small></div></li>
                    ))}</ul>
                </Card>
                <Card title="Tài khoản">
                    <dl className="dx-kv">
                        <dt>Nhân viên · giáo viên</dt><dd>{kpi.staff_active}/{kpi.staff_accounts} hoạt động</dd>
                        <dt>Học sinh</dt><dd>{kpi.student_active}/{kpi.student_accounts} hoạt động</dd>
                        <dt>Đang bị khóa</dt><dd>{kpi.locked_accounts}</dd>
                        <dt>Cảnh báo chưa xử lý</dt><dd style={{ color: kpi.open_alerts ? 'var(--dx-coral)' : undefined }}>{kpi.open_alerts}</dd>
                    </dl>
                    <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                        <Link className="dx-btn ghost sm" href="/admin/users">Quản lý tài khoản</Link><Link className="dx-btn ghost sm" href="/admin/dashboard/canh-bao">Bảo mật</Link>
                    </div>
                </Card>
            </div>

            <Card title="Lối tắt" sub="Các chức năng quản trị khác của nhà trường">
                <div className="dx-quick">
                    {[['/admin/users', 'Tài khoản', 'Tạo, khóa, phân quyền'], ['/admin/classes', 'Lớp học', 'Quản lý lớp, sĩ số'], ['/admin/timetable', 'Thời khóa biểu', 'Xếp lịch lớp / GV'], ['/admin/exams', 'Lịch thi', 'Giữa kỳ, cuối kỳ'], ['/admin/grades', 'Điểm số', 'Tổng hợp theo TT22'],
                        ['/admin/attendance', 'Điểm danh', 'Chuyên cần toàn trường'], ['/accountant/dashboard', 'Học phí', 'Thu chi, công nợ'], ['/admin/reports', 'Báo cáo', 'Thống kê học lực'], ['/admin/backup', 'Sao lưu', 'Sao lưu & phục hồi'], ['/admin/logs', 'Nhật ký', 'Mọi thao tác hệ thống']].map(([h, t, d]) => <Link key={h} href={h}><b>{t}</b><span>{d}</span></Link>)}
                </div>
            </Card>
        </>
    );
}