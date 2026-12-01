'use client';
import { DISC_STATUS, fmtDate, fmtShort, num } from './format';
import { Badge, Bar, Empty, Spark, StackBar } from './ui';
import { useBc } from './ctx';
import type { Profile } from './types';

const discTone = (s: string) => (s === 'approved' || s === 'resolved' ? 'bad' : s === 'pending' ? 'warn' : 'mute');

/** Học tập + chuyên cần */
export function AcademicPanel({ p }: { p: Profile }) {
    const c = p.class;
    const { meta } = useBc();
    const s = meta.settings;
    const subs = [...p.subjects].filter((x) => x.avg !== null).sort((a, b) => (a.avg as number) - (b.avg as number));
    return (
        <div className="bc-stack">
            <div className="bc-grid bc-g2">
                <section className="bc-card">
                    <h3>Phân bố học lực</h3>
                    {c.dist ? <StackBar parts={[{ label: 'Giỏi', value: c.dist.gioi, tone: 'ok' }, { label: 'Khá', value: c.dist.kha, tone: 'sky' }, { label: 'Trung bình', value: c.dist.tb, tone: 'warn' }, { label: 'Yếu', value: c.dist.yeu, tone: 'bad' }, { label: 'Kém', value: c.dist.kem, tone: 'mute' }]} /> : <Empty icon="chart" title="Chưa có điểm học kỳ này" />}
                    <p className="bc-sub" style={{ marginBottom: 0 }}>Phân loại theo điểm trung bình các môn của từng học sinh: Giỏi ≥ 8,0 · Khá ≥ 6,5 · Trung bình ≥ 5,0 · Yếu ≥ 3,5 (cách tính rút gọn, chưa xét điều kiện điểm từng môn).</p>
                </section>
                <section className="bc-card">
                    <div className="hd"><h3>Chuyên cần theo tuần</h3><span className="bc-sub">{c.att.last_date ? `đến ${fmtDate(c.att.last_date)}` : ''}</span></div>
                    <Spark values={p.att_trend.map((w) => w.rate)} labels={p.att_trend.map((w) => fmtShort(w.week_start))} min={80} max={100} />
                    {c.att.rate !== null && <div className="bc-legend"><span>Có mặt <b>{c.att.rate}%</b></span><span>Vắng có phép <b>{c.att.excused}</b></span><span>Vắng không phép <b>{c.att.unexcused}</b></span><span>Đi muộn <b>{c.att.late}</b></span></div>}
                    {c.att.rate !== null && c.att.rate < s.att_warn && <div className="bc-callout warn"><span /><div>Chuyên cần dưới ngưỡng {s.att_warn}%.</div></div>}
                </section>
            </div>
            <div className="bc-grid bc-g2">
                <section className="bc-card">
                    <h3>Điểm trung bình theo môn</h3>
                    {subs.length === 0 ? <Empty icon="book" title="Chưa có điểm môn nào" /> : (
                        <div className="bc-rows">{subs.map((x) => (
                            <div key={x.subject_id} className="bc-rowbar" style={{ gridTemplateColumns: '130px minmax(0,1fr) 50px' }} title={x.teacher ? `GV ${x.teacher}` : ''}>
                                <b style={{ fontSize: 12.5 }}>{x.name}</b><Bar value={((x.avg as number) / 10) * 100} tone={(x.avg as number) < s.avg_bad ? 'bad' : (x.avg as number) < s.avg_warn ? 'warn' : 'pri'} /><em>{num(x.avg, 2)}</em>
                            </div>
                        ))}</div>
                    )}
                </section>
                <section className="bc-card">
                    <h3>Học sinh vắng nhiều nhất</h3>
                    {p.absentees.length === 0 ? <Empty icon="check" title="Không có học sinh nào vắng" hint="Trong khoảng ngày điểm danh gần nhất của lớp." /> : (
                        <div className="bc-tablewrap"><table className="bc-table" style={{ minWidth: 0 }}><tbody>
                        {p.absentees.map((a) => <tr key={a.id}><td><b>{a.full_name}</b><div className="bc-sub">{a.code}</div></td><td className="bc-num">{a.absent} buổi{a.unexcused > 0 && <span className="bc-chip expired" style={{ marginLeft: 6 }}>{a.unexcused} không phép</span>}</td></tr>)}
                        </tbody></table></div>
                    )}
                </section>
            </div>
        </div>
    );
}

