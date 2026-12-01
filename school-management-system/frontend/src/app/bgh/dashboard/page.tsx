'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useDx, n0, n1, pc, dmy, hm, ago, hours, LEVEL_COLOR, PRIORITY, RATING, PLAN_STATUS } from './_lib/api';
import { useDash } from './_lib/ctx';
import { Card, ErrorBox, Head, Kpi, PageSkeleton, Pill } from './_ui/kit';
import { Bars, Donut, Legend, Line, StackBar, scale, scaleInk } from './_ui/charts';

type Metric = 'avg' | 'att' | 'risk' | 'rw';
const METRICS: Record<Metric, { label: string; get: (k: any) => number | null; fmt: (v: number | null) => string; lo: number; hi: number; invert?: boolean }> = {
    avg: { label: 'Điểm TB', get: (k) => k.avg, fmt: (v) => n1(v, 2), lo: 6.6, hi: 7.9 },
    att: { label: 'Chuyên cần', get: (k) => k.att_rate, fmt: (v) => pc(v), lo: 90, hi: 98 },
    risk: { label: 'Cần hỗ trợ', get: (k) => k.at_risk, fmt: (v) => `${v} em`, lo: 0, hi: 4, invert: true },
    rw: { label: 'Thi đua', get: (k) => k.rw_points, fmt: (v) => `${n0(v)} đ`, lo: 40, hi: 110 },
};
const ACT: Record<string, string> = { create: 'tạo yêu cầu', approve: 'đã duyệt', reject: 'đã từ chối', return: 'đã trả lại', comment: 'ghi chú', forward: 'chuyển cấp trên', sync: 'đồng bộ' };

