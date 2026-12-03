'use client';
import React from 'react';
import { get, qs } from './api';
import { Badge, Bar, Empty, ErrorBox, SEM_LABEL, Skeleton, fmt, scoreColor, signed, useLoad } from './ui';

export default function Compare({ ctx }: { ctx: any }) {
    const sem = ctx.sem === 0 ? 1 : ctx.sem;
    const { data, loading, error, reload } = useLoad(() => get('/compare' + qs({ year_id: ctx.yearId, semester: sem })), [ctx.yearId, sem]);
    const d: any = data?.data;
    const hist: any[] = d?.history || [];
    return (
        <div className="sg-grid">
            <div className="sg-card sg-row" style={{ justifyContent: 'space-between' }}>
                <h3 style={{ margin: 0 }}>⚖️ So sánh với lớp</h3>
                <div className="sg-seg">{[1, 2].map((s) => <button key={s} className={sem === s ? 'on' : ''} onClick={() => ctx.setSem(s)}>{SEM_LABEL[s]}</button>)}</div>
            </div>
            {loading ? <Skeleton h={380} /> : error ? <ErrorBox msg={error} onRetry={reload} /> : !d || d.empty ? <Empty title="Chưa có dữ liệu" /> : (<>
                <div className="sg-grid sg-g4">
                    <div className="sg-card sg-kpi"><div className="l">ĐTB của bạn</div><div className="v" style={{ color: scoreColor(d.term.avg) }}>{fmt(d.term.avg)}</div></div>
                    <div className="sg-card sg-kpi"><div className="l">TB cả lớp</div><div className="v">{fmt(d.term.class_avg)}</div>{d.term.avg !== null && d.term.class_avg !== null ? <div className={'d ' + (d.term.avg >= d.term.class_avg ? 'sg-up' : 'sg-down')}>{signed(Math.round((d.term.avg - d.term.class_avg) * 10) / 10)} so với lớp</div> : null}</div>
                    <div className="sg-card sg-kpi"><div className="l">Cao nhất lớp</div><div className="v">{fmt(d.term.class_best)}</div></div>
                    <div className="sg-card sg-kpi"><div className="l">Thứ hạng</div><div className="v">{d.term.rank ?? '—'}<small className="sg-muted" style={{ fontSize: 16 }}>/{d.term.ranked}</small></div></div>
                </div>
                <div className="sg-card">
                    <h3>Điểm từng môn: bạn · TB lớp · cao nhất lớp</h3>
                    {d.subjects.map((s: any) => (
                        <div key={s.subject_id} style={{ marginBottom: 16, cursor: 'pointer' }} onClick={() => ctx.openSubject(s.subject_id, sem)}>
                            <div className="sg-row" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                                <b>{s.name}</b>
                                <span>Bạn <b style={{ color: scoreColor(s.mine) }}>{fmt(s.mine)}</b> · Lớp {fmt(s.class_avg)} · Max {fmt(s.class_max)} {s.above !== null && s.above !== undefined ? <b className={s.above >= 0 ? 'sg-up' : 'sg-down'}> {signed(s.above)}</b> : null} {s.rank ? <Badge text={'Hạng ' + s.rank + '/' + s.n} color="#0b6fc2" /> : null}</span>
                            </div>
                            <Bar value={s.mine} h={10} />
                            <div style={{ marginTop: 3 }}><Bar value={s.class_avg} color="#c5d3e3" h={6} /></div>
                        </div>
                    ))}
                    {!d.subjects.length ? <Empty title="Chưa có môn tính điểm" /> : null}
                </div>
                {hist.length ? (
                    <div className="sg-card"><h3>📆 Qua các năm học</h3>
                        <div className="sg-tablewrap"><table className="sg-table"><thead><tr><th>Năm học</th><th>Lớp</th><th>ĐTB HK1</th><th>ĐTB HK2</th><th>Cả năm</th><th>Xếp loại</th><th>Hạnh kiểm</th><th>Hạng</th></tr></thead><tbody>
                        {hist.map((h) => (
                            <tr key={h.year_id}><td><b>{h.label}</b></td><td>{h.class}</td><td>{fmt(h.hk1.avg)}</td><td>{fmt(h.hk2.avg)}</td><td className="sg-tbm" style={{ color: scoreColor(h.year.avg) }}>{fmt(h.year.avg)}</td><td><Badge text={h.year.level} /></td><td>{h.year.conduct || '—'}</td><td>{h.year.rank ?? '—'}</td></tr>
                        ))}</tbody></table></div></div>
                ) : null}
            </>)}
        </div>
    );
}