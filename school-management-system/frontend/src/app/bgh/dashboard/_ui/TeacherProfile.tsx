'use client';

import React, { useState } from 'react';
import { useDx, n1, dmy, RATING, PLAN_STATUS } from '../_lib/api';
import { useDash } from '../_lib/ctx';
import { Card, Empty, ErrorBox, Initials, PageSkeleton, Pill, Tabs } from './kit';

export function TeacherProfile({ id }: { id: number }) {
    const { q, openStudent } = useDash();
    const { data, error, loading, reload } = useDx<any>(`teachers/${id}`, q);
    const [tab, setTab] = useState<'day' | 'giaoan' | 'dugio'>('day');
    if (loading && !data) return <PageSkeleton rows={1} />;
    if (error || !data) return <ErrorBox msg={error || ''} retry={reload} />;
    const t = data.teacher, h = data.homeroom;
    return (
        <div>
            <div className="dx-prof-h">
                <Initials name={t.full_name} />
                <div><h2>{t.full_name}</h2><p>{t.code} · {t.subject || 'Giáo viên'} · {t.position || 'Giáo viên'}</p>{h && <div style={{ marginTop: 6 }}><Pill tone="info">GVCN lớp {h.name}</Pill></div>}</div>
                <div className="dx-prof-k">
                    <div><small>Số tiết / tuần</small><b>{data.periods}</b></div><div><small>Lớp giảng dạy</small><b>{new Set(data.assignments.map((a: any) => a.class_id)).size}</b></div>
                    <div><small>Giáo án</small><b>{data.plans.length}</b></div><div><small>Lần dự giờ</small><b>{data.observations.length}</b></div>
                </div>
            </div>
            <div style={{ marginBottom: 12 }}><Tabs value={tab} onChange={setTab} items={[{ id: 'day', label: 'Phân công giảng dạy' }, { id: 'giaoan', label: 'Giáo án' }, { id: 'dugio', label: 'Dự giờ' }]} /></div>
            {tab === 'day' && (
                <Card title="Lớp và môn đang dạy" sub="Điểm trung bình học kỳ đang xem của từng lớp" flush>
                    <table className="dx-tbl"><thead><tr><th>Lớp</th><th>Môn</th><th className="r">Tiết/tuần</th><th className="r">Điểm TB</th><th className="r">Dưới TB</th></tr></thead>
                        <tbody>{data.assignments.map((a: any) => <tr key={a.id}><td><b>{a.class_name}</b></td><td>{a.subject}</td><td className="r">{a.periods}</td><td className="r"><b>{n1(a.avg, 2)}</b></td><td className="r">{a.low ? <Pill tone="warn">{a.low}/{a.students}</Pill> : '—'}</td></tr>)}</tbody></table>
                    {h && <div style={{ padding: '10px 18px 14px' }} className="dx-muted">Chủ nhiệm lớp <b>{h.class?.name ?? h.name}</b>: điểm TB {n1(h.avg, 2)} · chuyên cần {h.att_rate ?? '—'}% · {h.at_risk} học sinh cần hỗ trợ.</div>}
                </Card>
            )}
            {tab === 'giaoan' && (
                <Card title="Giáo án gần đây" flush>{data.plans.length === 0 ? <Empty>Giáo viên chưa nộp giáo án.</Empty> : <table className="dx-tbl"><tbody>{data.plans.map((p: any) => <tr key={p.id}><td><b>{p.title}</b><br /><small className="dx-muted">Khối {p.grade} · tuần {p.week_no}</small></td><td><Pill tone={PLAN_STATUS[p.status]?.[1] as any}>{PLAN_STATUS[p.status]?.[0] || p.status}</Pill></td><td className="dx-muted">{p.review_note || ''}</td></tr>)}</tbody></table>}</Card>
            )}
            {tab === 'dugio' && (
                <Card title="Kết quả dự giờ" flush>{data.observations.length === 0 ? <Empty>Chưa được dự giờ.</Empty> : data.observations.map((o: any) => (
                    <div key={o.code} style={{ padding: '12px 18px', borderBottom: '1px solid var(--dx-line)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{o.topic}</b><span><b>{n1(o.total_score, 1)}</b>/100 <Pill tone={RATING[o.rating]?.[1]}>{RATING[o.rating]?.[0] || o.rating}</Pill></span></div>
                        <div className="dx-muted" style={{ fontSize: 12.5 }}>{dmy(o.observed_on)} · tiết {o.period} · {o.class_name} · {o.subject} · Người dự: {o.observer_name}</div>
                        {o.strengths && <p style={{ fontSize: 13, marginTop: 6 }}><b>Ưu điểm:</b> {o.strengths}</p>}{o.weaknesses && <p style={{ fontSize: 13 }}><b>Cần cải thiện:</b> {o.weaknesses}</p>}
                    </div>))}</Card>
            )}
        </div>
    );
}