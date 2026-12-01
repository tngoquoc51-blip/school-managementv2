'use client';

import s from '../promotion.module.css';
import { api } from '../api';
import { num, pct } from '../format';
import { useLoad } from '../hooks';
import { autoTone, finalTone, rankTone, StackBar } from '../parts';
import type { TabKey } from '../types';
import { Card, Empty, ErrorBox, Ico, Pill, Ring, Skeleton } from '../ui';

interface Props { yearId: number; refreshKey: number; go: (t: TabKey, classId?: number) => void; openStudent: (id: number) => void; }

export default function OverviewView({ yearId, refreshKey, go, openStudent }: Props) {
    const { data, err, reload } = useLoad(() => api.overview(yearId), [yearId, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!data) return <Skeleton rows={8} />;
    const t = data.totals, p = data.progress;
    const maxRank = Math.max(1, ...Object.values(data.ranks));
    const rankColor: Record<string, string> = { 'Giỏi': '#10b981', 'Khá': '#0284c7', 'Trung bình': '#38bdf8', 'Yếu': '#f59e0b', 'Kém': '#f43f5e' };

    return (
        <div className={s.stack}>
            {(t.undecided > 0 || data.retake_pending > 0) && (
                <div className={s.alerts}>
                    {t.undecided > 0 && <button className={`${s.alert} ${s.alert_info}`} onClick={() => go('classes')}><span className={s.alertIc}><Ico name="flag" size={22} /></span><span><b>{t.undecided} học sinh chưa có quyết định</b><small>Mở từng lớp để áp dụng gợi ý hệ thống hoặc quyết định thủ công.</small></span><Ico name="chevR" /></button>}
                    {data.retake_pending > 0 && <button className={`${s.alert} ${s.alert_warn}`} onClick={() => go('retakes')}><span className={s.alertIc}><Ico name="repeat" size={22} /></span><span><b>{data.retake_pending} môn thi lại chưa có điểm</b><small>Nhập điểm thi lại để hệ thống tự cập nhật kết quả.</small></span><Ico name="chevR" /></button>}
                </div>
            )}

            <div className={s.kpis}>
                <div className={`${s.kpi} ${s.kpiSky}`}><small>Tổng học sinh</small><strong>{t.students}</strong><span className={s.kpiFoot}>{data.classes.filter((c) => c.total).length} lớp · năm học đang xét</span><span className={s.kpiIc}><Ico name="users" /></span></div>
                <button className={`${s.kpi} ${s.kpiGreen}`} onClick={() => go('classes')}><small>Đủ điều kiện</small><strong>{t.pass}</strong><span className={s.kpiFoot}>{pct(t.pass, t.students)}% tổng số</span><span className={s.kpiIc}><Ico name="success" /></span></button>
                <button className={`${s.kpi} ${s.kpiAmber}`} onClick={() => go('classes')}><small>Cần xem xét</small><strong>{t.review}</strong><span className={s.kpiFoot}>Học lực Yếu</span><span className={s.kpiIc}><Ico name="alert" /></span></button>
                <button className={`${s.kpi} ${s.kpiRose}`} onClick={() => go('classes')}><small>Ở lại lớp (theo hệ thống)</small><strong>{t.retain}</strong><span className={s.kpiFoot}>Học lực Kém / hạnh kiểm Chưa đạt</span><span className={s.kpiIc}><Ico name="stop" /></span></button>
                <div className={`${s.kpi} ${s.kpiViolet} ${s.kpiRing}`}><small>Tiến độ quyết định</small>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}><Ring value={pct(p.decided, p.students)} size={84} color="#0ea5e9" /><span className={s.kpiFoot}>{p.decided}/{p.students} học sinh<br />{p.classes_locked}/{p.classes_total} lớp đã khóa sổ</span></div></div>
            </div>

            <div className={s.grid2}>
                <Card title="Kết quả theo khối" icon="school">
                    {data.grades.map((g) => (
                        <div key={g.grade} style={{ margin: '12px 0' }}>
                            <div className={s.toolbar} style={{ justifyContent: 'space-between' }}><b style={{ fontSize: 17 }}>Khối {g.grade}</b><small className={s.muted}>{g.total} HS · đã quyết định {g.decided} ({pct(g.decided, g.total)}%)</small></div>
                            <StackBar pass={g.pass} review={g.review} retain={g.retain} />
                            <div className={s.chips} style={{ marginTop: 6 }}><Pill tone="good">Đủ điều kiện {g.pass}</Pill><Pill tone="warn">Xem xét {g.review}</Pill><Pill tone="bad">Ở lại {g.retain}</Pill></div>
                        </div>
                    ))}
                    <p className={s.legend}><i style={{ background: '#10b981' }} />Đủ điều kiện <i style={{ background: '#f59e0b' }} />Cần xem xét <i style={{ background: '#f43f5e' }} />Ở lại lớp</p>
                </Card>
                <Card title="Phân bố học lực toàn trường" icon="trend">
                    {Object.entries(data.ranks).map(([k, v]) => (
                        <div key={k} className={s.rankRow}><span>{k}</span><div className={s.progress}><i style={{ width: `${(v / maxRank) * 100}%`, background: rankColor[k] }} /></div><b>{v}</b></div>
                    ))}
                    <p className={s.muted}>Học lực tính từ điểm TB năm các môn tính điểm và điểm môn thấp nhất.</p>
                </Card>
            </div>

            <Card title="Tình hình từng lớp" icon="table" right={<button className={s.link} onClick={() => go('classes')}>Mở màn hình theo lớp</button>}>
                <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Lớp</th><th>GVCN</th><th className={s.r}>Sĩ số</th><th className={s.r}>TB lớp</th><th>Cơ cấu</th><th className={s.r}>Đã quyết định</th><th>Trạng thái</th><th /></tr></thead><tbody>
                {data.classes.filter((c) => c.total > 0).map((c) => (
                    <tr key={c.id}><td><b>{c.name}</b></td><td>{c.homeroom ?? '—'}</td><td className={s.r}>{c.total}</td><td className={s.r}>{num(c.gpa_avg)}</td>
                        <td style={{ minWidth: 150 }}><StackBar pass={c.pass} review={c.review} retain={c.retain} unknown={c.unknown} /></td>
                        <td className={s.r}>{c.decided}/{c.total}</td><td>{c.locked ? <Pill tone="violet">Đã khóa sổ</Pill> : c.decided === c.total ? <Pill tone="good">Sẵn sàng khóa</Pill> : <Pill tone="mute">Đang xét</Pill>}</td>
                        <td className={s.r}><button className={s.btnSoft} onClick={() => go('classes', c.id)}>Mở lớp</button></td></tr>
                ))}
                </tbody></table></div>
            </Card>

            <Card title={`Học sinh cần chú ý (${data.risk_total})`} icon="alert">
                {data.risk.length === 0 ? <Empty text="Không có học sinh nào thuộc diện cần xem xét hoặc ở lại lớp." icon="success" /> : (
                    <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Học sinh</th><th>Lớp</th><th className={s.r}>Điểm TB</th><th>Học lực</th><th>Hạnh kiểm</th><th className={s.r}>Môn &lt;5</th><th>Gợi ý</th><th>Quyết định</th></tr></thead><tbody>
                    {data.risk.map((r) => (
                        <tr key={r.student_id}><td><button className={s.rowBtn} onClick={() => openStudent(r.student_id)}>{r.full_name}</button><small className={s.sub}>{r.code}</small></td><td>{r.class_name}</td><td className={s.r}><b>{num(r.gpa)}</b></td>
                            <td><Pill tone={rankTone(r.rank)}>{r.rank ?? '—'}</Pill></td><td>{r.conduct ?? '—'}</td><td className={s.r}>{r.below5}</td>
                            <td><Pill tone={autoTone(r.auto)}>{r.auto === 'retain' ? 'Ở lại lớp' : 'Cần xem xét'}</Pill></td><td>{r.final ? <Pill tone={finalTone(r.final)}>{r.final === 'promote' ? 'Lên lớp' : r.final === 'retake' ? 'Thi lại' : 'Ở lại'}</Pill> : <Pill tone="mute">Chưa quyết định</Pill>}</td></tr>
                    ))}
                    </tbody></table></div>
                )}
            </Card>
        </div>
    );
}