export default function BghOverview() {
    const { q, openTeacher } = useDash(); const router = useRouter();
    const { data, error, loading, reload, updated, meta } = useDx<any>('overview', q, { every: 120000 });
    const [metric, setMetric] = useState<Metric>('avg');
    if (loading && !data) return <PageSkeleton rows={3} />;
    if (error || !data) return <ErrorBox msg={error || 'Không có dữ liệu'} retry={reload} />;
    const { kpi, classes, levels, attendance, attention, approvals, lesson_plans, observations, plans, tasks_soon, activity, extra } = data;
    const M = METRICS[metric];
    const lv = Object.entries(levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }));
    const rate = Object.entries(observations.rating).map(([k, v]) => ({ label: RATING[k]?.[0] || k, value: v as number, color: ({ excellent: '#0e9f8e', good: '#2f6fe4', pass: '#e0a100', fail: '#d6403a' } as any)[k] }));
    const headline = kpi.approvals_overdue > 0 ? `${kpi.approvals_overdue} yêu cầu đã quá hạn xử lý cần quyết định ngay` : kpi.approvals > 0 ? `${kpi.approvals} yêu cầu đang chờ phê duyệt` : 'Không có yêu cầu nào đang chờ — mọi việc đã được xử lý';

    return (
        <>
            <Head title="Bảng điều hành Ban giám hiệu" desc={`Năm học ${meta?.year_label || ''} · Học kỳ ${meta?.semester || ''} · Số liệu trực tiếp từ cơ sở dữ liệu nhà trường`}
                  right={<><span className="dx-fresh"><i />Cập nhật {updated ? updated.toLocaleTimeString('vi-VN') : ''}</span><button className="dx-btn ghost" onClick={reload}>Làm mới</button></>} />

            <div className="dx-hero">
                <div className="dx-brief">
                    <p>Việc ưu tiên hôm nay</p>
                    <h2>{headline}</h2>
                    <div className="big">
                        <div><b>{kpi.approvals}</b><span>chờ phê duyệt</span></div>
                        <div><b>{kpi.plans_pending}</b><span>giáo án chờ duyệt</span></div>
                        <div><b>{extra.discipline}</b><span>vi phạm chờ duyệt</span></div>
                        <div><b>{kpi.at_risk}</b><span>học sinh cần hỗ trợ</span></div>
                    </div>
                    <div className="acts">
                        <Link className="pri" href="/bgh/dashboard/phe-duyet">Duyệt ngay →</Link><Link href="/bgh/dashboard/chuyen-mon">Giáo án & kế hoạch</Link><Link href="/bgh/notices/soan">Gửi thông báo</Link><Link href="/bgh/reports">Báo cáo thống kê</Link>
                    </div>
                </div>
                <Card title="Hàng đợi phê duyệt" sub="Sắp theo mức ưu tiên và hạn xử lý" actions={<Link className="dx-btn ghost sm" href="/bgh/dashboard/phe-duyet">Xem tất cả</Link>} flush>
                    {approvals.queue.length === 0 ? <div className="dx-empty">Không có yêu cầu nào chờ.</div> : (
                        <table className="dx-tbl"><tbody>{approvals.queue.map((a: any) => (
                            <tr key={a.id} className="click" onClick={() => router.push(`/bgh/dashboard/phe-duyet?id=${a.id}`)}>
                                <td><b>{a.title}</b><br /><small className="dx-muted">{a.type_name} · {a.requester_name}{a.requester_info ? ` · ${a.requester_info}` : ''}</small></td>
                                <td style={{ whiteSpace: 'nowrap' }}><span className={`dx-sla ${a.sla.state}`}>{a.sla.state === 'ok' ? hours(a.sla.hours) : a.sla.state === 'soon' ? `sắp hết · ${hours(a.sla.hours)}` : hours(a.sla.hours)}</span></td>
                                <td><Pill tone={PRIORITY[a.priority]?.[1] as any}>{PRIORITY[a.priority]?.[0] || a.priority}</Pill></td></tr>))}</tbody></table>
                    )}
                </Card>
            </div>

            <div className="dx-kpis">
                <Kpi label="Học sinh" value={n0(kpi.students)} note={`${kpi.classes} lớp · ${kpi.homeroom} GVCN`} />
                <Kpi label="Giáo viên" value={n0(kpi.teachers)} note="Đang giảng dạy" />
                <Kpi label="Điểm trung bình" value={n1(kpi.avg, 2)} note={`${pc(kpi.pass_rate)} đạt từ TB trở lên`} />
                <Kpi label="Chuyên cần" value={pc(kpi.att_rate)} note={`${attendance.trend.length} ngày học gần nhất`} tone={kpi.att_rate >= 95 ? 'ok' : 'warn'} />
                <Kpi label="Giáo án đã duyệt" value={`${kpi.plans_approved}/${kpi.plans_total}`} note={`${kpi.plans_pending} chờ Ban giám hiệu`} tone={kpi.plans_pending ? 'warn' : 'ok'} />
                <Kpi label="Điểm dự giờ TB" value={kpi.obs_avg ?? '—'} unit="/100" note={`${kpi.obs} tiết đã dự giờ`} />
            </div>

            <div className="dx-grid dx-g-21">
                <Card title="Bản đồ 18 lớp" sub="Bấm vào lớp để xem từng học sinh và giáo viên chủ nhiệm"
                      actions={<div className="dx-map-h">{(Object.keys(METRICS) as Metric[]).map((m) => <button key={m} className={`dx-chip ${metric === m ? 'on' : ''}`} onClick={() => setMetric(m)}>{METRICS[m].label}</button>)}</div>}>
                    <div className="dx-map">{[10, 11, 12].map((g) => (
                        <div className="dx-map-row" key={g}><div className="dx-map-grade">{g}<small>Khối</small></div>
                            {classes.filter((k: any) => k.grade === g).map((k: any) => { const v = M.get(k); return (
                                <button key={k.id} className="dx-tile" style={{ background: scale(v, M.lo, M.hi, M.invert), color: scaleInk(v, M.lo, M.hi, M.invert) }} onClick={() => router.push(`/bgh/dashboard/lop/${k.id}`)} title={`${k.name} · GVCN ${k.gvcn?.name || 'chưa có'}`}>
                                    <span className="nm">{k.name}</span><span className="vl">{M.fmt(v)}</span><span className="gv">{k.gvcn?.name || 'Chưa có GVCN'}</span>
                                    <StackBar height={5} data={Object.entries(k.levels).map(([label, value]) => ({ label, value: value as number, color: LEVEL_COLOR[label] }))} /></button>); })}</div>))}</div>
                    <div className="dx-map-key"><span>Thấp</span><i /><span>Cao</span>{M.invert && <span>(chỉ số càng thấp càng tốt — màu được đảo)</span>}</div>
                </Card>
                <Card title="Việc cần xử lý" sub={`${attention.length} nhóm công việc`} flush>
                    {attention.length === 0 ? <div className="dx-empty">Không có việc tồn đọng 🎉</div> : <ul className="dx-todo">{attention.map((a: any) => <li key={a.key}><Link href={a.href} className={a.level}><span className="bar" /><span><b>{a.title}</b><span className="d">{a.detail}</span></span><span className="c">{a.count}</span></Link></li>)}</ul>}
                </Card>
            </div>

            <div className="dx-grid dx-g-3">
                <Card title="Học lực toàn trường" actions={<Link className="dx-btn ghost sm" href="/bgh/dashboard/hoc-luc">Chi tiết</Link>}><div className="dx-flexrow"><Donut data={lv} size={140} thick={18} center={n1(kpi.avg, 2)} sub="điểm TB" /><Legend data={lv} /></div></Card>
                <Card title="Chất lượng dự giờ" sub={`${observations.count} tiết · điểm TB ${observations.avg ?? '—'}/100`} actions={<Link className="dx-btn ghost sm" href="/bgh/dashboard/chuyen-mon">Chi tiết</Link>}><div className="dx-flexrow"><Donut data={rate} size={140} thick={18} center={observations.count} sub="tiết" /><Legend data={rate} /></div></Card>
                <Card title="Chuyên cần theo ngày" actions={<Link className="dx-btn ghost sm" href="/bgh/dashboard/diem-danh">Chi tiết</Link>}><Line height={150} points={attendance.trend.map((t: any) => ({ x: t.date.slice(8, 10) + '/' + t.date.slice(5, 7), y: t.rate }))} min={80} max={100} color="var(--dx-teal)" unit="%" /></Card>
            </div>

            <div className="dx-grid dx-g-2">
                <Card title="Kế hoạch của trường" sub="Tiến độ các kế hoạch đang thực hiện" actions={<Link className="dx-btn ghost sm" href="/bgh/plans">Quản lý kế hoạch</Link>} flush>
                    <table className="dx-tbl"><tbody>{plans.map((p: any) => (
                        <tr key={p.id}><td><b>{p.title}</b><br /><small className="dx-muted">{p.code} · {dmy(p.start_date)} – {dmy(p.end_date)}</small></td><td style={{ width: 130 }}><div className="dx-prog"><span style={{ width: `${p.progress}%` }} /></div><small className="dx-muted">{p.progress}%</small></td><td><Pill tone={PLAN_STATUS[p.status]?.[1] as any}>{PLAN_STATUS[p.status]?.[0] || p.status}</Pill></td></tr>))}</tbody></table>
                </Card>
                <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
                    <Card title="Giáo án chờ duyệt" sub={`${kpi.plans_pending} bản`} actions={<Link className="dx-btn ghost sm" href="/bgh/dashboard/chuyen-mon">Xem tất cả</Link>} flush>
                        {lesson_plans.pending.length === 0 ? <div className="dx-empty">Không có giáo án chờ.</div> : <table className="dx-tbl"><tbody>{lesson_plans.pending.map((l: any) => <tr key={l.id}><td><b>{l.title}</b><br /><small className="dx-muted">{l.teacher} · khối {l.grade}</small></td><td className="r dx-muted">{ago(l.submitted_at)}</td></tr>)}</tbody></table>}
                    </Card>
                    <Card title="Dự giờ sắp tới" flush>
                        {observations.upcoming.length === 0 ? <div className="dx-empty">Chưa có lịch dự giờ.</div> : <table className="dx-tbl"><tbody>{observations.upcoming.map((s: any) => <tr key={s.id}><td><b>{dmy(s.lesson_date)}</b> · tiết {s.period}</td><td>{s.teacher}<br /><small className="dx-muted">{s.class_name}</small></td></tr>)}</tbody></table>}
                    </Card>
                </div>
            </div>

            <div className="dx-grid dx-g-2">
                <Card title="Nhiệm vụ kế hoạch sắp đến hạn" sub="Trong 14 ngày tới" flush>
                    {tasks_soon.length === 0 ? <div className="dx-empty">Không có nhiệm vụ sắp đến hạn.</div> : <table className="dx-tbl"><tbody>{tasks_soon.map((t: any) => <tr key={t.id}><td><b>{t.title}</b><br /><small className="dx-muted">{t.plan}</small></td><td>{t.assignee_name || '—'}</td><td className="r">{dmy(t.due_date)}</td></tr>)}</tbody></table>}
                </Card>
                <Card title="Hoạt động phê duyệt gần đây" flush>
                    <ul className="dx-ev">{activity.map((a: any, i: number) => <li key={i}><span className={`bar ${a.action === 'reject' ? 'bad' : a.action === 'approve' ? 'ok' : ''}`} /><div><b>{a.actor_name || 'Hệ thống'} {ACT[a.action] || a.action}</b><span className="d">{a.title}{a.note ? ` — ${a.note}` : ''}</span></div><time>{ago(a.created_at)}</time></li>)}</ul>
                </Card>
            </div>
        </>
    );
}
