'use client';

import { Badge, Btn, Card, Empty, Icon, Skeleton } from '../../admin/settings/ui';
import { Bars, Donut, HBars } from '../../admin/reports/charts';
import { ACTION, LEVELS, LEVEL_COLOR, ago, gcApi, nf, PageProps, sc, useData } from './api';
import { LevelBadge, Pct, Stat } from './shared';

export default function Overview({ ctx, go }: PageProps) {
    const { data: d, loading, err } = useData(() => gcApi.overview(ctx), [ctx.year_id, ctx.semester]);
    if (loading) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /><div>{err}</div></div>;
    const k = d.kpi;
    const lv = d.levels;
    return (
        <>
            <div className="gc-stats">
                <Stat icon="user" label="Học sinh" value={nf(k.students)} sub={`${k.classes} lớp`} />
                <Stat icon="check" tone="ok" label="Hoàn thành nhập điểm" value={`${k.completion}%`} sub={`${nf(k.filled)}/${nf(k.expected)} ô điểm`} />
                <Stat icon="award" tone="vio" label="Điểm TB toàn trường" value={nf(k.avg, 2)} sub={k.pass_rate != null ? `${k.pass_rate}% đạt ≥ 5.0` : 'Chưa có điểm'} />
                <Stat icon="star" label="Học lực Giỏi + Khá" value={nf(k.good)} sub={k.with_level ? `${Math.round((k.good * 100) / k.with_level)}% số HS đã xếp loại` : '—'} />
                <Stat icon="alert" tone={k.weak ? 'bad' : 'ok'} label="Yếu / Kém" value={nf(k.weak)} sub="cần theo dõi" />
            </div>

            {d.alerts.length > 0 && (
                <Card icon="bell" title="Cần xử lý" desc="Bấm để chuyển tới chức năng tương ứng">
                    <div className="gc-alerts">{d.alerts.map((a: any, i: number) => (
                        <div key={i} className={`gc-alert ${a.kind}`}><span className="dot" /><b>{a.text}</b><Btn onClick={() => go(a.tab)}>Xử lý</Btn></div>))}</div>
                </Card>
            )}

            <div className="gc-grid2" style={{ marginTop: 16 }}>
                <Card icon="clipboard" title="Học lực toàn trường" desc="Theo ĐTB các môn tính điểm + điểm thấp nhất (ngưỡng trong Cài đặt)">
                    <div className="gc-levels">
                        {[...LEVELS, 'Chưa đủ điểm'].map((l) => (
                            <div key={l} className="gc-lv" style={{ ['--c' as any]: LEVEL_COLOR[l] }}><small>{l}</small><b>{nf(lv[l] || 0)}</b><em>{k.students ? Math.round(((lv[l] || 0) * 100) / k.students) : 0}%</em></div>))}
                    </div>
                </Card>
                <Card icon="school" title="Phân bố học lực"><Donut data={LEVELS.map((l) => ({ label: l, value: lv[l] || 0, color: LEVEL_COLOR[l] }))} center={{ top: nf(k.with_level), bottom: 'HS xếp loại' }} /></Card>
            </div>

            <div className="gc-grid2">
                <Card icon="school" title="Điểm trung bình theo khối" desc="Bấm cột để xem xếp hạng khối">
                    <Bars data={d.by_grade.map((g: any) => ({ label: `Khối ${g.grade}`, value: g.avg ?? 0, grade: g.grade }))} height={190} fmt={(v) => v.toFixed(2)} max={10} onClick={() => go('ranking')} />
                </Card>
                <Card icon="award" title="Top 10 học sinh" desc="Đã đủ điểm tất cả các môn">
                    {d.top.length ? <div style={{ display: 'grid', gap: 8 }}>{d.top.map((s: any, i: number) => (
                        <div key={s.id} style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer' }} onClick={() => go('students', { student_id: s.id, q: s.name })}>
                            <span className={`gc-rank ${i < 3 ? 'r' + (i + 1) : ''}`}>{i + 1}</span><span style={{ flex: 1 }}><b style={{ fontSize: 13 }}>{s.name}</b><small style={{ display: 'block', color: 'var(--st-muted)', fontSize: 11.5 }}>Lớp {s.class}</small></span><b>{sc(s.avg)}</b></div>))}</div> : <Empty icon="award" text="Chưa có học sinh nào đủ điểm" />}
                </Card>
            </div>

            <Card icon="school" title="Kết quả theo lớp" desc="Bấm một dòng để mở bảng điểm lớp" flush>
                <div className="st-tw gc-scroll" style={{ maxHeight: 460 }}><table className="st-table gc-tbl">
                    <thead><tr><th>Lớp</th><th>GVCN</th><th className="c">Sĩ số</th><th className="c">ĐTB</th><th>Học lực</th><th>Tiến độ nhập</th></tr></thead>
                    <tbody>{d.by_class.map((c: any) => {
                        const tot = LEVELS.reduce((a, l) => a + (c[l] || 0), 0) || 1;
                        return (
                            <tr key={c.id} className="click" onClick={() => go('book', { class_id: c.id })}>
                                <td><b>{c.name}</b></td><td>{c.homeroom || '—'}</td><td className="c">{c.students}</td><td className="c"><b>{c.avg != null ? sc(c.avg) : '—'}</b></td>
                                <td><div className="gc-stacked" title={LEVELS.map((l) => `${l}: ${c[l] || 0}`).join(' · ')}>{LEVELS.map((l) => c[l] ? <i key={l} style={{ width: `${(c[l] * 100) / tot}%`, background: LEVEL_COLOR[l] }} /> : null)}</div></td>
                                <td><Pct v={c.completion} /></td>
                            </tr>);
                    })}</tbody>
                </table></div>
            </Card>

            <div className="gc-grid2" style={{ marginTop: 16 }}>
                <Card icon="file" title="Kết quả theo môn" desc="ĐTB và tỷ lệ đạt (≥ 5.0 / Đạt)" flush>
                    <div className="st-tw"><table className="st-table gc-tbl">
                        <thead><tr><th>Môn</th><th className="c">ĐTB</th><th className="c">Tỷ lệ đạt</th><th>Phân bố điểm</th><th>Nhập</th></tr></thead>
                        <tbody>{d.by_subject.map((s: any) => {
                            const t = s.b.reduce((a: number, b: number) => a + b, 0) || 1; const cols = ['#d6403a', '#e8742a', '#c98a00', '#0b6fc2', '#0e9f8e'];
                            return (<tr key={s.id}><td><b>{s.name}</b>{s.kind === 'pass' && <small style={{ color: 'var(--st-muted)' }}> · nhận xét</small>}</td><td className="c">{s.avg != null ? sc(s.avg) : '—'}</td><td className="c">{s.pass_rate != null ? `${s.pass_rate}%` : '—'}</td>
                                <td>{s.kind === 'score' ? <div className="gc-stacked" title="<3.5 · 3.5–5 · 5–6.5 · 6.5–8 · ≥8">{s.b.map((n: number, i: number) => n ? <i key={i} style={{ width: `${(n * 100) / t}%`, background: cols[i] }} /> : null)}</div> : '—'}</td><td><Pct v={s.completion} /></td></tr>);
                        })}</tbody>
                    </table></div>
                </Card>
                <Card icon="file" title="Hoạt động gần đây" actions={<Btn onClick={() => go('history')}>Xem nhật ký</Btn>}>
                    {d.recent.length ? <div style={{ display: 'grid', gap: 10 }}>{d.recent.map((h: any) => {
                        const [l, kd] = ACTION[h.action] || [h.action, ''];
                        return <div key={h.id} style={{ fontSize: 13 }}><Badge kind={kd as any}>{l}</Badge> <b>{h.student || ''}</b> {h.subject ? `· ${h.subject}` : ''} {h.field ? <>({String(h.field).toUpperCase()}: {h.old_value ?? '–'} → <b>{h.new_value ?? '–'}</b>)</> : null}<small style={{ display: 'block', color: 'var(--st-muted)' }}>{h.actor_name} · {ago(h.created_at)}</small></div>;
                    })}</div> : <Empty icon="file" text="Chưa có thay đổi điểm nào được ghi nhận" />}
                </Card>
            </div>
        </>
    );
}