/** Nề nếp, khen thưởng, dự giờ, báo cáo chủ nhiệm */
export function ConductPanel({ p }: { p: Profile }) {
    return (
        <div className="bc-stack">
            <div className="bc-grid bc-g2">
                <section className="bc-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Vi phạm gần đây</h3><a className="bc-btn link sm" href="/bgh/discipline">Mở trang Kỷ luật</a></div>
                    {p.discipline.length === 0 ? <Empty icon="check" title="Lớp chưa có vi phạm nào" /> : (
                        <div className="bc-tablewrap"><table className="bc-table" style={{ minWidth: 0 }}><tbody>
                        {p.discipline.map((d) => <tr key={d.id}><td><b>{d.full_name}</b><div className="bc-sub">{d.category || 'Vi phạm'} · {fmtDate(d.occurred_at)}</div></td><td className="bc-num"><b>-{d.points} đ</b><div><Badge kind={discTone(d.status)}>{DISC_STATUS[d.status] || d.status}</Badge></div></td></tr>)}
                        </tbody></table></div>
                    )}
                </section>
                <section className="bc-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Khen thưởng</h3><a className="bc-btn link sm" href="/bgh/rewards">Mở trang Khen thưởng</a></div>
                    {p.commendations.length === 0 ? <Empty icon="star" title="Chưa có khen thưởng" /> : (
                        <div className="bc-tablewrap"><table className="bc-table" style={{ minWidth: 0 }}><tbody>
                        {p.commendations.map((d) => <tr key={d.id}><td><b>{d.full_name}</b><div className="bc-sub">{d.title} · {fmtDate(d.awarded_date)}</div></td><td className="bc-num"><b style={{ color: 'var(--ok)' }}>+{d.points} đ</b></td></tr>)}
                        </tbody></table></div>
                    )}
                </section>
            </div>
            <div className="bc-grid bc-g2">
                <section className="bc-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Dự giờ tại lớp</h3><a className="bc-btn link sm" href="/bgh/evaluations">Mở trang Dự giờ</a></div>
                    {p.observations.length === 0 ? <Empty icon="book" title="Chưa có phiếu dự giờ" /> : (
                        <div className="bc-tablewrap"><table className="bc-table" style={{ minWidth: 0 }}><tbody>
                        {p.observations.map((o) => <tr key={o.id}><td><b>{o.lesson_title || o.subject || 'Tiết dạy'}</b><div className="bc-sub">{o.subject} · GV {o.teacher || '—'} · {fmtDate(o.observed_on)}</div></td><td className="bc-num"><b>{o.score !== null ? num(o.score, 1) : '—'}</b><div className="bc-sub">{o.rating}</div></td></tr>)}
                        </tbody></table></div>
                    )}
                </section>
                <section className="bc-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Báo cáo của giáo viên chủ nhiệm</h3><a className="bc-btn link sm" href="/bgh/approvals">Mở Phê duyệt</a></div>
                    {p.homeroom_reports.length === 0 ? <Empty icon="clipboard" title="Chưa có báo cáo" /> : (
                        <div className="bc-tablewrap"><table className="bc-table" style={{ minWidth: 0 }}><tbody>
                        {p.homeroom_reports.map((r) => <tr key={r.id}><td><b>{r.title}</b><div className="bc-sub">{r.report_type} · {fmtDate(r.period_start)} – {fmtDate(r.period_end)}</div></td><td className="bc-num"><Badge kind={r.status === 'submitted' ? 'warn' : r.status === 'approved' ? 'ok' : 'mute'}>{r.status === 'submitted' ? 'Chờ duyệt' : r.status === 'approved' ? 'Đã duyệt' : r.status}</Badge></td></tr>)}
                        </tbody></table></div>
                    )}
                </section>
            </div>
        </div>
    );
}