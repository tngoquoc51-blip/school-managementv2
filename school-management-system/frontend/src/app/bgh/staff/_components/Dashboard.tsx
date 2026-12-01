'use client';

import type { Options, Stats } from '../_lib/types';
import { CAT_COLOR, daysLeftText, daysTone, dmy, P, RATING_COLOR, hm } from '../_lib/util';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

interface Props { stats: Stats | null; opts: Options; loading: boolean; onOpen: (id: number) => void; onGo: (v: string, flag?: string) => void; onSync: () => void }

const Kpi = ({ icon, label, value, sub, tone, onClick }: { icon: string; label: string; value: string | number; sub?: string; tone: string; onClick?: () => void }) => (
    <button className={`hr-kpi ${tone}`} onClick={onClick}><span className="hr-kpi-ic"><Icon n={icon} s={20} /></span><div><small>{label}</small><b>{value}</b>{sub && <em>{sub}</em>}</div></button>
);

function Donut({ data, colors, total }: { data: [string, number][]; colors: string[]; total: number }) {
    const R = 46, C = 2 * Math.PI * R;
    let off = 0;
    return (
        <svg viewBox="0 0 120 120" className="hr-donut" role="img" aria-label="Biểu đồ tròn">
            <circle cx="60" cy="60" r={R} fill="none" stroke="#e2e8f0" strokeWidth="16" />
            {data.map(([k, v], i) => {
                const len = total ? (v / total) * C : 0;
                const el = <circle key={k} cx="60" cy="60" r={R} fill="none" stroke={colors[i % colors.length]} strokeWidth="16" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />;
                off += len;
                return el;
            })}
            <text x="60" y="58" textAnchor="middle" fontSize="20" fontWeight="800" fill="#0f172a">{total}</text>
            <text x="60" y="74" textAnchor="middle" fontSize="9.5" fill="#64748b">nhân sự</text>
        </svg>
    );
}

const Bars = ({ data, color, total }: { data: [string, number][]; color: (k: string) => string; total: number }) => (
    <div className="hr-bars">{data.map(([k, v]) => <div key={k}><span title={k}>{k}</span><i><u style={{ width: `${(v / Math.max(1, total)) * 100}%`, background: color(k) }} /></i><b>{v}</b></div>)}</div>
);

