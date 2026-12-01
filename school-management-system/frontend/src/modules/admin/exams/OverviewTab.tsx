'use client';

import { useEffect, useState } from 'react';
import { adminExams } from '@/services/adminExams';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Badge, Bar, Empty, Kpi, Spinner } from './ui';
import { STATUS, TEST_STATUS, dm, errMsg, hm, weekday } from './lib';
import type { ExCtx } from './types';

const SC: Record<string, string> = { draft: '#d97706', published: '#1d74d6', ongoing: '#16a34a', closed: '#94a3b8' };

export default function OverviewTab({ ctx }: { ctx: ExCtx }) {
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');

    useEffect(() => {
        setErr('');
        adminExams.overview(ctx.year).then(setD).catch((e) => setErr(errMsg(e)));
    }, [ctx.year, ctx.tick]);

    if (err) return <div className="ex-card"><Empty icon="alert" title="Không tải được tổng quan" text={err} /></div>;
    if (!d) return <Spinner />;

    const k = d.kpi;
    const totalP = Math.max(1, k.periods);
    const t = d.tests;
    const testTotal = (t.draft || 0) + (t.scheduled || 0) + (t.grading || 0) + (t.done || 0);

    return (
        <div className="ex-fadein" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="ex-kpis">
                <Kpi tone="indigo" icon="layers" label="Kỳ thi trong năm" value={k.periods} hint={`${d.by_status.ongoing} đang diễn ra · ${d.by_status.published} đã công bố`} />
                <Kpi tone="cyan" icon="calendar" label="Lịch thi (môn × khối)" value={k.schedules} hint={`${k.next7} môn trong 7 ngày tới`} />
                <Kpi tone={k.coverage === null ? 'violet' : k.coverage >= 90 ? 'green' : 'amber'} icon="door" label="Phân phòng & giám thị"
                     value={k.coverage === null ? '—' : `${k.coverage}%`} hint={k.need ? `${k.done}/${k.need} phòng đã đủ giám thị` : 'Chưa có lịch cần phân công'} />
                <Kpi tone={k.conflicts ? 'red' : 'green'} icon={k.conflicts ? 'alert' : 'check'} label="Xung đột & cảnh báo" value={k.conflicts} hint={k.conflicts ? 'Cần xử lý trước khi công bố' : 'Mọi thứ ổn'} />
                <Kpi tone="violet" icon="users" label="Lớp đã có GVCN" value={k.homeroom_classes} hint="Đồng bộ lịch thi tới GVCN" />
            </div>

            <div className="ex-cols">
                <div className="ex-card">
                    <div className="ex-card-h"><h3>Sắp diễn ra</h3><button className="ex-btn sm" onClick={() => ctx.go('calendar')}><Icon name="calendar" size={15} />Lịch tổng hợp</button></div>
                    {d.upcoming.length === 0 ? (
                        <Empty title="Chưa có môn thi sắp tới" text="Tạo kỳ thi mới hoặc thêm lịch thi cho kỳ thi hiện có để bắt đầu."
                               action={<button className="ex-btn pri" onClick={() => ctx.go('periods')}><Icon name="plus" size={15} />Tạo kỳ thi</button>} />
                    ) : (
                        <div className="ex-list">
                            {d.upcoming.map((x: any) => (
                                <div className="ex-row" key={x.id}>
                                    <div className="ex-date"><b>{dm(x.exam_date).split('/')[0]}</b><span>Th {dm(x.exam_date).split('/')[1]}</span></div>
                                    <div className="ex-row-m"><b>{x.subject} · Khối {x.grade}</b><small>{weekday(x.exam_date)} · {hm(x.start_time)} · {x.duration_minutes} phút · {x.exam_format} — {x.period_name}</small></div>
                                    <Badge tone={STATUS[x.status]?.tone || 'slate'}>{STATUS[x.status]?.label || x.status}</Badge>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <div className="ex-card">
                        <div className="ex-card-h"><h3>Trạng thái kỳ thi</h3><small>{k.periods} kỳ</small></div>
                        <div className="ex-stack">{Object.entries(d.by_status as Record<string, number>).map(([s, n]) => n > 0 && <i key={s} style={{ width: `${(n * 100) / totalP}%`, background: SC[s] }} />)}</div>
                        <div className="ex-legend">{Object.entries(STATUS).map(([s, v]) => <span key={s}><i className="ex-dot" style={{ background: SC[s] }} /><b>{d.by_status[s] || 0}</b> {v.label}</span>)}</div>
                    </div>

                    <div className="ex-card">
                        <div className="ex-card-h"><h3>Kiểm tra của giáo viên</h3>{t.available && <button className="ex-btn sm" onClick={() => ctx.go('tests')}>Xem chi tiết</button>}</div>
                        {!t.available ? (
                            <div className="ex-note"><Icon name="info" size={18} /><span>Bảng bài kiểm tra giáo viên (sm_tch_tests) chưa có trong CSDL này nên mục này tạm ẩn.</span></div>
                        ) : testTotal === 0 ? (
                            <p style={{ color: 'var(--ex-mut)' }}>Giáo viên chưa tạo bài kiểm tra nào trong năm học này.</p>
                        ) : (
                            <div className="ex-list">
                                {Object.entries(TEST_STATUS).map(([s, v]) => (
                                    <div key={s} style={{ display: 'grid', gridTemplateColumns: '100px 1fr 34px', alignItems: 'center', gap: 10 }}>
                                        <Badge tone={v.tone}>{v.label}</Badge><Bar value={((t[s] || 0) * 100) / testTotal} tone={s === 'done' ? 'green' : s === 'grading' ? 'amber' : 'indigo'} /><b>{t[s] || 0}</b>
                                    </div>
                                ))}
                                <small style={{ color: 'var(--ex-mut)' }}>{t.next7} bài kiểm tra trong 7 ngày tới</small>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="ex-card">
                <div className="ex-card-h"><h3>Tiến độ phân công theo kỳ thi</h3><small>Số phòng đã đủ phòng + 2 giám thị</small></div>
                {d.periods.length === 0 ? <p style={{ color: 'var(--ex-mut)' }}>Năm học này chưa có kỳ thi.</p> : (
                    <div className="ex-list">
                        {d.periods.map((p: any) => (
                            <div className="ex-row" key={p.id}>
                                <div className="ex-row-m"><b>{p.name}</b><small>{dm(p.start_date)} → {dm(p.end_date)} · {p.schedule_count} lịch thi</small></div>
                                <div className="ex-prog" style={{ minWidth: 200 }}><Bar value={p.coverage} tone={p.coverage >= 90 ? 'green' : p.coverage > 0 ? 'amber' : 'red'} /><span>{p.done}/{p.need}</span></div>
                                <Badge tone={STATUS[p.status]?.tone || 'slate'}>{STATUS[p.status]?.label}</Badge>
                                <button className="ex-btn sm" onClick={() => { ctx.setPeriodId(p.id); ctx.go('assign'); }}>Phân công</button>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}