'use client';

import { useEffect, useState } from 'react';
import type { Meeting, Options, Stats } from '../_lib/types';
import { countdown, dmy, durText, hm, mins, P, tc, where } from '../_lib/util';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';
import { MeetingRow } from './ListView';

interface Props {
    stats: Stats | null; today: Meeting[]; upcoming: Meeting[]; needs: Meeting[]; opts: Options | null; loading: boolean;
    onOpen: (id: number) => void; onCreate: () => void; onQuick: (v: string) => void; onActions: () => void;
}

const Kpi = ({ icon, label, value, sub, tone, onClick }: { icon: string; label: string; value: string | number; sub?: string; tone: string; onClick?: () => void }) => (
    <button className={`mt-kpi ${tone}`} onClick={onClick}><span className="mt-kpi-ic"><Icon n={icon} s={20} /></span><div><small>{label}</small><b>{value}</b>{sub && <em>{sub}</em>}</div></button>
);

export default function Dashboard({ stats, today, upcoming, needs, opts, loading, onOpen, onCreate, onQuick, onActions }: Props) {
    const [now, setNow] = useState(new Date());
    useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);

    if (!stats) return <Skel rows={4} h={110} />;
    const next = stats.next;
    const cd = next ? countdown(next, now) : null;
    const typeTotal = Object.values(stats.by_type).reduce((a, b) => a + Number(b), 0) || 1;
    const maxTrend = Math.max(1, ...stats.trend.map((t) => t.count));

    return (
        <div className={`mt-dash${loading ? ' busy' : ''}`}>
            <div className="mt-kpis">
                <Kpi icon="clock" label="Hôm nay" value={stats.today} sub={stats.ongoing ? `${stats.ongoing} đang diễn ra` : 'cuộc họp / công tác'} tone="indigo" onClick={() => onQuick('today')} />
                <Kpi icon="cal" label="Tuần này" value={stats.week} sub="cuộc họp" tone="sky" onClick={() => onQuick('week')} />
                <Kpi icon="bolt" label="7 ngày tới" value={stats.upcoming7} sub="sắp diễn ra" tone="teal" onClick={() => onQuick('upcoming')} />
                <Kpi icon="doc" label="Chờ viết biên bản" value={stats.minutes_missing} sub={stats.minutes_missing ? 'cần xử lý' : 'đã đầy đủ'} tone={stats.minutes_missing ? 'amber' : 'green'} onClick={() => onQuick('minutes_missing')} />
                <Kpi icon="task" label="Nhiệm vụ sau họp" value={stats.actions_open} sub={stats.actions_overdue ? `${stats.actions_overdue} quá hạn` : 'không quá hạn'} tone={stats.actions_overdue ? 'rose' : 'violet'} onClick={onActions} />
                <Kpi icon="users" label="Tỷ lệ tham dự (90 ngày)" value={stats.attendance_rate === null ? '—' : `${stats.attendance_rate}%`} sub="trên các cuộc đã điểm danh" tone="green" />
            </div>

            <div className="mt-dash-grid">
                <div className="mt-col">
                    {next ? (
                        <button className="mt-next" style={{ ['--c' as string]: tc(next.type) }} onClick={() => onOpen(next.id)}>
                            <div className="mt-next-top"><Badge tone={cd?.tone}>{cd?.text}</Badge><span>Cuộc họp tiếp theo</span></div>
                            <h3>{next.title}</h3>
                            <div className="mt-next-meta">
                                <span><Icon n="clock" s={15} />{hm(next.starts_at)} – {hm(next.ends_at)} · {dmy(next.starts_at)} ({durText(mins(next.starts_at, next.ends_at))})</span>
                                <span><Icon n={next.mode === 'online' ? 'video' : 'pin'} s={15} />{where(next)}</span>
                                <span><Icon n="users" s={15} />{next.attendee_count} người dự{next.attendee_count > 0 && ` · ${next.accepted_count} xác nhận`}</span>
                            </div>
                            {next.chair_name && <div className="mt-next-chair"><Avatar name={next.chair_name} size={26} />Chủ trì: <b>{next.chair_name}</b></div>}
                        </button>
                    ) : (
                        <div className="mt-card"><Empty icon="cal" title="Không có cuộc họp sắp tới" text="Lịch đang trống – hãy tạo cuộc họp mới." action={<button className="mt-btn" onClick={onCreate}><Icon n="plus" s={16} />Tạo cuộc họp</button>} /></div>
                    )}

                    <section className="mt-card">
                        <h4 className="mt-h"><span><Icon n="clock" s={17} />Lịch hôm nay</span><small>{today.length} cuộc</small></h4>
                        {today.length ? today.map((m) => <MeetingRow key={m.id} m={m} opts={opts} onOpen={onOpen} />) : <Empty icon="sparkle" title="Hôm nay không có lịch họp" text="Một ngày thoải mái để xử lý công việc tồn đọng." />}
                    </section>

                    <section className="mt-card">
                        <h4 className="mt-h"><span><Icon n="bolt" s={17} />Sắp diễn ra</span><button className="mt-link" onClick={() => onQuick('upcoming')}>Xem tất cả</button></h4>
                        {upcoming.length ? upcoming.map((m) => <MeetingRow key={m.id} m={m} opts={opts} onOpen={onOpen} />) : <Empty title="Chưa có lịch sắp tới" />}
                    </section>
                </div>

                <div className="mt-col">
                    <section className="mt-card">
                        <h4 className="mt-h"><span><Icon n="alert" s={17} />Cần xử lý</span></h4>
                        {needs.length === 0 && stats.actions_overdue === 0 ? <Empty icon="check" title="Không có việc tồn đọng" text="Biên bản và nhiệm vụ đều đã cập nhật." /> : (
                            <div className="mt-todo">
                                {stats.actions_overdue > 0 && <button onClick={onActions}><Badge tone="err">Quá hạn</Badge><span>{stats.actions_overdue} nhiệm vụ sau họp đã quá hạn</span><Icon n="chevR" s={15} /></button>}
                                {needs.map((m) => <button key={m.id} onClick={() => onOpen(m.id)}><Badge tone="warn">Biên bản</Badge><span>{m.title}<small>{dmy(m.starts_at)}</small></span><Icon n="chevR" s={15} /></button>)}
                            </div>
                        )}
                    </section>

                    <section className="mt-card">
                        <h4 className="mt-h"><span><Icon n="chart" s={17} />Theo loại (tháng này)</span></h4>
                        {Object.keys(stats.by_type).length === 0 ? <Empty title="Chưa có dữ liệu" /> : (
                            <div className="mt-bars">
                                {Object.entries(stats.by_type).sort((a, b) => Number(b[1]) - Number(a[1])).map(([k, v]) => (
                                    <div key={k}><span>{opts?.types[k] ?? k}</span><i><u style={{ width: `${(Number(v) / typeTotal) * 100}%`, background: tc(k) }} /></i><b>{v}</b></div>
                                ))}
                            </div>
                        )}
                    </section>

                    <section className="mt-card">
                        <h4 className="mt-h"><span><Icon n="chart" s={17} />Xu hướng 6 tháng</span></h4>
                        <svg viewBox="0 0 300 120" className="mt-trend" role="img" aria-label="Số cuộc họp theo tháng">
                            {stats.trend.map((t, i) => {
                                const h = (t.count / maxTrend) * 80;
                                return (
                                    <g key={i} transform={`translate(${i * 50 + 12},0)`}>
                                        <rect x="0" y={95 - h} width="26" height={Math.max(h, 2)} rx="6" fill={i === stats.trend.length - 1 ? 'url(#mtg)' : '#bae6fd'} />
                                        <text x="13" y={88 - h} textAnchor="middle" fontSize="11" fontWeight="700" fill="#334155">{t.count}</text>
                                        <text x="13" y="112" textAnchor="middle" fontSize="10.5" fill="#64748b">{t.label}</text>
                                    </g>
                                );
                            })}
                            <defs><linearGradient id="mtg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0ea5e9" /><stop offset="1" stopColor="#0284c7" /></linearGradient></defs>
                        </svg>
                    </section>

                    <section className="mt-card">
                        <h4 className="mt-h"><span><Icon n="history" s={17} />Hoạt động gần đây</span></h4>
                        {stats.recent.length ? (
                            <ul className="mt-feed">
                                {stats.recent.map((a) => (
                                    <li key={a.id}><Avatar name={a.user_name || 'HT'} size={26} /><div><span>{a.message}</span><small>{a.title} · {a.user_name} · {dmy(P(a.created_at.replace(' ', 'T')))} {hm(P(a.created_at.replace(' ', 'T')))}</small></div></li>
                                ))}
                            </ul>
                        ) : <Empty title="Chưa có hoạt động" />}
                    </section>
                </div>
            </div>
        </div>
    );
}