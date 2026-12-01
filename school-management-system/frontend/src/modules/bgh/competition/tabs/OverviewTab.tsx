'use client';

import { useEffect } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { Card, Empty, ErrorBox, Kpi, Skeleton, useAsync } from '../../logs/components/ui';
import { nf } from '../../logs/format';
import { cpApi } from '../api';
import { Ic, Meter, PtsChip, RankNo, Tone } from '../components/bits';
import { useCp } from '../ctx';
import { E_STATUS, GROUP, KIND, P_STATUS, TIER, fmtD, medal, num, pts, range } from '../format';
import type { Overview, Tier } from '../types';

export default function OverviewTab() {
    const cp = useCp();
    const st = useAsync<Overview>();
    const load = () => st.run(() => cpApi.overview(cp.periodId));
    useEffect(() => { if (cp.periodId) load(); }, [cp.periodId, cp.tick]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!cp.periodId) {
        return (
            <div className={s.card}><Empty icon="trophy" title="Chưa có kỳ thi đua nào" hint="Tạo kỳ đầu tiên để bắt đầu chấm điểm thi đua giữa các lớp." />
                <div style={{ textAlign: 'center', paddingBottom: 24 }}><button className={`${s.btn} ${s.primary}`} onClick={() => cp.editPeriod()}><Ic name="plus" size={15} /> Tạo kỳ thi đua</button></div>
            </div>
        );
    }
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    if (!d) return <div className={s.stack}><Skeleton h={130} /><div className={`${s.grid} ${s.g4}`}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={110} />)}</div><Skeleton h={260} /></div>;

    const p = d.period, k = d.kpi;
    const podium = [d.top[1], d.top[0], d.top[2]].filter(Boolean);
    const totalTier = Object.values(d.tiers).reduce((a, b) => a + b, 0) || 1;
    const maxG = Math.max(1, ...d.groups.map((g) => Math.max(g.plus, -g.minus)));
    const tr = d.trend;
    const lo = Math.min(...tr.map((t) => t.min), 80), hi = Math.max(...tr.map((t) => t.max), 110);
    const X = (i: number) => 50 + (tr.length > 1 ? (i * 540) / (tr.length - 1) : 270), Y = (v: number) => 180 - ((v - lo) / (hi - lo || 1)) * 150;

    return (
        <div className={s.stack}>
            <div className={c.hero}>
                <div>
                    <div className={c.flex} style={{ gap: 8 }}><Tone tone={P_STATUS[p.status].tone}>{P_STATUS[p.status].label}</Tone><span style={{ fontSize: 12, opacity: .9 }}>{KIND[p.kind]} · {range(p)}</span></div>
                    <h2 style={{ marginTop: 8 }}>{p.name}</h2>
                    <p>{k.classes} lớp thi đua · điểm gốc {num(p.base_score)} · cộng/trừ điểm theo {cp.lk.criteria.filter((x) => x.active).length} tiêu chí đang áp dụng</p>
                    <div className={c.flex} style={{ marginTop: 14 }}>
                        {p.status === 'open' && <button className={`${s.btn} ${c.heroBtn}`} onClick={() => cp.newEntry()}><Ic name="plus" size={15} /> Ghi nhận điểm</button>}
                        {p.status === 'open' && k.pending > 0 && <button className={`${s.btn} ${c.heroBtn} ${c.ghost}`} onClick={() => cp.goTab('entries')}>Duyệt {k.pending} bản ghi chờ</button>}
                        <button className={`${s.btn} ${c.heroBtn} ${c.ghost}`} onClick={() => cp.goTab('ranking')}><Ic name="list" size={15} /> Bảng xếp hạng đầy đủ</button>
                    </div>
                </div>
                <div className={c.heroStats}>
                    <div className={c.heroStat}><b>{k.avg !== null ? num(k.avg) : '—'}</b><span>điểm trung bình</span></div>
                    <div className={c.heroStat}><b>{k.max !== null ? num(k.max) : '—'}</b><span>cao nhất</span></div>
                    <div className={c.heroStat}><b>{k.min !== null ? num(k.min) : '—'}</b><span>thấp nhất</span></div>
                </div>
            </div>

            <div className={`${s.grid} ${s.g4}`}>
                <Kpi icon="users" label="Lớp tham gia" value={nf(k.classes)} tone="#ea580c" foot={`${d.grades.length} khối`} />
                <Kpi icon="check" label="Bản ghi đã duyệt" value={nf(k.entries)} tone="#0d9488" foot={`${pts(k.plus)} cộng · ${pts(k.minus)} trừ`} />
                <Kpi icon="clock" label="Chờ duyệt" value={nf(k.pending)} tone="#f59e0b" foot={k.pending ? <button className={s.linkBtn} onClick={() => cp.goTab('entries')}>Xử lý ngay →</button> : 'Không còn tồn đọng'} />
                <Kpi icon="trophy" label="Khen thưởng" value={nf(Number(p.awards))} tone="#e11d48" foot={p.status === 'published' ? 'Đã công bố' : 'Tạo khi công bố kỳ'} />
            </div>

            <div className={`${s.grid} ${s.g21}`}>
                <Card title="Vinh danh Top 3" sub="Nhấn vào lớp để xem chi tiết điểm và lịch sử">
                    {podium.length ? (
                        <div className={c.podium}>
                            {podium.map((r) => (
                                <div key={r.id} className={`${c.pod} ${c['p' + Math.min(r.rank, 3)]}`} onClick={() => cp.openClass(r.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && cp.openClass(r.id)}>
                                    <div className={c.medal} style={{ fontSize: 34 }}>{medal(r.rank) || r.rank}</div>
                                    <div className={c.cls} style={{ fontSize: 22, fontWeight: 800 }}>{r.name}</div>
                                    <div className={c.pts}><b>{num(r.total)}</b> điểm · {pts(r.delta)}</div>
                                    <div className={c.gv}>GVCN {r.homeroom ?? '—'}</div>
                                </div>
                            ))}
                        </div>
                    ) : <Empty icon="trophy" title="Chưa có dữ liệu xếp hạng" />}
                </Card>
                <Card title="Phân bố xếp loại" sub="Theo ngưỡng điểm trong Cài đặt">
                    <div className={c.stackBar}>{(Object.keys(TIER) as Tier[]).map((t) => <i key={t} style={{ width: `${(d.tiers[t] / totalTier) * 100}%`, background: TIER[t].color }} title={`${TIER[t].label}: ${d.tiers[t]} lớp`} />)}</div>
                    <div className={c.legendRow}>{(Object.keys(TIER) as Tier[]).map((t) => <span key={t}><i style={{ background: TIER[t].color }} />{TIER[t].label}: <b>{d.tiers[t]}</b></span>)}</div>
                    <div style={{ marginTop: 18, display: 'grid', gap: 10 }}>
                        <div className={`${s.small} ${s.muted}`}>Ngưỡng: Xuất sắc ≥ {cp.lk.settings.tier_excellent} · Tốt ≥ {cp.lk.settings.tier_good} · Khá ≥ {cp.lk.settings.tier_pass}</div>
                        {d.grades.map((g) => (
                            <div key={g.grade} className={c.flex} style={{ gap: 10 }}>
                                <b style={{ width: 54 }}>Khối {g.grade}</b><div className={c.grow}><Meter value={g.avg - 70} max={50} /></div><b style={{ width: 46, textAlign: 'right' }}>{num(g.avg)}</b>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            <div className={`${s.grid} ${s.g2}`}>
                <Card title="Cộng / trừ điểm theo nhóm tiêu chí" sub="Tổng của tất cả các lớp trong kỳ">
                    {d.groups.map((g) => (
                        <div key={g.key} className={c.gbar}>
                            <span style={{ fontWeight: 600 }}>{GROUP[g.key].label}</span>
                            <div className={c.gbarTrack}><i className={c.gp} style={{ width: `${(g.plus / maxG) * 50}%` }} /><i className={c.gm} style={{ width: `${(-g.minus / maxG) * 50}%` }} /></div>
                            <span className={c.gnum}><span style={{ color: 'var(--ok)' }}>{pts(g.plus)}</span> / <span style={{ color: 'var(--crit)' }}>{pts(g.minus)}</span></span>
                        </div>
                    ))}
                    {d.top_loss.length > 0 && (
                        <div style={{ marginTop: 14 }}>
                            <div className={c.lbl}>Lỗi làm mất điểm nhiều nhất</div>
                            {d.top_loss.map((l) => <div key={l.name} className={c.flex} style={{ padding: '5px 0' }}><span className={c.grow}>{l.name}</span><span className={`${s.small} ${s.muted}`}>{l.times} lần</span><PtsChip v={l.pts} text={pts(l.pts)} /></div>)}
                        </div>
                    )}
                </Card>
                <Card title="Xu hướng điểm trung bình theo kỳ" sub="Đường cam: điểm TB · vùng: thấp nhất – cao nhất">
                    {tr.length ? (
                        <svg className={c.chart} viewBox="0 0 640 220" role="img" aria-label="Xu hướng thi đua theo kỳ">
                            {[0, 1, 2, 3].map((i) => { const v = lo + ((hi - lo) * i) / 3; return <g key={i}><line x1="44" x2="620" y1={Y(v)} y2={Y(v)} stroke="var(--line)" strokeDasharray="3 4" /><text className={c.axis} x="38" y={Y(v) + 4} textAnchor="end">{Math.round(v)}</text></g>; })}
                            <polygon fill="var(--accentSoft)" points={[...tr.map((t, i) => `${X(i)},${Y(t.max)}`), ...tr.map((t, i) => `${X(tr.length - 1 - i)},${Y(tr[tr.length - 1 - i].min)}`)].join(' ')} />
                            <polyline fill="none" stroke="var(--accent)" strokeWidth="3" points={tr.map((t, i) => `${X(i)},${Y(t.avg)}`).join(' ')} />
                            {tr.map((t, i) => (
                                <g key={t.id}>
                                    <circle cx={X(i)} cy={Y(t.avg)} r="5.5" fill="var(--accent)" stroke="var(--panel)" strokeWidth="2"><title>{t.name}: TB {num(t.avg)} · nhất {t.top}</title></circle>
                                    <text className={c.axis} x={X(i)} y={Y(t.avg) - 12} textAnchor="middle" style={{ fontWeight: 700 }}>{num(t.avg)}</text>
                                    <text className={c.axis} x={X(i)} y="206" textAnchor="middle">{t.name.replace('Thi đua ', '')}</text>
                                </g>
                            ))}
                        </svg>
                    ) : <Empty icon="pulse" title="Chưa có kỳ nào để so sánh" />}
                </Card>
            </div>

            <div className={`${s.grid} ${s.g2}`}>
                <Card title="Lớp cần quan tâm" sub="5 lớp có điểm thấp nhất kỳ này" right={<button className={`${s.btn} ${s.sm}`} onClick={() => cp.goTab('ranking')}>Xem tất cả</button>}>
                    {d.bottom.map((r) => (
                        <div key={r.id} className={c.flex} style={{ padding: '8px 0', borderBottom: '1px dashed var(--line)', cursor: 'pointer' }} onClick={() => cp.openClass(r.id)}>
                            <RankNo n={r.rank} /><div className={c.grow}><div className={c.tdMain}>Lớp {r.name}</div><div className={c.tdSub}>GVCN {r.homeroom ?? '—'}</div></div>
                            <PtsChip v={r.minus} text={`${pts(r.minus)} trừ`} /><b style={{ width: 48, textAlign: 'right' }}>{num(r.total)}</b>
                        </div>
                    ))}
                </Card>
                <Card title="Ghi nhận gần đây" sub="8 bản ghi mới nhất của kỳ" right={<button className={`${s.btn} ${s.sm}`} onClick={() => cp.goTab('entries')}>Xem tất cả</button>}>
                    {d.recent.length === 0 ? <Empty icon="list" title="Chưa có ghi nhận" /> : d.recent.map((e) => (
                        <div key={e.id} className={c.flex} style={{ padding: '8px 0', borderBottom: '1px dashed var(--line)' }}>
                            <PtsChip v={e.points} text={pts(e.points)} />
                            <div className={c.grow}><div className={c.tdMain}>Lớp {e.class_name} · {e.criterion}</div><div className={c.tdSub}>{fmtD(e.event_date)}{e.note ? ` · ${e.note}` : ''}</div></div>
                            <Tone tone={E_STATUS[e.status].tone}>{E_STATUS[e.status].label}</Tone>
                        </div>
                    ))}
                </Card>
            </div>
        </div>
    );
}