'use client';

import { useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { ACTION_LABEL, Meta, Overview, Status, STATUS_LABEL } from '../_lib/types';
import { Btn, Empty, fmtDate, ago, Icon, Skeleton, StatusBadge, subjHue } from './ui';

export default function Dashboard({ meta, refreshKey, onOpen, onNew, goto }: { meta: Meta; refreshKey: number; onOpen: (id: number) => void; onNew: () => void; goto: (t: string) => void }) {
    const [d, setD] = useState<Overview | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { setErr(''); api.overview().then(setD).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tải được số liệu.')); }, [refreshKey]);

    if (err) return <Empty icon="alert" title="Không tải được tổng quan" text={err} action={<Btn onClick={() => goto('overview')} icon="refresh">Thử lại</Btn>} />;
    if (!d) return <Skeleton rows={4} h={90} />;

    const pct = d.total ? Math.round((d.taught / d.total) * 100) : 0;
    const maxW = Math.max(1, ...d.by_week.map((w) => w.total));
    const st = (Object.keys(STATUS_LABEL) as Status[]);

    return (
        <div className="gn-dash">
            <section className="gn-stats">
                <div className="gn-stat"><span>Tổng giáo án</span><b>{d.total}</b><em>{d.starred} gắn sao</em></div>
                <div className="gn-stat"><span>Đã dạy</span><b>{d.taught}<small>/{d.total}</small></b><div className="gn-bar"><i style={{ width: `${pct}%` }} /></div></div>
                <div className="gn-stat"><span>Hoàn thiện trung bình</span><b>{d.avg_completeness}%</b><em>{d.avg_completeness >= 80 ? 'Rất tốt' : d.avg_completeness >= 60 ? 'Đạt yêu cầu nộp' : 'Cần bổ sung'}</em></div>
                <div className={`gn-stat ${d.overdue ? 'warn' : ''}`}><span>Quá hạn dạy mà chưa duyệt</span><b>{d.overdue}</b><em>{d.overdue ? 'Cần hoàn thiện sớm' : 'Không có giáo án trễ'}</em></div>
                {meta.is_head && <button className="gn-stat link" onClick={() => goto('review')}><span>Chờ bạn duyệt</span><b>{d.pending_review}</b><em>Mở hàng chờ duyệt <Icon n="chevR" s={13} /></em></button>}
            </section>

            {d.attention.length > 0 && (
                <section className="gn-panel warn">
                    <header><h3><Icon n="alert" s={18} />Cần chỉnh sửa theo góp ý ({d.attention.length})</h3></header>
                    <ul className="gn-rows">{d.attention.map((n) => (
                        <li key={n.id} onClick={() => onOpen(n.id)}><div><b>{n.title}</b><em>{n.review_note || 'Tổ trưởng yêu cầu chỉnh sửa'}</em></div><Icon n="chevR" s={16} /></li>
                    ))}</ul>
                </section>
            )}

            <div className="gn-cols">
                <section className="gn-panel">
                    <header><h3><Icon n="chart" s={18} />Tiến độ soạn theo tuần – Học kỳ {d.current.semester}</h3><Btn size="sm" onClick={() => goto('week')}>Xem kế hoạch tuần</Btn></header>
                    {d.by_week.length === 0 ? <Empty icon="calendar" title="Chưa có giáo án trong học kỳ này" action={<Btn kind="primary" icon="plus" onClick={onNew}>Soạn giáo án đầu tiên</Btn>} /> : (
                        <div className="gn-weekbars">
                            {d.by_week.map((w) => (
                                <div key={w.week_no} className={`gn-wb ${w.week_no === d.current.week ? 'cur' : ''}`} title={`Tuần ${w.week_no}: ${w.total} giáo án, ${w.taught} đã dạy`}>
                                    <div className="col"><i className="all" style={{ height: `${(w.total / maxW) * 100}%` }}><i className="done" style={{ height: `${w.total ? (w.taught / w.total) * 100 : 0}%` }} /></i></div>
                                    <span>{w.week_no}</span>
                                </div>
                            ))}
                        </div>
                    )}
                    <div className="gn-legend"><span><i className="a" />Đã soạn</span><span><i className="b" />Đã dạy</span><span><i className="c" />Tuần hiện tại: {d.current.week}</span></div>
                </section>

                <section className="gn-panel">
                    <header><h3><Icon n="flag" s={18} />Theo trạng thái</h3></header>
                    <ul className="gn-stlist">{st.map((k) => (
                        <li key={k}><StatusBadge s={k} /><div className="gn-bar"><i className={`st-${k}`} style={{ width: `${d.total ? (d.by_status[k] / d.total) * 100 : 0}%` }} /></div><b>{d.by_status[k]}</b></li>
                    ))}</ul>
                    {d.by_subject.length > 1 && <>
                        <h4 className="gn-sub-h">Theo môn</h4>
                        <ul className="gn-stlist">{d.by_subject.map((s) => (
                            <li key={s.subject}><span className="gn-chip" style={{ ['--h' as string]: subjHue(s.subject) }}>{s.subject}</span><div className="gn-bar"><i style={{ width: `${(s.total / d.total) * 100}%` }} /></div><b>{s.total}</b></li>
                        ))}</ul>
                    </>}
                </section>
            </div>

            <div className="gn-cols">
                <section className="gn-panel">
                    <header><h3><Icon n="calendar" s={18} />Sắp dạy</h3></header>
                    {d.upcoming.length === 0 ? <Empty icon="calendar" title="Chưa có lịch dạy sắp tới" text="Đặt “Ngày dạy dự kiến” trong giáo án để xuất hiện tại đây." /> : (
                        <ul className="gn-rows">{d.upcoming.map((n) => (
                            <li key={n.id} onClick={() => onOpen(n.id)}><div><b>{n.title}</b><em>{fmtDate(n.planned_date)} · {n.subject} K{n.grade}</em></div><StatusBadge s={n.status} /></li>
                        ))}</ul>
                    )}
                </section>
                <section className="gn-panel">
                    <header><h3><Icon n="history" s={18} />Hoạt động gần đây</h3></header>
                    {d.activity.length === 0 ? <Empty icon="history" title="Chưa có hoạt động" /> : (
                        <ol className="gn-tl compact">{d.activity.map((e) => (
                            <li key={e.id} onClick={() => onOpen(e.note_id)} className={`ac-${e.action}`}><i /><div><p><b>{e.actor_name}</b> {ACTION_LABEL[e.action] ?? e.action}</p><em>{e.title}</em><time>{ago(e.created_at)}</time></div></li>
                        ))}</ol>
                    )}
                </section>
            </div>

            {d.recent.length > 0 && (
                <section className="gn-panel">
                    <header><h3><Icon n="clock" s={18} />Chỉnh sửa gần đây</h3><Btn size="sm" onClick={() => goto('mine')}>Tất cả giáo án</Btn></header>
                    <ul className="gn-rows">{d.recent.map((n) => (
                        <li key={n.id} onClick={() => onOpen(n.id)}><div><b>{n.title}</b><em>{n.subject} · Khối {n.grade} · Tuần {n.week_no} · {ago(n.updated_at)}</em></div><StatusBadge s={n.status} /></li>
                    ))}</ul>
                </section>
            )}
        </div>
    );
}