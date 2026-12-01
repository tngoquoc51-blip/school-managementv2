'use client';

import { useEffect } from 'react';
import s from '../acc.module.css';
import { accApi } from '../api';
import { useAcc } from '../ctx';
import { METHOD, fmtDT, pct, rateTone, short, vnd } from '../format';
import type { Overview } from '../types';
import { Bar, Card, Chip, Donut, Empty, ErrorBox, Icon, Skeleton, Stat, TrendChart, useAsync } from '../ui';
import { P_STATUS } from '../format';

export default function OverviewTab() {
    const acc = useAcc(); const st = useAsync<Overview>();
    const load = () => st.run(() => accApi.overview(acc.yearId));
    useEffect(() => { load(); }, [acc.yearId, acc.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    if (!d) return <div className={s.stack}><Skeleton h={110} /><Skeleton h={300} /><Skeleton h={220} /></div>;
    const k = d.kpi; const target = d.target_rate;
    const tone = rateTone(k.rate, target);

    return (
        <div className={s.stack}>
            <section className={s.hero}>
                <div className={s.heroMain}>
                    <span className={s.eyebrow}>Năm học {d.year?.label} · Cập nhật từ cơ sở dữ liệu</span>
                    <h2>Tỷ lệ thu <b>{pct(k.rate)}</b></h2>
                    <p>Đã thu <b>{vnd(k.collected)}</b> trên tổng phải thu <b>{vnd(k.expected)}</b>. {k.rate >= target ? 'Đã đạt mục tiêu của nhà trường.' : `Còn thiếu ${pct(target - k.rate)} để đạt mục tiêu ${target}%.`}</p>
                    <Bar value={k.rate} tone={tone} target={target} />
                    <div className={s.heroFoot}><span>Mục tiêu {target}%</span><span>Còn phải thu {vnd(k.balance)}</span></div>
                </div>
                <div className={s.heroSide}>
                    <button className={`${s.btn} ${s.light}`} onClick={() => acc.collect()}><Icon name="coin" size={16} /> Lập phiếu thu</button>
                    <button className={`${s.btn} ${s.ghostLight}`} onClick={() => acc.goTab('debts', 'overdue')}><Icon name="alert" size={16} /> Xem công nợ quá hạn</button>
                    <button className={`${s.btn} ${s.ghostLight}`} onClick={() => acc.goTab('cashbook')}><Icon name="lock" size={16} /> Chốt quỹ hôm nay</button>
                </div>
            </section>

            <div className={s.stats}>
                <Stat icon="wallet" tone="ok" label="Đã thu" value={short(k.collected) + 'đ'} sub={`${k.paid_invoices}/${k.invoices} hóa đơn đã đủ`} onClick={() => acc.goTab('payments')} />
                <Stat icon="coin" tone="warn" label="Còn phải thu" value={short(k.balance) + 'đ'} sub={`${k.owing_students} học sinh còn nợ`} onClick={() => acc.goTab('debts')} />
                <Stat icon="alert" tone="danger" label="Nợ quá hạn" value={short(k.overdue) + 'đ'} sub={`${k.overdue_students} HS · ${k.overdue_inv} hóa đơn`} onClick={() => acc.goTab('debts', 'overdue')} />
                <Stat icon="clock" tone="info" label="Chờ xác nhận" value={`${k.pending_count} phiếu`} sub={vnd(k.pending_amount)} onClick={() => acc.goTab('payments', 'pending')} />
                <Stat icon="receipt" tone="ok" label="Thu hôm nay" value={short(k.today_amount) + 'đ'} sub={`${k.today_count} phiếu · tháng này ${short(k.month_amount)}đ`} onClick={() => acc.goTab('cashbook')} />
                <Stat icon="gift" tone="info" label="Miễn giảm" value={`${k.waivers} học sinh`} sub={`Đã giảm ${short(k.discount)}đ`} onClick={() => acc.goTab('waivers')} />
            </div>

            <div className={s.grid2}>
                <Card title="Thu theo tháng" sub="Cột: tiền đã thu · Đường: tiền hóa đơn phát hành" right={<Chip tone="info">12 tháng năm học</Chip>}>
                    <TrendChart data={d.trend} />
                    <div className={s.legendRow}><span><i className={s.dot0} /> Đã thu</span><span><i className={s.dotLine} /> Phát hành</span></div>
                </Card>
                <Card title="Thông báo hệ thống" sub={`${d.alerts.length} mục cần chú ý`}>
                    {d.alerts.length === 0 ? <Empty icon="check" title="Không có cảnh báo" hint="Mọi chỉ số đang ổn định." /> : (
                        <ul className={s.alerts}>{d.alerts.map((a, i) => (
                            <li key={i}><button className={`${s.alert} ${s['al_' + a.level]}`} onClick={() => acc.goTab(a.tab, a.filter)}>
                                <span className={s.alertIcon}><Icon name={a.icon} size={18} /></span><span><b>{a.title}</b><small>{a.detail}</small></span><Icon name="arrow" size={15} />
                            </button></li>
                        ))}</ul>
                    )}
                </Card>
            </div>

            <div className={s.grid3}>
                <Card title="Hình thức thanh toán" sub="Tiền đã thu theo kênh"><Donut rows={d.by_method.map((m) => ({ label: m.label, value: m.amount }))} center={short(k.collected)} sub="đã thu" /></Card>
                <Card title="Theo nhóm khoản thu" sub="Tỷ lệ thu (phân bổ theo hóa đơn)">
                    {d.by_category.map((c) => <div key={c.key} className={s.hrow}><div><b>{c.label}</b><small>{short(c.collected)} / {short(c.expected)}đ</small></div><div className={s.hbar}><Bar value={c.rate} tone={rateTone(c.rate, target)} /><em>{pct(c.rate)}</em></div></div>)}
                </Card>
                <Card title="Tuổi nợ quá hạn" sub="Số tiền còn nợ theo thời gian quá hạn">
                    {d.aging.map((a, i) => { const mx = Math.max(1, ...d.aging.map((x) => x.amount)); return <div key={a.key} className={s.hrow}><div><b>{a.label}</b><small>{a.invoices} hóa đơn</small></div><div className={s.hbar}><Bar value={(a.amount / mx) * 100} tone={i < 2 ? 'warn' : 'danger'} /><em>{short(a.amount)}</em></div></div>; })}
                </Card>
            </div>

            <div className={s.grid2}>
                <Card title="Tiến độ theo khối" sub="So với mục tiêu thu" right={<button className={s.link} onClick={() => acc.goTab('classes')}>Xem theo lớp →</button>}>
                    {d.by_grade.map((g) => <div key={g.grade} className={s.hrow}><div><b>Khối {g.grade}</b><small>{g.students} học sinh · còn nợ {short(g.balance)}đ</small></div><div className={s.hbar}><Bar value={g.rate} tone={rateTone(g.rate, target)} target={target} /><em>{pct(g.rate)}</em></div></div>)}
                    <div className={s.divider} />
                    {d.by_term.map((t) => <div key={t.term} className={s.hrow}><div><b>{t.label}</b><small>{short(t.collected)} / {short(t.expected)}đ</small></div><div className={s.hbar}><Bar value={t.rate} tone={rateTone(t.rate, target)} target={target} /><em>{pct(t.rate)}</em></div></div>)}
                </Card>
                <Card title="Lớp cần đôn đốc" sub="5 lớp có tỷ lệ thu thấp nhất — liên hệ GVCN">
                    {d.lowest_classes.length === 0 ? <Empty title="Chưa có dữ liệu lớp" /> : d.lowest_classes.map((c) => (
                        <div key={c.id} className={s.rowLine}><div><b>Lớp {c.name}</b><small>GVCN {c.homeroom ?? '—'} · {c.owing}/{c.students} HS còn nợ</small></div><div className={s.rowEnd}><b>{pct(c.rate)}</b><Chip tone={rateTone(c.rate, target)}>{vnd(c.balance)}</Chip></div></div>
                    ))}
                </Card>
            </div>

            <div className={s.grid2}>
                <Card title="Học sinh nợ nhiều nhất" right={<button className={s.link} onClick={() => acc.goTab('debts')}>Tất cả công nợ →</button>} flush>
                    <table className={s.table}><thead><tr><th>Học sinh</th><th>Lớp</th><th className={s.r}>Còn nợ</th><th className={s.r}>Quá hạn</th></tr></thead>
                        <tbody>{d.top_debtors.map((r) => <tr key={r.id} className={s.click} onClick={() => acc.openStudent(r.id)}><td><b>{r.full_name}</b><small className={s.sub}>{r.code}</small></td><td>{r.class_name ?? '—'}</td><td className={`${s.r} ${s.neg}`}><b>{vnd(r.balance)}</b></td><td className={s.r}>{r.days_overdue ? r.days_overdue + ' ngày' : '—'}</td></tr>)}</tbody></table>
                </Card>
                <Card title="Thu gần đây" right={<button className={s.link} onClick={() => acc.goTab('payments')}>Tất cả phiếu thu →</button>} flush>
                    <table className={s.table}><thead><tr><th>Học sinh</th><th>Hình thức</th><th className={s.r}>Số tiền</th><th>Trạng thái</th></tr></thead>
                        <tbody>{d.recent.map((r) => <tr key={r.id} className={s.click} onClick={() => acc.openStudent(r.student_id)}><td><b>{r.student}</b><small className={s.sub}>{fmtDT(r.paid_at)}</small></td><td>{METHOD[r.method] ?? r.method}</td><td className={s.r}><b>{vnd(r.amount)}</b></td><td><Chip tone={P_STATUS[r.status]?.tone ?? 'mute'}>{P_STATUS[r.status]?.label ?? r.status}</Chip></td></tr>)}</tbody></table>
                </Card>
            </div>
        </div>
    );
}