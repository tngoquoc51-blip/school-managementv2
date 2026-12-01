'use client';

import { useState } from 'react';
import s from '../portal.module.css';
import { api } from '../api';
import { useLoad } from '../hooks';
import { fmtDateTime, num } from '../format';
import { Card, classTone, CompareBar, conductTone, Empty, ErrorBox, levelTone, Pill, Skeleton, TrendChart } from '../ui';

export default function AcademicsView({ childId, refreshKey }: { childId: number; refreshKey: number }) {
    const [year, setYear] = useState<number | null>(null);
    const [sem, setSem] = useState<number | null>(null);
    const { data: d, err, reload } = useLoad(() => api.academics(childId, year, sem), [childId, year, sem, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={8} />;
    const sum = d.summary;

    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <select className={s.select} value={d.year?.year_id ?? ''} onChange={(e) => { setYear(Number(e.target.value)); setSem(null); }} aria-label="Năm học">
                    {d.years.map((y) => <option key={y.year_id} value={y.year_id}>Năm học {y.label} · Lớp {y.class_name}</option>)}
                </select>
                <div className={s.seg}>
                    {d.semesters.map((n) => <button key={n} className={d.semester === n ? s.segOn : ''} onClick={() => setSem(n)}>Học kỳ {n}</button>)}
                    <button className={d.semester === 0 ? s.segOn : ''} onClick={() => setSem(0)}>Cả năm</button>
                </div>
            </div>

            {sum && (
                <div className={s.kpis}>
                    <div className={`${s.kpi} ${s.kpiSky}`}><small>Điểm trung bình</small><strong>{num(sum.gpa, 2)}</strong><span className={s.kpiFoot}>{sum.classification ? <Pill tone={classTone(sum.classification)}>Học lực {sum.classification}</Pill> : '—'}</span></div>
                    <div className={`${s.kpi} ${s.kpiViolet}`}><small>Xếp hạng lớp</small><strong>{sum.rank ?? '—'}<em>/{sum.class_size}</em></strong><span className={s.kpiFoot}>TB lớp {num(sum.class_avg, 2)}</span></div>
                    <div className={`${s.kpi} ${s.kpiGreen}`}><small>Môn cao nhất</small><strong className={s.kpiText}>{sum.best?.subject ?? '—'}</strong><span className={s.kpiFoot}>{sum.best ? `${num(sum.best.tbm)} điểm` : ''}</span></div>
                    <div className={`${s.kpi} ${sum.below5 ? s.kpiRose : s.kpiAmber}`}><small>Môn cần cố gắng</small><strong className={s.kpiText}>{sum.weakest?.subject ?? '—'}</strong><span className={s.kpiFoot}>{sum.weakest ? `${num(sum.weakest.tbm)} điểm` : ''}{sum.below5 ? ` · ${sum.below5} môn dưới 5` : ''}</span></div>
                </div>
            )}

            <Card title={`Bảng điểm ${d.semester === 0 ? 'cả năm' : 'học kỳ ' + d.semester} · Lớp ${d.year?.class_name ?? ''}`} icon="book">
                {d.subjects.length === 0 ? <Empty text="Chưa có điểm cho kỳ này." icon="book" /> : (
                    <div className={s.tableWrap}>
                        <table className={s.table}>
                            <thead><tr><th>Môn học</th><th>Giáo viên</th><th>Thường xuyên</th><th className={s.r}>Giữa kỳ</th><th className={s.r}>Cuối kỳ</th><th className={s.r}>TB môn</th><th className={s.r}>TB lớp</th><th>So với lớp</th></tr></thead>
                            <tbody>
                            {d.subjects.map((r) => (
                                <tr key={r.subject_id}>
                                    <td><b>{r.subject}</b></td>
                                    <td className={s.muted}>{r.teacher ?? '—'}</td>
                                    <td>{r.kind === 'pass' ? <Pill tone="info">Đánh giá</Pill> : r.tx.length ? r.tx.map((v, i) => <span key={i} className={s.score}>{num(v)}</span>) : '—'}</td>
                                    <td className={s.r}>{num(r.gk)}</td><td className={s.r}>{num(r.ck)}</td>
                                    <td className={s.r}>{r.kind === 'pass' ? (r.assessment ?? 'Đạt') : <Pill tone={levelTone(r.level)}>{num(r.tbm)}</Pill>}</td>
                                    <td className={`${s.r} ${s.muted}`}>{num(r.class_avg)}</td>
                                    <td>{r.delta == null ? '—' : <span className={r.delta >= 0 ? s.up : s.down}>{r.delta >= 0 ? '▲' : '▼'} {Math.abs(r.delta).toFixed(1).replace('.', ',')}</span>}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <p className={s.muted}>Điểm TB môn cả năm = (HK1 + 2 × HK2) / 3. Học lực xếp theo điểm trung bình các môn tính điểm và môn thấp nhất.
                    {d.subjects[0]?.updated_at && ` Cập nhật gần nhất ${fmtDateTime(d.subjects.map((x) => x.updated_at ?? '').sort().pop())}.`}</p>
            </Card>

            <div className={s.grid2}>
                <Card title="So sánh từng môn với lớp" icon="target">
                    <div className={s.cmpList}>{d.subjects.filter((x) => x.kind === 'score').map((x) => <CompareBar key={x.subject_id} name={x.subject} mine={x.tbm} avg={x.class_avg} tone={levelTone(x.level)} />)}</div>
                    <p className={s.legend}><i /> Vạch đen là điểm trung bình của cả lớp</p>
                </Card>
                <div className={s.stack}>
                    <Card title="Xu hướng điểm" icon="trend"><TrendChart points={d.trend.map((t) => ({ label: t.label, value: t.gpa }))} /></Card>
                    <Card title="Kết quả rèn luyện" icon="heart">
                        {d.conduct.length === 0 ? <Empty text="Chưa có đánh giá rèn luyện." icon="heart" /> : (
                            <table className={s.table}>
                                <thead><tr><th>Năm học</th><th>Học kỳ 1</th><th>Học kỳ 2</th><th>Cả năm</th></tr></thead>
                                <tbody>{d.conduct.map((c) => <tr key={c.year_id}><td>{c.label}</td><td><Pill tone={conductTone(c.hk1)}>{c.hk1}</Pill></td><td><Pill tone={conductTone(c.hk2)}>{c.hk2}</Pill></td><td><Pill tone={conductTone(c.year_result)}>{c.year_result}</Pill></td></tr>)}</tbody>
                            </table>
                        )}
                    </Card>
                </div>
            </div>
        </div>
    );
}