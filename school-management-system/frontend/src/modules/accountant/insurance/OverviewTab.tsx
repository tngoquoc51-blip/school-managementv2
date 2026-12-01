'use client';
import { useEffect, useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { ACTION, METHOD, fmtDateTime, fmtShortDay, logSummary, money, moneyShort, pct } from './format';
import { Bar, Empty, Icon, Ring, Skeleton } from './ui';
import type { Stats } from './types';

export default function OverviewTab() {
    const { campaign, tick, go, openRemind, canWrite } = useBh();
    const [s, setS] = useState<Stats | null>(null);
    const [err, setErr] = useState('');

    useEffect(() => {
        if (!campaign) return;
        let live = true;
        bApi.stats(campaign.id).then((d) => { if (live) { setS(d); setErr(''); } }).catch((e) => live && setErr(errMsg(e)));
        return () => { live = false; };
    }, [campaign, tick]);

    if (err) return <div className="bh-card"><div className="bh-callout bad"><Icon n="alert" /><div><b>Không tải được số liệu.</b> {err}</div></div></div>;
    if (!s || !campaign) return <div className="bh-card"><Skeleton rows={8} /></div>;

    const peakDay = Math.max(1, ...s.daily.map((d) => d.amount));
    const school = s.participation.school || 0;
    const stages = [
        { label: 'Chưa đóng đủ', n: s.pay.unpaid + s.pay.partial, go: () => go('enrollments', { pay_status: 'unpaid' }) },
        { label: 'Sẵn sàng nộp BHXH', n: s.cards.ready, go: () => go('submissions') },
        { label: 'Chờ BHXH cấp thẻ', n: s.cards.submitted, go: () => go('cards', { filter: 'waiting' }) },
        { label: 'Đã có thẻ', n: s.cards.issued, go: () => go('cards', { filter: 'issued' }) },
        { label: 'Đã giao học sinh', n: s.cards.handed, go: () => go('cards', { filter: 'handed' }) },
    ];
    const todos = [
        { n: s.alerts.unpaid, tone: 'bad', title: 'Học sinh chưa đóng đủ BHYT', hint: 'Gửi nhắc phụ huynh hoặc lập phiếu thu', act: () => (canWrite ? openRemind() : go('enrollments', { pay_status: 'unpaid' })) },
        { n: s.alerts.pending, tone: 'warn', title: 'Học sinh chưa quyết định tham gia', hint: 'Cần xác nhận: đóng qua trường, đã có thẻ khác hay không tham gia', act: () => go('enrollments', { participation: 'pending' }) },
        { n: s.alerts.missing_info, tone: 'warn', title: 'Hồ sơ thiếu số định danh hoặc nơi khám chữa bệnh', hint: 'Bổ sung để được đưa vào bảng kê nộp BHXH', act: () => go('enrollments', { missing: true }) },
        { n: s.cards.ready, tone: 'info', title: 'Hồ sơ đủ điều kiện nộp BHXH', hint: 'Đã đóng đủ, chưa nằm trong bảng kê nào', act: () => go('submissions') },
        { n: s.alerts.invoice_mismatch, tone: 'warn', title: 'Hóa đơn học phí lệch với mức BHYT', hint: 'Khoản BHYT trên hóa đơn khác số phải đóng theo hồ sơ', act: () => go('enrollments', { mismatch: true }) },
        { n: s.cards.expiring + s.cards.expired, tone: 'bad', title: 'Thẻ sắp hết hạn hoặc đã hết hạn', hint: 'Nhắc gia đình gia hạn để không gián đoạn quyền lợi', act: () => go('cards', { filter: s.cards.expired ? 'expired' : 'expiring' }) },
    ].filter((t) => t.n > 0);

    return (
        <div className="bh-stack">
            <section className="bh-hero">
                <Ring value={s.coverage_rate} size={170} stroke={15} label={`${s.coverage_rate}%`} sub="học sinh đã có bảo hiểm" />
                <div>
                    <h2>{s.covered.toLocaleString('vi-VN')} / {s.total.toLocaleString('vi-VN')} học sinh đã được bảo đảm quyền lợi BHYT</h2>
                    <p className="lead">Tính các em đã đóng đủ hoặc được ngân sách đóng, cùng {s.participation.other} em đã có thẻ từ nguồn khác. Chọn một bước bên dưới để xem danh sách học sinh đang ở bước đó.</p>
                    <div className="bh-pipe">
                        {stages.map((st) => (
                            <button key={st.label} onClick={st.go}>
                                <b>{st.n.toLocaleString('vi-VN')}</b><span>{st.label}</span>
                                <i><u style={{ width: `${pct(st.n, school || 1)}%` }} /></i>
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            <div className="bh-grid bh-g4">
                <div className="bh-card bh-kpi"><span className="ic c-pri"><Icon n="coin" size={22} /></span><div><div className="v">{moneyShort(s.money.expected)}</div><div className="l">Tổng phải thu ({school} học sinh)</div></div></div>
                <div className="bh-card bh-kpi"><span className="ic c-ok"><Icon n="check" size={22} /></span><div><div className="v">{moneyShort(s.money.collected)}</div><div className="l">Đã thu · {pct(s.money.collected, s.money.expected)}%</div></div></div>
                <div className="bh-card bh-kpi"><span className="ic c-bad"><Icon n="clock" size={22} /></span><div><div className="v">{moneyShort(s.money.outstanding)}</div><div className="l">Còn phải thu</div></div></div>
                <div className="bh-card bh-kpi"><span className="ic c-warn"><Icon n="card" size={22} /></span><div><div className="v">{s.cards.issued + s.cards.handed}</div><div className="l">Thẻ đã nhận từ BHXH</div></div></div>
            </div>

            <div className="bh-grid bh-g32">
                <section className="bh-card">
                    <div className="hd"><h3>Việc cần xử lý</h3>{canWrite && s.alerts.unpaid > 0 && <button className="bh-btn sm" onClick={openRemind}><Icon n="bell" /> Nhắc phụ huynh</button>}</div>
                    {todos.length === 0 ? (
                        <div className="bh-todo"><div className="ok-line"><Icon n="check" /> Không có việc tồn đọng. Mọi hồ sơ trong đợt này đã được xử lý.</div></div>
                    ) : (
                        <div className="bh-todo">
                            {todos.map((t) => (
                                <button key={t.title} onClick={t.act}>
                                    <span className={`n c-${t.tone}`}>{t.n.toLocaleString('vi-VN')}</span>
                                    <span className="t"><b>{t.title}</b><span>{t.hint}</span></span>
                                    <Icon n="right" />
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                <section className="bh-card">
                    <div className="hd"><h3>Thu tiền 14 ngày gần đây</h3><span className="bh-sub">{money(s.daily.reduce((a, d) => a + d.amount, 0))}</span></div>
                    <div className="bh-chart" role="img" aria-label="Biểu đồ số tiền thu BHYT theo ngày">
                        {s.daily.map((d) => (
                            <div key={d.date} className={`col${d.amount ? '' : ' zero'}`} title={`${fmtShortDay(d.date)}: ${money(d.amount)} (${d.count} phiếu)`}>
                                <i style={{ height: `${Math.max(2, (d.amount / peakDay) * 100)}%` }} />
                                <span>{fmtShortDay(d.date)}</span>
                            </div>
                        ))}
                    </div>
                    <p className="bh-sub" style={{ margin: '10px 0 0' }}>Chỉ tính phiếu thu BHYT lập trực tiếp trong module này. Khoản BHYT nằm trong hóa đơn đầu năm được tính theo thanh toán hóa đơn.</p>
                </section>
            </div>

            <div className="bh-grid bh-g2">
                <section className="bh-card">
                    <h3>Tỷ lệ có bảo hiểm theo khối</h3>
                    <div className="bh-rows">
                        {s.by_grade.map((g) => (
                            <div key={g.grade} className="bh-rowbar">
                                <b>Khối {g.grade}</b><Bar value={g.rate} tone={g.rate < 60 ? 'bad' : g.rate < 85 ? 'warn' : 'pri'} /><em>{g.rate}%</em>
                            </div>
                        ))}
                    </div>
                </section>
                <section className="bh-card">
                    <div className="hd"><h3>Lớp cần quan tâm</h3><span className="bh-sub">Tỷ lệ thấp nhất</span></div>
                    <div className="bh-rows">
                        {[...s.by_class].sort((a, b) => a.rate - b.rate).slice(0, 7).map((c) => (
                            <div key={c.class_id} className="bh-rowbar" title={`${c.covered}/${c.total} học sinh · còn thiếu ${money(c.due)}`}>
                                <b>{c.class_name}</b><Bar value={c.rate} tone={c.rate < 60 ? 'bad' : c.rate < 85 ? 'warn' : 'pri'} /><em>{c.rate}%</em>
                            </div>
                        ))}
                    </div>
                </section>
            </div>

            <div className="bh-grid bh-g2">
                <section className="bh-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Phiếu thu gần đây</h3><button className="bh-btn link sm" onClick={() => go('payments')}>Xem tất cả</button></div>
                    {s.recent_payments.length === 0 ? <Empty icon="wallet" title="Chưa có phiếu thu nào" hint="Phiếu thu lập ở tab Thu tiền sẽ hiện tại đây." /> : (
                        <div className="bh-tablewrap"><table className="bh-table" style={{ minWidth: 0 }}><tbody>
                        {s.recent_payments.map((p) => (
                            <tr key={p.id}><td><b>{p.full_name}</b><div className="bh-sub">{p.receipt_code} · {METHOD[p.method] || p.method}</div></td><td className="bh-num"><b>{money(p.amount)}</b><div className="bh-sub">{fmtDateTime(p.paid_at)}</div></td></tr>
                        ))}
                        </tbody></table></div>
                    )}
                </section>
                <section className="bh-card flush">
                    <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Hoạt động gần đây</h3><button className="bh-btn link sm" onClick={() => go('logs')}>Xem nhật ký</button></div>
                    {s.recent_logs.length === 0 ? <Empty icon="list" title="Chưa có hoạt động" /> : (
                        <div className="bh-tablewrap"><table className="bh-table" style={{ minWidth: 0 }}><tbody>
                        {s.recent_logs.map((l) => (
                            <tr key={l.id}><td><b>{ACTION[l.action] || l.action}</b><div className="bh-sub">{logSummary(l.detail) || '—'}</div></td><td className="bh-num"><span className="bh-sub">{l.actor}<br />{fmtDateTime(l.created_at)}</span></td></tr>
                        ))}
                        </tbody></table></div>
                    )}
                </section>
            </div>
        </div>
    );
}