export default function Dashboard({ stats, opts, loading, onOpen, onGo, onSync }: Props) {
    if (!stats) return <Skel rows={4} h={110} />;
    const gender = Object.entries(stats.by_gender);
    const alerts = stats.contracts.length + stats.certs.length + stats.retiring.length + (stats.incomplete ? 1 : 0) + (stats.pending_leaves ? 1 : 0);
    const ratingTotal = Object.values(stats.ratings).reduce((a, b) => a + Number(b), 0);

    return (
        <div className={`hr-dash${loading ? ' busy' : ''}`}>
            <div className="hr-kpis">
                <Kpi icon="users" label="Tổng nhân sự" value={stats.total} sub={`${stats.teachers} giáo viên · ${stats.bgh} BGH · ${stats.staff} nhân viên`} tone="indigo" onClick={() => onGo('directory')} />
                <Kpi icon="cal" label="Vắng hôm nay" value={stats.on_leave_today} sub={stats.on_leave_today ? 'đang nghỉ có phép' : 'đi làm đầy đủ'} tone="sky" onClick={() => onGo('directory', 'on_leave')} />
                <Kpi icon="task" label="Đơn nghỉ chờ duyệt" value={stats.pending_leaves} sub={stats.pending_leaves ? 'cần xử lý' : 'không có đơn tồn'} tone={stats.pending_leaves ? 'amber' : 'green'} onClick={() => onGo('leaves')} />
                <Kpi icon="doc" label="Hợp đồng sắp hết hạn" value={stats.contracts_expiring} sub={`${stats.no_contract} người chưa có hợp đồng`} tone={stats.contracts_expiring ? 'rose' : 'teal'} onClick={() => onGo('contracts')} />
                <Kpi icon="clock" label="Thâm niên trung bình" value={`${stats.avg_tenure} năm`} sub={`${stats.new_this_year} người mới trong năm`} tone="violet" />
                <Kpi icon="shield" label="Hồ sơ đầy đủ" value={`${stats.completeness}%`} sub={stats.incomplete ? `${stats.incomplete} hồ sơ còn thiếu` : 'đầy đủ 100%'} tone="green" onClick={() => onGo('directory', 'incomplete')} />
            </div>

            <div className="hr-dash-grid">
                <div className="hr-col">
                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="alert" s={17} />Cảnh báo cần xử lý</span><small>{alerts} mục</small></h4>
                        {alerts === 0 ? <Empty icon="check" title="Không có cảnh báo" text="Hợp đồng, chứng chỉ và hồ sơ đều ổn." /> : (
                            <div className="hr-todo">
                                {stats.pending_leaves > 0 && <button onClick={() => onGo('leaves')}><Badge tone="warn">Nghỉ phép</Badge><span>{stats.pending_leaves} đơn nghỉ đang chờ Ban Giám hiệu duyệt</span><Icon n="chevR" s={15} /></button>}
                                {stats.contracts.map((c) => <button key={`c${c.id}`} onClick={() => onOpen(c.employee_id)}><Badge tone={daysTone(c.days_left)}>Hợp đồng</Badge><span>{c.full_name}<small>{opts.contract_types[c.type]} · hết hạn {dmy(c.end_date)} · {daysLeftText(c.days_left)}</small></span><Icon n="chevR" s={15} /></button>)}
                                {stats.certs.map((c) => <button key={`s${c.id}`} onClick={() => onOpen(c.employee_id)}><Badge tone="sky">Chứng chỉ</Badge><span>{c.full_name}<small>{c.title} · hết hạn {dmy(c.expires_at)}</small></span><Icon n="chevR" s={15} /></button>)}
                                {stats.retiring.map((r) => <button key={`r${r.id}`} onClick={() => onOpen(r.id)}><Badge tone="mut">Nghỉ hưu</Badge><span>{r.full_name}<small>{r.position} · dự kiến {dmy(r.retire_date)}</small></span><Icon n="chevR" s={15} /></button>)}
                                {stats.incomplete > 0 && <button onClick={() => onGo('directory', 'incomplete')}><Badge tone="warn">Hồ sơ</Badge><span>{stats.incomplete} hồ sơ chưa đầy đủ thông tin cá nhân / liên hệ</span><Icon n="chevR" s={15} /></button>}
                            </div>
                        )}
                    </section>

                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="user" s={17} />Vắng mặt hôm nay</span><button className="hr-link" onClick={() => onGo('leaves')}>Xem lịch nghỉ</button></h4>
                        {stats.absent.length === 0 ? <Empty icon="sparkle" title="Hôm nay không ai nghỉ" /> : (
                            <div className="hr-absent">{stats.absent.map((a) => (
                                <button key={a.id} onClick={() => onOpen(a.id)}><Avatar name={a.full_name} size={34} /><span><b>{a.full_name}</b><small>{a.department} · {a.type ? opts.leave_types[a.type] : ''}{a.to_date ? ` · đến ${dmy(a.to_date)}` : ''}</small></span></button>
                            ))}</div>
                        )}
                    </section>

                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="building" s={17} />Nhân sự theo tổ / bộ phận</span><button className="hr-link" onClick={() => onGo('departments')}>Chi tiết</button></h4>
                        <Bars data={Object.entries(stats.by_department)} color={() => '#0284c7'} total={Math.max(...Object.values(stats.by_department), 1)} />
                    </section>
                </div>

                <div className="hr-col">
                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="users" s={17} />Cơ cấu nhân sự</span></h4>
                        <div className="hr-donut-row">
                            <Donut data={Object.entries(stats.by_category).map(([k, v]) => [opts.categories[k] ?? k, Number(v)])} colors={Object.keys(stats.by_category).map((k) => CAT_COLOR[k] ?? '#94a3b8')} total={stats.total} />
                            <ul className="hr-legend">{Object.entries(stats.by_category).map(([k, v]) => <li key={k}><i style={{ background: CAT_COLOR[k] }} />{opts.categories[k]}<b>{v}</b></li>)}</ul>
                        </div>
                        <div className="hr-chips">{Object.entries(stats.by_employment).map(([k, v]) => <span key={k}>{opts.employment_types[k] ?? k}: <b>{v}</b></span>)}</div>
                    </section>

                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="chart" s={17} />Giới tính · Độ tuổi</span></h4>
                        <div className="hr-twin">
                            <Bars data={gender} color={(k) => (k === 'Nam' ? '#0284c7' : k === 'Nữ' ? '#e11d48' : '#94a3b8')} total={stats.total} />
                            <Bars data={Object.entries(stats.by_age)} color={() => '#0891b2'} total={Math.max(...Object.values(stats.by_age), 1)} />
                        </div>
                    </section>

                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="book" s={17} />Trình độ chuyên môn</span></h4>
                        <Bars data={Object.entries(stats.by_degree).sort((a, b) => b[1] - a[1])} color={() => '#7c3aed'} total={Math.max(...Object.values(stats.by_degree), 1)} />
                    </section>

                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="award" s={17} />Xếp loại năm học {stats.school_year}</span><button className="hr-link" onClick={() => onGo('evaluations')}>Đánh giá</button></h4>
                        {ratingTotal === 0 ? <Empty icon="star" title="Chưa có đánh giá cả năm" /> : (
                            <div className="hr-ratebar">
                                <div>{Object.keys(opts.ratings).map((k) => stats.ratings[k] ? <i key={k} style={{ flex: stats.ratings[k], background: RATING_COLOR[k] }} title={`${opts.ratings[k]}: ${stats.ratings[k]}`} /> : null)}</div>
                                <ul className="hr-legend">{Object.entries(opts.ratings).map(([k, l]) => <li key={k}><i style={{ background: RATING_COLOR[k] }} />{l}<b>{stats.ratings[k] ?? 0}</b></li>)}</ul>
                            </div>
                        )}
                    </section>

                    <section className="hr-card">
                        <h4 className="hr-h"><span><Icon n="history" s={17} />Hoạt động gần đây</span><button className="hr-link" onClick={onSync}>Đồng bộ</button></h4>
                        {stats.recent.length ? (
                            <ul className="hr-feed">{stats.recent.map((a) => <li key={a.id}><Avatar name={a.user_name || 'HT'} size={26} /><div><span>{a.message}</span><small>{a.full_name ? `${a.full_name} · ` : ''}{a.user_name} · {dmy(P(a.created_at))} {hm(P(a.created_at))}</small></div></li>)}</ul>
                        ) : <Empty title="Chưa có hoạt động" />}
                    </section>
                </div>
            </div>
        </div>
    );
}