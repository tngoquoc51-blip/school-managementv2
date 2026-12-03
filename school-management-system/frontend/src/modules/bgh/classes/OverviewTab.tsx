'use client';
import { useEffect, useMemo, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { METRICS, MetricKey, fmtDateTime, fmtShort, metricText, metricTone, moneyShort, num, NOTE_KIND, PRIORITY, fmtDate } from './format';
import { Bar, Empty, Icon, Ring, Skeleton, StackBar, Spark, useUI } from './ui';
import type { Overview } from './types';

export default function OverviewTab() {
    const { scope, classes, tick, go, openClass, meta } = useBc();
    const { toast } = useUI();
    const [o, setO] = useState<Overview | null>(null);
    const [metric, setMetric] = useState<MetricKey>('score');

    useEffect(() => {
        let live = true;
        cApi.overview(scope).then((d) => live && setO(d)).catch((e) => toast('error', 'Không tải được tổng quan', errMsg(e)));
        return () => { live = false; };
    }, [scope, tick, toast]);

    const grades = useMemo(() => [10, 11, 12].map((g) => ({ g, list: classes.filter((c) => c.grade === g) })).filter((x) => x.list.length), [classes]);
    const m = METRICS.find((x) => x.key === metric)!;

    if (!o) return <div className="bc-card"><Skeleton rows={9} /></div>;
    const t = o.totals;
    const distParts = [
        { label: 'Giỏi', value: o.dist.gioi, tone: 'ok' }, { label: 'Khá', value: o.dist.kha, tone: 'sky' }, { label: 'Trung bình', value: o.dist.tb, tone: 'warn' },
        { label: 'Yếu', value: o.dist.yeu, tone: 'bad' }, { label: 'Kém', value: o.dist.kem, tone: 'mute' },
    ];
    const stat = [
        { n: num(t.avg_size, 1), l: 'Sĩ số trung bình', go: () => go('classes') },
        { n: num(t.avg, 2), l: `Điểm TB học kỳ ${scope.semester}`, go: () => go('classes') },
        { n: String(t.disc_records), l: `Vi phạm đã duyệt${t.disc_pending ? ` (+${t.disc_pending} chờ)` : ''}`, go: () => go('classes') },
        { n: String(t.debtors), l: `HS còn nợ · ${moneyShort(t.debt)}`, go: () => go('classes') },
        { n: String(t.notes_open), l: 'Chỉ đạo đang mở', go: () => go('notes') },
    ];

    return (
        <div className="bc-stack">
            <section className="bc-hero">
                <Ring value={t.att_rate ?? 0} size={170} stroke={15} label={t.att_rate !== null ? `${t.att_rate}%` : '—'} sub="chuyên cần toàn trường" />
                <div>
                    <h2>{t.classes} lớp đang hoạt động · {t.students.toLocaleString('vi-VN')} học sinh</h2>
                    <p className="lead">
                        {t.critical > 0 ? `${t.critical} lớp báo động, ` : ''}{t.watch} lớp cần lưu ý{t.no_homeroom > 0 ? `, ${t.no_homeroom} lớp chưa có giáo viên chủ nhiệm` : ''}{t.over_capacity > 0 ? `, ${t.over_capacity} lớp vượt sĩ số` : ''}.
                        {' '}Chuyên cần tính trong {scope.days} ngày gần nhất có điểm danh của từng lớp.
                    </p>
                    <div className="bc-pipe">
                        {stat.map((s) => <button key={s.l} onClick={s.go}><b>{s.n}</b><span>{s.l}</span></button>)}
                    </div>
                </div>
            </section>

            <section className="bc-card">
                <div className="hd">
                    <div><h3>Bản đồ lớp học</h3><span className="bc-sub">{m.hint}. Bấm vào một lớp để mở hồ sơ.</span></div>
                    <div className="bc-seg" role="radiogroup" aria-label="Chỉ số tô màu">
                        {METRICS.map((x) => <button key={x.key} role="radio" aria-checked={metric === x.key} className={metric === x.key ? 'on' : ''} onClick={() => setMetric(x.key)}>{x.label}</button>)}
                    </div>
                </div>
                <div className="bc-map">
                    {grades.map(({ g, list }) => (
                        <div key={g} className="bc-maprow">
                            <b>Khối {g}</b>
                            <div className="bc-tiles">
                                {list.map((c) => {
                                    const tone = metricTone(c, metric, classes, meta.settings);
                                    return (
                                        <button key={c.id} className={`bc-tile ${tone === null ? 'tn' : `t${tone}`}${c.status === 'closed' ? ' closed' : ''}`} onClick={() => openClass(c.id)}
                                                title={`${c.name} · GVCN ${c.hr_name || 'chưa có'} · ${c.size}/${c.capacity} học sinh${c.alerts[0] ? ' · ' + c.alerts[0].text : ''}`}>
                                            <span className="nm">{c.name}{c.flag && <i className="pin" title="Đang theo dõi" />}</span>
                                            <span className={`v${tone === null ? ' nodata' : ''}`}>{tone === null ? (c.size === 0 ? 'Trống' : 'Thiếu dữ liệu') : metricText(c, metric)}</span>
                                            <span className="hr">{c.hr_name || 'Chưa có GVCN'}</span>
                                            <span className="fill"><i style={{ width: `${Math.min(100, c.fill)}%` }} /></span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                    <div className="bc-scale"><span>Cần chú ý</span><i className="t0" /><i className="t1" /><i className="t2" /><i className="t3" /><i className="t4" /><span>Tốt</span>
                        <span style={{ marginLeft: 14 }}><i className="tn" /> Xám: lớp chưa có học sinh hoặc chưa có điểm/điểm danh để tính chỉ số này</span>
                        <span style={{ marginLeft: 14 }}>Thanh nhỏ dưới tên lớp: sĩ số so với tối đa · chấm cam: lớp đang được theo dõi đặc biệt</span></div>
                </div>
            </section>

            <div className="bc-grid bc-g32">
                <section className="bc-card">
                    <div className="hd"><h3>Lớp cần chú ý</h3><button className="bc-btn link sm" onClick={() => go('classes', { level: 'bad' })}>Xem danh sách</button></div>
                    {o.alerts.length === 0 ? <Empty icon="check" title="Không có lớp nào cần chú ý" hint="Mọi lớp đều trong ngưỡng cho phép." /> : (
                        <div className="bc-todo">
                            {o.alerts.slice(0, 7).map((a) => (
                                <button key={a.id} onClick={() => openClass(a.id)}>
                                    <span className={`n c-${a.level === 'bad' ? 'bad' : 'warn'}`}>{a.name}</span>
                                    <span className="t"><b>{a.alerts[0]?.text}</b><span>{a.alerts.slice(1, 3).map((x) => x.text).join(' · ') || `GVCN ${a.hr_name || 'chưa có'}`}</span></span>
                                    <Icon n="right" />
                                </button>
                            ))}
                        </div>
                    )}
                </section>
                <section className="bc-card">
                    <div className="hd"><h3>Xếp hạng thi đua</h3><span className="bc-sub">Điểm tổng hợp</span></div>
                    {o.top.length === 0 ? <Empty icon="star" title="Chưa đủ dữ liệu xếp hạng" hint="Cần có điểm và điểm danh của lớp." /> : (
                        <>
                            {o.top.slice(0, 4).map((c, i) => <div key={c.id} className="bc-rankrow"><span className="n">{i + 1}</span><div><b>{c.name}</b><div className="bc-sub">GVCN {c.hr_name || '—'} · TB {num(c.avg, 2)} · CC {num(c.att, 1)}%</div></div><em>{num(c.score, 1)}</em></div>)}
                            <div className="bc-sec">Cần cải thiện</div>
                            {o.bottom.slice(0, 3).map((c) => <div key={c.id} className="bc-rankrow"><span className="n" style={{ background: 'var(--bad-l)', color: 'var(--bad)' }}>!</span><div><b>{c.name}</b><div className="bc-sub">GVCN {c.hr_name || '—'} · TB {num(c.avg, 2)} · CC {num(c.att, 1)}%</div></div><em>{num(c.score, 1)}</em></div>)}
                        </>
                    )}
                </section>
            </div>

            <div className="bc-grid bc-g2">
                <section className="bc-card">
                    <h3>Học lực toàn trường</h3>
                    <StackBar parts={distParts} />
                    <div className="bc-sec">Theo khối</div>
                    <div className="bc-rows">
                        {o.by_grade.map((g) => (
                            <div key={g.grade} className="bc-rowbar" style={{ gridTemplateColumns: '70px minmax(0,1fr) 150px' }}>
                                <b>Khối {g.grade}</b><Bar value={((g.avg ?? 0) / 10) * 100} tone={(g.avg ?? 0) < meta.settings.avg_warn ? 'warn' : 'pri'} />
                                <em style={{ fontSize: 12.5 }}>TB {num(g.avg, 2)} · CC {num(g.att, 1)}%</em>
                            </div>
                        ))}
                    </div>
                </section>
                <section className="bc-card">
                    <div className="hd"><h3>Chuyên cần theo tuần</h3><span className="bc-sub">Các lớp còn điểm danh</span></div>
                    <Spark values={o.weeks.map((w) => w.rate)} labels={o.weeks.map((w) => fmtShort(w.week_start))} min={80} max={100} />
                </section>
            </div>

            <div className="bc-grid bc-g2">
                <section className="bc-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Chỉ đạo đang mở</h3><button className="bc-btn link sm" onClick={() => go('notes')}>Xem tất cả</button></div>
                    {o.open_notes.length === 0 ? <Empty icon="clipboard" title="Chưa có chỉ đạo nào" hint="Giao chỉ đạo trong hồ sơ từng lớp." /> : (
                        <div className="bc-tablewrap"><table className="bc-table" style={{ minWidth: 0 }}><tbody>
                        {o.open_notes.map((n) => <tr key={n.id} className="click" onClick={() => openClass(n.class_id, 'notes')}><td><b>{n.title}</b><div className="bc-sub">Lớp {n.class_name} · {NOTE_KIND[n.kind]} · {PRIORITY[n.priority]}</div></td><td className="bc-num">{n.due_date ? `Hạn ${fmtDate(n.due_date)}` : '—'}</td></tr>)}
                        </tbody></table></div>
                    )}
                </section>
                <section className="bc-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Chuyển lớp gần đây</h3><button className="bc-btn link sm" onClick={() => go('transfers')}>Xem tất cả</button></div>
                    {o.recent_transfers.length === 0 ? <Empty icon="swap" title="Chưa có học sinh chuyển lớp" /> : (
                        <div className="bc-tablewrap"><table className="bc-table" style={{ minWidth: 0 }}><tbody>
                        {o.recent_transfers.map((x) => <tr key={x.id}><td><b>{x.full_name}</b><div className="bc-sub">{x.from_name || '—'} → {x.to_name} · {x.reason}</div></td><td className="bc-num bc-sub">{fmtDateTime(x.created_at)}</td></tr>)}
                        </tbody></table></div>
                    )}
                </section>
            </div>
            {o.homeroom_reports_pending > 0 && <div className="bc-callout"><Icon n="info" /><div>Có <b>{o.homeroom_reports_pending}</b> báo cáo chủ nhiệm đang chờ Ban giám hiệu xem xét. Vào mục <b>Phê duyệt</b> trong menu để xử lý.</div></div>}
            <p className="bc-sub" style={{ margin: 0 }}>Dữ liệu tính theo năm học {meta.years.find((y) => y.id === scope.year_id)?.label}, học kỳ {scope.semester}.</p>
        </div>
    );
}