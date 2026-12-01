'use client';

import { A } from '../../_lib/api';
import { ago, CAT_COLOR, fInt, fPct, fShortDate, PRIORITY_LABEL, PRIORITY_TONE, rate, until } from '../../_lib/format';
import { useReport } from '../../_lib/useReport';
import { Donut, LineChart, Ring } from '../charts';
import { useHub } from '../context';
import { Badge, Card, Empty, ErrorBox, Icon, Progress, Skeleton, Stat } from '../ui';
import { useNoticeActions } from '../useNoticeActions';

export function OverviewView({ unread }: { unread: number }) {
    const { version, openNotice, goTab, compose, quick } = useHub();
    const { run } = useNoticeActions();
    const { data: d, loading, error, reload } = useReport(() => A.overview(), [version]);
    if (loading && !d) return <Skeleton rows={4} h={110} />;
    if (error || !d) return <ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} />;
    const k = d.kpi;
    const colors = Object.fromEntries(d.categories.map((c: any) => [c.label, CAT_COLOR[c.key] || '#0ea5e9']));

    return (
        <div className="an-stack-y">
            <div className="an-quick">
                <button onClick={() => compose()}><span style={{ background: '#0284c7' }}><Icon n="edit" s={20} /></span><b>Soạn thông báo</b><small>Gửi chính thức tới GV, HS, phụ huynh</small></button>
                <button onClick={() => quick()}><span style={{ background: '#7c3aed' }}><Icon n="send" s={20} /></span><b>Tin nhanh</b><small>Nhắn 18 GVCN / giáo viên / học sinh</small></button>
                <button onClick={() => goTab('inbox')}><span style={{ background: '#059669' }}><Icon n="bell" s={20} /></span><b>Hộp thư đến</b><small>{unread ? `${unread} chưa đọc` : 'Đã đọc hết'}</small></button>
                <button onClick={() => goTab('homeroom')}><span style={{ background: '#d97706' }}><Icon n="users" s={20} /></span><b>GVCN &amp; Lớp</b><small>Theo dõi từng lớp, từng GVCN</small></button>
            </div>

            <div className="an-stats">
                <Stat icon="send" label="Đã gửi 30 ngày" value={fInt(k.sent_30d)} sub={`${fInt(k.sent_total)} thông báo đang hiển thị`} tone="sky" />
                <Stat icon="eye" label="Tỷ lệ đọc 30 ngày" value={fPct(k.read_rate)} sub={`${fInt(k.reads_30d)} / ${fInt(k.recipients_30d)} lượt`} tone={k.read_rate >= 70 ? 'ok' : 'warn'} />
                <Stat icon="note" label="Bản nháp" value={fInt(k.drafts)} sub={`${fInt(k.rejected)} bị từ chối`} tone="mute" />
                <Stat icon="clock" label="Hẹn giờ / chờ duyệt" value={`${fInt(k.scheduled)} / ${fInt(k.pending)}`} sub="sắp gửi · chờ Hiệu trưởng" tone="violet" />
            </div>

            <div className="an-grid-main">
                <Card title="14 ngày gần đây" icon="trendUp" sub="Số thông báo gửi và lượt đọc theo ngày">
                    <LineChart height={230} area={false} format={(v) => String(Math.round(v))} min={0}
                               series={[{ name: 'Lượt đọc', color: '#10b981', points: d.series.map((x: any) => ({ x: fShortDate(x.d), y: x.reads })) }, { name: 'Thông báo gửi', color: '#0ea5e9', points: d.series.map((x: any) => ({ x: fShortDate(x.d), y: x.sent })) }]} />
                </Card>
                <Card title="Theo chuyên mục" icon="layers" sub="30 ngày qua">
                    {d.categories.length ? <Donut data={d.categories.map((c: any) => ({ label: c.label, value: c.n }))} colors={colors} center={fInt(k.sent_30d)} sub="thông báo" /> : <Empty icon="bell" title="Chưa có thông báo" />}
                </Card>
            </div>

            <div className="an-grid2">
                <Card title="Cần nhắc lại" icon="alert" sub="Gửi trong 14 ngày, dưới 50% đã đọc">
                    {d.attention.length === 0 ? <p className="an-muted">Không có thông báo nào đọc thấp. 🎉</p> : (
                        <ul className="an-nlist">{d.attention.map((n: any) => {
                            const r = rate(n.reads_count, n.recipients_total);
                            return (
                                <li key={n.id}><div className="an-nlist-t" onClick={() => openNotice(n.id)}><b>{n.title}</b><small>{n.audience_label} · {ago(n.sent_at)}</small><div className="an-fill"><Progress value={r} tone="warn" /><b>{fPct(r)}</b></div></div>
                                    <button className="an-btn sm" onClick={() => run(n, 'remind', reload)}><Icon n="bell" s={13} />Nhắc lại</button></li>
                            );
                        })}</ul>
                    )}
                </Card>
                <Card title="Sắp gửi & chờ duyệt" icon="clock">
                    {d.upcoming.length + d.pending.length === 0 ? <p className="an-muted">Không có thông báo hẹn giờ hoặc chờ duyệt.</p> : (
                        <ul className="an-nlist">{[...d.upcoming, ...d.pending].map((n: any) => (
                            <li key={n.id}><div className="an-nlist-t" onClick={() => openNotice(n.id)}><b>{n.title}</b><small>{n.status === 'scheduled' ? `Hẹn gửi ${until(n.scheduled_at)}` : 'Chờ Hiệu trưởng duyệt'} · {n.audience_label}</small></div>
                                {n.status === 'scheduled' && <button className="an-btn sm ghost" onClick={() => run(n, 'send_now', reload)}><Icon n="send" s={13} />Gửi ngay</button>}</li>
                        ))}</ul>
                    )}
                </Card>
            </div>

            <Card title="Vừa gửi gần đây" icon="send" actions={<button className="an-btn sm ghost" onClick={() => goTab('notices')}>Xem tất cả</button>}>
                {d.recent.length === 0 ? <Empty icon="send" title="Chưa gửi thông báo nào" text="Bấm “Soạn thông báo” để gửi thông báo đầu tiên." action={<button className="an-btn" onClick={() => compose()}><Icon n="edit" s={15} />Soạn thông báo</button>} /> : (
                    <div className="an-recent">{d.recent.map((n: any) => {
                        const r = rate(n.reads_count, n.recipients_total);
                        return (
                            <button key={n.id} onClick={() => openNotice(n.id)}>
                                <Ring value={r} color={CAT_COLOR[n.category] || '#0ea5e9'} size={52}><b style={{ fontSize: 11 }}>{r == null ? '—' : `${Math.round(r)}%`}</b></Ring>
                                <span><b>{n.title}</b><small>{n.category_label} · {n.audience_label} · {ago(n.sent_at)}</small></span>
                                <Badge tone={PRIORITY_TONE[n.priority]}>{PRIORITY_LABEL[n.priority]}</Badge>
                            </button>
                        );
                    })}</div>
                )}
            </Card>
        </div>
    );
}