'use client';

import { useEffect, useState } from 'react';
import { errMsg, trackApi } from '@/modules/homeroom/progress/service';
import type { OverviewData, ViewProps } from '@/modules/homeroom/progress/types';
import { LV, SEV, f1, signed } from '@/modules/homeroom/progress/util';
import { Empty, Icon, Skeleton } from '@/app/bgh/rewards/ui';
import { LineChart } from '../charts';
import { Kpi, LevelChip, Score } from '../parts';

const CONDUCT = ['Tốt', 'Khá', 'Đạt', 'Chưa đạt'];

export default function Overview({ classId, sem, rev, openStudent, go }: ViewProps) {
    const [d, setD] = useState<OverviewData | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => {
        setD(null); setErr('');
        trackApi.overview(classId, sem).then(setD).catch((e) => setErr(errMsg(e)));
    }, [classId, sem, rev]);

    if (err) return <div className="rw-err"><Icon n="alert" />{err}</div>;
    if (!d) return <div className="rw-stack"><Skeleton h={130} /><div className="rw-grid4"><Skeleton h={92} /><Skeleton h={92} /><Skeleton h={92} /><Skeleton h={92} /></div><Skeleton h={240} /></div>;

    const k = d.kpi;
    const goodPct = k.evaluated ? Math.round(((k.tot + k.kha) / k.evaluated) * 100) : 0;
    const delta = k.avg !== null && k.prev_avg !== null ? Math.round((k.avg - k.prev_avg) * 100) / 100 : null;
    const labels = d.trend.map((t) => t.label.replace(' 20', ' ’').replace(' –', '–'));

    return (
        <div className="rw-stack">
            <section className="pt-hero">
                <div><div className="big">{f1(k.avg, 2)}</div><div className="cap">Điểm trung bình lớp · {d.period}</div></div>
                <span className="ln" />
                <div>
                    <h2>Lớp {d.class.name} · {k.evaluated}/{k.students} học sinh có điểm</h2>
                    <p>{delta !== null ? <>So với học kỳ 1: <b style={{ color: delta >= 0 ? '#7ee0a6' : '#ffb3a8' }}>{signed(delta)}</b>. </> : null}
                        {k.grade_avg !== null && <>Khối {d.class.grade}: {f1(k.grade_avg, 2)} · </>}{k.school_avg !== null && <>Toàn trường: {f1(k.school_avg, 2)}</>}</p>
                </div>
                <div className="chips">
                    <div className="chip"><b>{d.ranking.in_grade}/{d.ranking.grade_total}</b><span>Hạng trong khối</span></div>
                    <div className="chip"><b>{d.ranking.in_school}/{d.ranking.school_total}</b><span>Hạng toàn trường</span></div>
                    <div className="chip"><b>{goodPct}%</b><span>Tốt + Khá</span></div>
                </div>
            </section>

            <section className="rw-grid4">
                <Kpi label="Cần quan tâm" value={k.alerts} tone={k.alerts_high ? 'bad' : undefined} note={`${k.alerts_high} em cần can thiệp ngay`} onClick={() => go('alerts')} accent />
                <Kpi label="Kế hoạch hỗ trợ đang mở" value={k.plans_open} note="chưa hoàn thành" onClick={() => go('alerts')} />
                <Kpi label="Học lực Tốt" value={k.tot} tone="good" note={`${k.evaluated ? Math.round((k.tot / k.evaluated) * 100) : 0}% của lớp`} />
                <Kpi label="Chưa đạt" value={k.chua} tone={k.chua ? 'bad' : 'good'} note={`${k.dat} em mức Đạt`} onClick={() => go('gradebook')} />
            </section>

            <section className="rw-cols">
                <div className="panel">
                    <div className="ph"><h3>Phân bố học lực</h3><span className="spacer" /><span className="muted">vạch đen = tỷ lệ toàn khối</span></div>
                    <div className="pb">
                        <div className="pt-dist">
                            {d.distribution.map((x) => (
                                <div className={`r ${LV[x.level].tone}`} key={x.level}>
                                    <span><b>{x.label}</b></span>
                                    <div className="t"><i style={{ width: `${x.pct}%` }} /><em style={{ left: `calc(${Math.min(99, x.grade_pct)}% - 1px)` }} title={`Khối: ${x.grade_pct}% · Trường: ${x.school_pct}%`} /></div>
                                    <span><b>{x.count}</b> · {x.pct}%</span>
                                </div>
                            ))}
                        </div>
                        <div className="pt-legend"><span><i style={{ background: 'var(--ink)' }} />Tỷ lệ của khối {d.class.grade}</span></div>
                    </div>
                </div>
                <div className="panel">
                    <div className="ph"><h3>Điểm trung bình qua các kỳ</h3></div>
                    <div className="pb">
                        {d.trend.length < 1 ? <Empty icon="info" text="Chưa có dữ liệu." /> : (
                            <>
                                <LineChart labels={labels} series={[{ name: 'Học sinh lớp này', color: '#1a63c0', points: d.trend.map((t) => t.avg) }, { name: 'Toàn trường', color: '#c48a1c', points: d.trend.map((t) => t.school_avg) }]} min={4} max={10} />
                                <div className="pt-legend"><span><i style={{ background: '#1a63c0' }} />Học sinh lớp này</span><span><i style={{ background: '#c48a1c' }} />Toàn trường</span></div>
                            </>
                        )}
                    </div>
                </div>
            </section>

            <section className="rw-cols">
                <div className="panel">
                    <div className="ph"><h3>Điểm TB từng môn: lớp so với khối</h3><span className="spacer" /><button className="btn ghost sm" onClick={() => go('subjects')}>Phân tích chi tiết</button></div>
                    <div className="pb">
                        {d.subjects.map((s) => (
                            <div className="pt-cmp" key={s.subject_id} title={`Lớp ${f1(s.avg, 2)} · Khối ${f1(s.grade_avg, 2)} · Trường ${f1(s.school_avg, 2)}`}>
                                <b>{s.name}</b>
                                <div className="t"><i style={{ width: `${s.avg * 10}%` }} />{s.grade_avg !== null && <em style={{ left: `calc(${s.grade_avg * 10}% - 1px)` }} />}</div>
                                <b style={{ textAlign: 'right' }}>{f1(s.avg, 2)}</b>
                            </div>
                        ))}
                        <div className="pt-legend"><span><i style={{ background: '#1a63c0' }} />Điểm TB lớp</span><span><i style={{ background: '#c48a1c' }} />Điểm TB khối</span></div>
                    </div>
                </div>
                <div className="panel">
                    <div className="ph"><h3>Học lực × hạnh kiểm</h3></div>
                    <div className="pb" style={{ overflow: 'auto' }}>
                        <table className="tbl">
                            <thead><tr><th>Học lực \ Hạnh kiểm</th>{CONDUCT.map((c) => <th key={c} className="num">{c}</th>)}</tr></thead>
                            <tbody>
                            {(['tot', 'kha', 'dat', 'chua'] as const).map((l) => (
                                <tr key={l}><td><LevelChip level={l} /></td>{CONDUCT.map((c) => <td key={c} className="num">{d.cross[l]?.[c] || '—'}</td>)}</tr>
                            ))}
                            </tbody>
                        </table>
                        <div className="hint" style={{ marginTop: 8 }}>Tổng hạnh kiểm: {CONDUCT.map((c) => `${c} ${d.conduct[c] ?? 0}`).join(' · ')}</div>
                    </div>
                </div>
            </section>

            <section className="rw-cols3">
                <div className="panel">
                    <div className="ph"><h3>Top 5 điểm cao nhất</h3></div>
                    {d.top.map((s, i) => (
                        <button className="mini" key={s.id} onClick={() => openStudent(s.id)}>
                            <span className={`rank-no${i < 3 ? ' r' + (i + 1) : ''}`}>{i + 1}</span><span className="n"><b>{s.full_name}</b></span><Score v={s.avg} d={2} /><LevelChip level={s.level} />
                        </button>
                    ))}
                </div>
                <div className="panel">
                    <div className="ph"><h3>{d.improved.length ? 'Tiến bộ nhất so với HK1' : 'Tiến bộ / sụt giảm'}</h3></div>
                    {!d.improved.length ? <Empty icon="info" text="Chọn Học kỳ 2 để so sánh với học kỳ 1." /> : (
                        <>
                            {d.improved.map((s) => <button className="mini" key={s.id} onClick={() => openStudent(s.id)}><span className="n"><b>{s.full_name}</b><span>{f1(s.prev, 2)} → {f1(s.avg, 2)}</span></span><span className="badge good">{signed(s.delta)}</span></button>)}
                            <div className="ph" style={{ borderTop: '1px solid #ecf0f7' }}><h3>Sụt giảm nhiều nhất</h3></div>
                            {d.declined.map((s) => <button className="mini" key={s.id} onClick={() => openStudent(s.id)}><span className="n"><b>{s.full_name}</b><span>{f1(s.prev, 2)} → {f1(s.avg, 2)}</span></span><span className="badge bad">{signed(s.delta)}</span></button>)}
                        </>
                    )}
                </div>
                <div className="panel">
                    <div className="ph"><h3>Học sinh cần quan tâm</h3><span className="spacer" /><button className="btn ghost sm" onClick={() => go('alerts')}>Tất cả</button></div>
                    {!d.attention.length ? <Empty icon="check" text="Không có học sinh nào cần cảnh báo." /> : d.attention.map((a) => (
                        <button className="mini" key={a.student_id} onClick={() => openStudent(a.student_id)}>
                            <span className="n"><b>{a.full_name}</b><span>{a.reasons[0].text}{a.reasons.length > 1 ? ` +${a.reasons.length - 1}` : ''}</span></span>
                            <span className={`pt-lv ${SEV[a.severity].tone}`}>{SEV[a.severity].l}</span>
                        </button>
                    ))}
                </div>
            </section>
        </div>
    );
}