'use client';
import React from 'react';
import { get, qs } from './api';
import { Badge, Bar, Empty, ErrorBox, Ring, Skeleton, fmt, scoreColor, useLoad } from './ui';

function Compare3({ series }: { series: any[] }) {
    const rows = series.filter((s) => s.hk1 !== null || s.hk2 !== null);
    if (!rows.length) return <Empty icon="📊" title="Chưa có điểm để vẽ biểu đồ" />;
    const W = Math.max(640, rows.length * 78), H = 250, pad = 34, bw = 15;
    const y = (v: number) => H - pad - (v / 10) * (H - pad - 12);
    return (
        <div style={{ overflowX: 'auto' }}>
            <svg viewBox={`0 0 ${W} ${H + 44}`} width="100%" style={{ display: 'block', minWidth: 560 }}>
                {[0, 2.5, 5, 7.5, 10].map((t) => (
                    <g key={t}><line x1={pad} x2={W - 6} y1={y(t)} y2={y(t)} stroke="#e4ebf4" /><text x={pad - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5b7189">{t}</text></g>
                ))}
                {rows.map((s, i) => {
                    const x0 = pad + 14 + i * ((W - pad - 20) / rows.length);
                    const bars = [[s.hk1, '#0b6fc2'], [s.hk2, '#0e9f8e'], [s.class_avg, '#c5d3e3']] as any[];
                    return (
                        <g key={i}>
                            {bars.map(([v, c], k) => v === null || v === undefined ? null : (
                                <rect key={k} x={x0 + k * (bw + 2)} y={y(v)} width={bw} height={H - pad - y(v)} rx="4" fill={c}><title>{`${s.name}: ${v}`}</title></rect>
                            ))}
                            <text x={x0 + 24} y={H + 8} fontSize="11.5" fill="#27425e" textAnchor="end" transform={`rotate(-30 ${x0 + 24} ${H + 8})`}>{s.name.length > 14 ? s.name.slice(0, 13) + '…' : s.name}</text>
                        </g>
                    );
                })}
            </svg>
            <div className="sg-row" style={{ gap: 18, fontSize: 13.5 }}>
                <span><i className="sg-dot" style={{ background: '#0b6fc2', display: 'inline-block' }} /> HK1</span>
                <span><i className="sg-dot" style={{ background: '#0e9f8e', display: 'inline-block' }} /> HK2</span>
                <span><i className="sg-dot" style={{ background: '#c5d3e3', display: 'inline-block' }} /> TB lớp (kỳ đang xem)</span>
            </div>
        </div>
    );
}

export default function Overview({ ctx }: { ctx: any }) {
    const { data, loading, error, reload } = useLoad(() => get('/overview' + qs({ year_id: ctx.yearId })), [ctx.yearId]);
    if (loading) return <div className="sg-grid sg-g3"><Skeleton h={190} /><Skeleton h={190} /><Skeleton h={190} /></div>;
    if (error) return <ErrorBox msg={error} onRetry={reload} />;
    const d: any = data?.data;
    if (!d || d.empty) return <Empty icon="🗂️" title="Chưa có dữ liệu năm học này" text={d?.message} />;
    const T = d.terms;
    const cards = [
        { k: 'hk1', sem: 1, label: 'Học kỳ 1', c: '#0b6fc2' },
        { k: 'hk2', sem: 2, label: 'Học kỳ 2', c: '#0e9f8e' },
        { k: 'year', sem: 0, label: 'Cả năm', c: '#6b57d6' },
    ];
    const dist = Object.entries(d.distribution || {}) as [string, number][];
    const maxD = Math.max(1, ...dist.map(([, v]) => v));
    return (
        <div className="sg-grid">
            <div className="sg-grid sg-g3">
                {cards.map((c) => {
                    const t = T[c.k];
                    return (
                        <div key={c.k} className="sg-card sg-term" style={{ ['--c' as any]: c.c }} onClick={() => ctx.go('grades', c.sem)}>
                            <div className="sg-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                                <div className="sg-kpi">
                                    <div className="l">{c.label}</div>
                                    <div className="v" style={{ color: scoreColor(t.avg) }}>{fmt(t.avg)}</div>
                                    <div className="d"><Badge text={t.level} /> {t.rank ? <span style={{ marginLeft: 6 }}>Hạng <b>{t.rank}</b>/{t.ranked}</span> : null}</div>
                                    <div className="d" style={{ marginTop: 8 }}>Hạnh kiểm: <b>{t.conduct || '—'}</b></div>
                                    <div className="d">Đã có điểm {t.filled}/{t.expected} môn{t.class_avg !== null ? <> · TB lớp <b>{fmt(t.class_avg)}</b></> : null}</div>
                                </div>
                                <Ring value={t.avg} size={104} color={c.c} label="ĐTB" />
                            </div>
                            <div style={{ marginTop: 12 }}><Bar value={t.expected ? (t.filled / t.expected) * 10 : 0} color={c.c} h={6} /></div>
                        </div>
                    );
                })}
            </div>

            <div className="sg-grid sg-g21">
                <div className="sg-card">
                    <h3>📊 So sánh điểm từng môn <small>HK1 · HK2 · TB lớp</small></h3>
                    <Compare3 series={d.series} />
                </div>
                <div className="sg-card">
                    <h3>💡 Gợi ý cho bạn <small>bấm để xem chi tiết</small></h3>
                    <div className="sg-grid" style={{ gap: 10 }}>
                        {d.insights.length === 0 ? <div className="sg-muted">Chưa có gợi ý — điểm của bạn đang ổn định.</div> : d.insights.map((i: any, k: number) => (
                            <div key={k} className={'sg-ins ' + i.type} onClick={() => (i.subject_id ? ctx.openSubject(i.subject_id, d.focus) : ctx.go('compare'))}>
                                <i>{i.type === 'danger' ? '!' : i.type === 'warn' ? '↓' : i.type === 'good' ? '↑' : 'i'}</i><div>{i.text}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <div className="sg-grid sg-g3">
                <div className="sg-card">
                    <h3>🏅 Môn mạnh nhất <small>HK{d.focus}</small></h3>
                    {d.best.length ? d.best.map((x: any) => (
                        <div key={x.subject_id} style={{ marginBottom: 10, cursor: 'pointer' }} onClick={() => ctx.openSubject(x.subject_id, d.focus)}>
                            <div className="sg-row" style={{ justifyContent: 'space-between' }}><b>{x.name}</b><b style={{ color: scoreColor(x.view.tbm) }}>{fmt(x.view.tbm)}</b></div>
                            <Bar value={x.view.tbm} />
                        </div>
                    )) : <div className="sg-muted">Chưa có điểm.</div>}
                </div>
                <div className="sg-card">
                    <h3>🎯 Môn cần cố gắng <small>HK{d.focus}</small></h3>
                    {d.weak.length ? d.weak.map((x: any) => (
                        <div key={x.subject_id} style={{ marginBottom: 10, cursor: 'pointer' }} onClick={() => ctx.openSubject(x.subject_id, d.focus)}>
                            <div className="sg-row" style={{ justifyContent: 'space-between' }}><b>{x.name}</b><b style={{ color: scoreColor(x.view.tbm) }}>{fmt(x.view.tbm)}</b></div>
                            <Bar value={x.view.tbm} />
                        </div>
                    )) : <div className="sg-muted">Chưa có điểm.</div>}
                    <button className="sg-btn sm primary" style={{ marginTop: 6 }} onClick={() => ctx.go('goals')}>Đặt mục tiêu</button>
                </div>
                <div className="sg-card">
                    <h3>📈 Phân bố điểm các môn</h3>
                    {dist.map(([k, v]) => (
                        <div key={k} className="sg-row" style={{ flexWrap: 'nowrap', marginBottom: 8 }}>
                            <span style={{ width: 62, fontSize: 13.5 }} className="sg-muted">{k}</span>
                            <div style={{ flex: 1 }}><Bar value={v} max={maxD} color={scoreColor(k === '<3.5' ? 2 : k === '3.5-4.9' ? 4 : k === '5-6.4' ? 6 : k === '6.5-7.9' ? 7 : 9)} h={12} /></div>
                            <b style={{ width: 22, textAlign: 'right' }}>{v}</b>
                        </div>
                    ))}
                </div>
            </div>

            <div className="sg-card">
                <h3>⚡ Truy cập nhanh</h3>
                <div className="sg-row">
                    <button className="sg-btn" onClick={() => ctx.go('grades', 1)}>📋 Bảng điểm chi tiết</button>
                    <button className="sg-btn" onClick={() => ctx.go('simulate')}>🧮 Giả lập điểm</button>
                    <button className="sg-btn" onClick={() => ctx.go('goals')}>🎯 Mục tiêu</button>
                    <button className="sg-btn" onClick={() => ctx.go('compare')}>⚖️ So sánh với lớp</button>
                    <button className="sg-btn" onClick={() => ctx.go('inquiries')}>✉️ Gửi thắc mắc điểm</button>
                    <button className="sg-btn" onClick={() => ctx.go('print')}>🖨️ In phiếu điểm</button>
                    <a className="sg-btn" href="/student/grades/summary">📑 Trang tổng kết</a>
                    <a className="sg-btn" href="/student/grades/subjects">📚 Trang theo môn</a>
                </div>
            </div>
        </div>
    );
}