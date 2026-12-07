'use client';

import s from '../bgh.module.css';
import { bghApi } from '../api';
import { Donut, Rank, Score, TrendLine } from '../components/bits';
import { Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { GRADE_COLORS, money, num, pc, score, SEM_LABEL } from '../format';
import { Bar, Card, Icon, Stat } from '../ui';

const LINKS = [
    { href: '/bgh', icon: 'dash', t: 'Bảng điều khiển BGH', d: 'Trang tổng hợp của Ban Giám hiệu' },
    { href: '/bgh/approvals', icon: 'check', t: 'Phê duyệt', d: 'Các đề nghị đang chờ BGH' },
];

export default function OverviewTab() {
    const c = useBgh(); const a = useLoad(() => bghApi.overview(c.scope), [c.scope.year_id, c.scope.semester]);
    const o = a.data; const k = o?.kpi;
    return (
        <Loading a={a} h={420}>
            {o && k && (
                <div className={s.stack}>
                    <section className={s.bgHero}>
                        <div>
                            <div className={s.eyebrow}>Báo cáo &amp; Thống kê · {SEM_LABEL[c.semester]}</div>
                            <h2>Năm học {o.year.label}</h2>
                            <p>Số liệu tổng hợp trực tiếp từ cơ sở dữ liệu nhà trường: {num(k.students)} học sinh, {k.classes} lớp, {k.homeroom_teachers} giáo viên chủ nhiệm. Bấm vào từng chỉ số để xem chi tiết.</p>
                            <div className={s.btnRow}>
                                {c.me.can_admin && <button className={`${s.btn} ${s.light}`} onClick={() => c.goTab('reports')}><Icon name="file" size={16} />Chốt báo cáo</button>}
                                <button className={`${s.btn} ${s.ghostLight}`} onClick={() => c.goTab('alerts')}><Icon name="alert" size={16} />{k.alerts} cảnh báo</button>
                            </div>
                        </div>
                        <div className={s.heroNums}>
                            <div className={s.heroNum}><b>{score(k.avg)}</b><span>ĐTB toàn trường</span></div>
                            <div className={s.heroNum}><b>{pc(k.good_pct)}</b><span>Khá – Giỏi</span></div>
                            <div className={s.heroNum}><b>{pc(k.collect_pct)}</b><span>Đã thu học phí</span></div>
                        </div>
                    </section>
                    <div className={s.stats}>
                        <Stat icon="users" tone="info" label="Học sinh" value={num(k.students)} sub={`${k.male} nam · ${k.students - k.male} nữ`} onClick={() => c.goTab('students')} />
                        <Stat icon="school" tone="info" label="Lớp / GVCN" value={`${k.classes} / ${k.homeroom_teachers}`} sub="Xem danh sách lớp" onClick={() => c.goTab('classes')} />
                        <Stat icon="award" tone="ok" label="Học lực Khá – Giỏi" value={pc(k.good_pct)} sub={`Yếu – Kém: ${pc(k.weak_pct)}`} onClick={() => c.goTab('academic')} />
                        <Stat icon="shield" tone="ok" label="Hạnh kiểm Tốt" value={pc(k.conduct_good_pct)} sub="Xem phân bố hạnh kiểm" onClick={() => c.goTab('conduct')} />
                        <Stat icon="wallet" tone={k.collect_pct >= 80 ? 'ok' : 'warn'} label="Đã thu / phải thu" value={`${money(k.paid)} / ${money(k.due)}`} sub={`${num(k.debtors)} học sinh còn nợ`} onClick={() => c.goTab('finance')} />
                        <Stat icon="alert" tone={k.alerts_high ? 'danger' : 'warn'} label="Cảnh báo" value={num(k.alerts)} sub={`${k.alerts_high} mức cao · ${k.watching} đang theo dõi`} onClick={() => c.goTab('alerts')} />
                    </div>
                    <div className={s.grid2}>
                        <Card title="Phân bố học lực" sub="Phân loại theo ĐTB và điểm môn thấp nhất"><Donut data={o.hl} kind="hl" centre={String(k.graded)} sub="học sinh có điểm" /></Card>
                        <Card title="Phân bố hạnh kiểm"><Donut data={o.hk} kind="hk" centre={pc(k.conduct_good_pct)} sub="hạnh kiểm Tốt" /></Card>
                    </div>
                    <div className={s.grid2}>
                        <Card title="Theo khối lớp" sub="Bấm để xem lớp của khối" flush>
                            <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Khối</th><th className={s.r}>Lớp</th><th className={s.r}>HS</th><th className={s.r}>ĐTB</th><th>Khá–Giỏi</th><th className={s.r}>Yếu–Kém</th></tr></thead><tbody>
                            {o.by_grade.map((g) => <tr key={g.grade} className={s.click} onClick={() => c.goTab('classes')}><td><span className={s.gradeTag} style={{ ['--gc' as string]: GRADE_COLORS[g.grade] }}>Khối {g.grade}</span></td><td className={s.r}>{g.classes}</td><td className={s.r}>{g.students}</td><td className={s.r}><Score v={g.avg} /></td><td style={{ minWidth: 130 }}><div className={s.hbar}><Bar value={g.good_pct} tone="ok" /><b>{pc(g.good_pct)}</b></div></td><td className={s.r}>{pc(g.weak_pct)}</td></tr>)}</tbody></table></div>
                        </Card>
                        <Card title="Xu hướng điểm trung bình qua các năm" sub="Cùng phạm vi học kỳ đang chọn"><TrendLine pts={o.trend.map((t) => ({ label: t.label, value: t.avg }))} /></Card>
                    </div>
                    <div className={s.grid2}>
                        <Card title="5 lớp có ĐTB cao nhất" flush>
                            <ul className={s.hitList} style={{ border: 0, borderRadius: 0 }}>{o.top_classes.map((x) => <li key={x.id}><button className={s.rowBtn} onClick={() => c.openClass(x.id)}><div className={s.rowLine}><span><Rank n={x.rank} /> <b>{x.name}</b> <span className={s.muted}>· {x.homeroom ?? '—'}</span></span><Score v={x.avg} /></div></button></li>)}</ul>
                        </Card>
                        <Card title="5 lớp cần quan tâm (ĐTB thấp nhất)" flush>
                            <ul className={s.hitList} style={{ border: 0, borderRadius: 0 }}>{o.bottom_classes.map((x) => <li key={x.id}><button className={s.rowBtn} onClick={() => c.openClass(x.id)}><div className={s.rowLine}><span><Rank n={x.rank} /> <b>{x.name}</b> <span className={s.muted}>· {x.homeroom ?? '—'}</span></span><span><Score v={x.avg} /> <span className={s.muted}>· yếu-kém {pc(x.weak_pct)}</span></span></div></button></li>)}</ul>
                        </Card>
                    </div>
                    <Card title="Cảnh báo cần xử lý" sub="Mức cao hiển thị trước" right={<button className={s.btn} onClick={() => c.goTab('alerts')}>Xem tất cả</button>}>
                        {o.alerts.length === 0 ? <span className={s.muted}>Không có cảnh báo.</span> : <ul className={s.alerts}>{o.alerts.map((x, i) => (
                            <li key={i}><button className={`${s.alert} ${x.level === 'high' ? s.lvHigh : s.lvMid}`} onClick={() => (x.student_id ? c.openStudent(x.student_id) : x.class_id && c.openClass(x.class_id))}><span className={`${s.alertIcon} ${x.level === 'high' ? s.al_danger : s.al_warn}`}><Icon name="alert" size={16} /></span><span><b>{x.title}</b><span className={s.sub}>{x.detail}</span></span></button></li>))}</ul>}
                    </Card>
                    <Card title="Liên kết nhanh">
                        <div className={s.linkTiles}>
                            {LINKS.map((l) => <a key={l.href} className={s.linkTile} href={l.href}><span className={s.tileIcon}><Icon name={l.icon} /></span><span><b>{l.t}</b><small>{l.d}</small></span></a>)}
                            <button className={s.linkTile} onClick={() => c.goTab('teachers')}><span className={s.tileIcon}><Icon name="users" /></span><span><b>Giáo viên chủ nhiệm</b><small>{k.homeroom_teachers} GVCN · kết quả từng lớp</small></span></button>
                            <button className={s.linkTile} onClick={() => c.goTab('watch')}><span className={s.tileIcon}><Icon name="eye" /></span><span><b>Học sinh đang theo dõi</b><small>{k.watching} học sinh</small></span></button>
                        </div>
                    </Card>
                </div>
            )}
        </Loading>
    );
}