'use client';

import Link from 'next/link';
import React, { useState } from 'react';
import { useDx, n0, n1, dmy, ago, money, RATING, PLAN_STATUS } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Bars, Columns, Donut, Legend } from '../_ui/charts';
import { Card, Empty, ErrorBox, Head, Kpi, PageSkeleton, Pill, Tabs } from '../_ui/kit';

export default function Operations() {
    const { q, openTeacher } = useDash();
    const { data, error, loading, reload } = useDx<any>('operations', q);
    const [tab, setTab] = useState<'giaoan' | 'dugio' | 'kehoach' | 'thi'>('giaoan');
    const [st, setSt] = useState('');
    if (loading && !data) return <PageSkeleton rows={2} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const L = data.lesson_plans, O = data.observations; const lpc = L.counts || {};
    const rate = Object.entries(O.rating).map(([k, v]) => ({ label: RATING[k]?.[0] || k, value: v as number, color: ({ excellent: '#0e9f8e', good: '#2f6fe4', pass: '#e0a100', fail: '#d6403a' } as any)[k] }));
    const lps = (L.items as any[]).filter((x) => !st || x.status === st);
    const today = new Date().toISOString().slice(0, 10);
    return (
        <>
            <Head title="Chuyên môn & kế hoạch" desc="Theo dõi giáo án, dự giờ, kế hoạch của trường và lịch kiểm tra trong năm học."
                  right={<><Link className="dx-btn ghost" href="/bgh/lesson-plans">Duyệt giáo án</Link><Link className="dx-btn ghost" href="/bgh/evaluations">Dự giờ & Đánh giá</Link><Link className="dx-btn ghost" href="/bgh/plans">Kế hoạch</Link></>} />
            <div className="dx-kpis" style={{ gridTemplateColumns: 'repeat(5,1fr)' }}>
                <Kpi label="Giáo án" value={(L.items as any[]).length} note={`${lpc.approved || 0} đã duyệt`} /><Kpi label="Chờ duyệt" value={lpc.pending || 0} note="Cần Ban giám hiệu" tone={lpc.pending ? 'warn' : 'ok'} /><Kpi label="Cần sửa" value={lpc.revision || 0} note="Đã trả lại giáo viên" tone={lpc.revision ? 'warn' : 'ok'} />
                <Kpi label="Tiết dự giờ" value={Object.values(O.rating).reduce((a: number, b: any) => a + Number(b), 0) as number} note={`${O.rating.fail || 0} chưa đạt`} tone={O.rating.fail ? 'warn' : 'ok'} /><Kpi label="Kế hoạch" value={(data.plans as any[]).length} note={`${(data.plans as any[]).filter((p) => p.status === 'running').length} đang chạy`} />
            </div>
            <div style={{ marginBottom: 14 }}><Tabs value={tab} onChange={setTab} items={[{ id: 'giaoan', label: 'Giáo án', badge: lpc.pending || undefined }, { id: 'dugio', label: 'Dự giờ' }, { id: 'kehoach', label: 'Kế hoạch & nhiệm vụ' }, { id: 'thi', label: 'Lịch kiểm tra' }]} /></div>

            {tab === 'giaoan' && (
                <div className="dx-grid dx-g-21">
                    <Card title="Danh sách giáo án" actions={<select className="dx-sel" value={st} onChange={(e) => setSt(e.target.value)}><option value="">Mọi trạng thái</option><option value="pending">Chờ duyệt</option><option value="revision">Cần sửa</option><option value="approved">Đã duyệt</option></select>} flush>
                        {lps.length === 0 ? <Empty>Không có giáo án.</Empty> : <div className="dx-tbl-wrap"><table className="dx-tbl"><thead><tr><th>Giáo án</th><th>Giáo viên</th><th>Môn</th><th>Trạng thái</th><th>Nộp</th></tr></thead><tbody>{lps.map((l) => (
                            <tr key={l.id} className="click" onClick={() => openTeacher(l.teacher_id)}><td><b>{l.title}</b><br /><small className="dx-muted">Khối {l.grade} · tuần {l.week_no}</small></td><td>{l.teacher}</td><td>{l.subject}</td><td><Pill tone={PLAN_STATUS[l.status]?.[1] as any}>{PLAN_STATUS[l.status]?.[0] || l.status}</Pill></td><td className="dx-muted">{ago(l.submitted_at)}</td></tr>))}</tbody></table></div>}
                    </Card>
                    <Card title="Theo môn học" sub="Số giáo án và mức duyệt"><Bars items={L.by_subject.map((s: any) => ({ label: s.name || '—', sub: `${s.ok} duyệt · ${s.pend} chờ · ${s.rev} sửa`, value: Number(s.n) }))} fmt={(v) => String(v)} /></Card>
                </div>
            )}

            {tab === 'dugio' && (
                <>
                    <div className="dx-grid dx-g-3">
                        <Card title="Xếp loại dự giờ"><div className="dx-flexrow"><Donut data={rate} size={130} thick={16} /><Legend data={rate} /></div></Card>
                        <Card title="Dự giờ theo tháng"><Columns height={130} items={O.monthly.map((m: any) => ({ label: m.m.slice(5), value: Number(m.n), color: 'var(--dx-azure)' }))} /></Card>
                        <Card title="Điểm trung bình theo tháng"><Columns height={130} fmt={(v) => v.toFixed(1)} items={O.monthly.map((m: any) => ({ label: m.m.slice(5), value: Number(m.avg), color: 'var(--dx-teal)' }))} /></Card>
                    </div>
                    <div className="dx-grid dx-g-2">
                        <Card title="Lịch dự giờ" flush>{O.sessions.length === 0 ? <Empty>Chưa có lịch.</Empty> : <table className="dx-tbl"><tbody>{O.sessions.map((s: any) => <tr key={s.id}><td><b>{dmy(s.lesson_date)}</b> · tiết {s.period}</td><td>{s.teacher}<br /><small className="dx-muted">{s.class_name} · {s.room || ''}</small></td><td><Pill tone={s.status === 'completed' ? 'ok' : 'info'}>{s.status === 'completed' ? 'Đã dự' : 'Đã lên lịch'}</Pill></td></tr>)}</tbody></table>}</Card>
                        <Card title="Tiết chưa đạt cần theo dõi" flush>{O.low.length === 0 ? <Empty>Không có.</Empty> : <table className="dx-tbl"><tbody>{O.low.map((o: any) => <tr key={o.code} className="click" onClick={() => openTeacher(o.teacher_id)}><td><b>{o.teacher}</b><br /><small className="dx-muted">{o.subject} · {dmy(o.observed_on)}</small></td><td>{o.topic}</td><td className="r"><Pill tone="bad">{n1(o.total_score, 1)}</Pill></td></tr>)}</tbody></table>}</Card>
                    </div>
                </>
            )}

            {tab === 'kehoach' && (
                <div className="dx-grid dx-g-2">
                    <Card title="Kế hoạch của trường" flush><table className="dx-tbl"><tbody>{(data.plans as any[]).map((p) => <tr key={p.id}><td><b>{p.title}</b><br /><small className="dx-muted">{p.code} · {p.owner_name || '—'} · {dmy(p.start_date)} – {dmy(p.end_date)}</small></td><td style={{ width: 120 }}><div className="dx-prog"><span style={{ width: `${p.progress}%` }} /></div><small className="dx-muted">{p.progress}%{Number(p.budget) ? ` · ${money(p.spent)}/${money(p.budget)}` : ''}</small></td><td><Pill tone={PLAN_STATUS[p.status]?.[1] as any}>{PLAN_STATUS[p.status]?.[0] || p.status}</Pill></td></tr>)}</tbody></table></Card>
                    <Card title="Nhiệm vụ chưa hoàn thành" sub="Sắp theo hạn" flush>{data.tasks.length === 0 ? <Empty>Không còn nhiệm vụ.</Empty> : <table className="dx-tbl"><tbody>{data.tasks.map((t: any) => <tr key={t.id}><td><b>{t.title}</b><br /><small className="dx-muted">{t.plan}</small></td><td>{t.assignee_name || '—'}</td><td className="r">{t.late ? <Pill tone="bad">trễ {dmy(t.due_date)}</Pill> : dmy(t.due_date)}</td></tr>)}</tbody></table>}</Card>
                </div>
            )}

            {tab === 'thi' && (
                <Card title="Các kỳ kiểm tra trong năm học" flush><table className="dx-tbl"><thead><tr><th>Kỳ</th><th>Khối</th><th>Bắt đầu</th><th>Kết thúc</th><th /></tr></thead><tbody>{data.exams.map((e: any, i: number) => <tr key={i}><td><b>{e.name}</b></td><td>{e.grade}</td><td>{dmy(e.start_date)}</td><td>{dmy(e.end_date)}</td><td>{e.end_date < today ? <Pill tone="gray">Đã qua</Pill> : e.start_date <= today ? <Pill tone="warn">Đang diễn ra</Pill> : <Pill tone="info">Sắp tới</Pill>}</td></tr>)}</tbody></table></Card>
            )}
        </>
    );
}