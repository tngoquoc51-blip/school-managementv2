'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import { Badge, ErrorState, timeAgo } from '@/modules/admin/categories/components/ui';
import s from '../notices.module.css';
import { noticeApi } from '../noticeApi';
import { CATEGORY_META, PRIORITY_META, STATUS_META, categoryOf } from '../constants';
import type { Notice, Overview } from '../types';
import NIcon from '../components/NIcon';
import { Donut, MiniBars, RateBar } from '../components/Charts';

interface Props { refreshKey: number; onOpenNotice: (id: number) => void; onGo: (view: 'inbox' | 'compose' | 'learning', status?: string) => void }

function NoticeRow({ n, onOpen, extra }: { n: Notice; onOpen: (id: number) => void; extra?: string }) {
    const m = categoryOf(n.category);
    return (
        <button type="button" className={s.rowItem} onClick={() => onOpen(n.id)}>
            <span className={s.catDot} style={{ background: m.color }}><NIcon name={m.icon} size={18} /></span>
            <div><b>{n.title}</b><small>{extra ?? `${n.recipients_count.toLocaleString('vi-VN')} người nhận · ${timeAgo(n.sent_at ?? n.created_at)}`}</small></div>
            <Badge tone={PRIORITY_META[n.priority].tone}>{PRIORITY_META[n.priority].label}</Badge>
        </button>
    );
}

export default function OverviewView({ refreshKey, onOpenNotice, onGo }: Props) {
    const [d, setD] = useState<Overview | null>(null);
    const [err, setErr] = useState<string | null>(null);

    const load = useCallback(() => {
        setErr(null);
        noticeApi.overview().then(setD).catch((e) => setErr(getErrorMessage(e)));
    }, []);
    useEffect(load, [load, refreshKey]);

    if (err) return <ErrorState message={err} onRetry={load} />;
    if (!d) return <div className={s.empty}>Đang tải tổng quan…</div>;

    const catData = d.by_category.map((x) => ({ label: x.label, value: x.count, color: CATEGORY_META[x.key]?.color ?? '#64748b' }));
    const ackPct = d.ack.total ? Math.round((d.ack.done / d.ack.total) * 100) : 0;

    return (
        <>
            <div className={s.kpis}>
                <button type="button" className={`${s.kpi} ${s.kpiBtn}`} style={{ '--k': '#059669' } as React.CSSProperties} onClick={() => onGo('inbox', 'sent')}>
                    <small>Đã gửi (30 ngày)</small><strong>{d.sent_30d}</strong><span>{d.counts.sent} thông báo đang hiệu lực</span>
                </button>
                <div className={s.kpi} style={{ '--k': '#0b6aa2' } as React.CSSProperties}>
                    <small>Tỷ lệ đã đọc</small><strong>{d.read_rate}%</strong><span>trên {d.deliveries.toLocaleString('vi-VN')} lượt gửi</span>
                </div>
                <div className={s.kpi} style={{ '--k': '#7c3aed' } as React.CSSProperties}>
                    <small>Xác nhận đã nhận</small><strong>{ackPct}%</strong><span>{d.ack.done.toLocaleString('vi-VN')} / {d.ack.total.toLocaleString('vi-VN')} yêu cầu xác nhận</span>
                </div>
                <button type="button" className={`${s.kpi} ${s.kpiBtn}`} style={{ '--k': '#d97706' } as React.CSSProperties} onClick={() => onGo('inbox', 'scheduled')}>
                    <small>Chờ gửi / bản nháp</small><strong>{d.counts.scheduled + d.counts.draft}</strong><span>{d.counts.scheduled} lên lịch · {d.counts.draft} nháp</span>
                </button>
            </div>

            <div className={s.grid2}>
                <section className={s.card}>
                    <h3><NIcon name="trendUp" /> Thông báo gửi theo ngày <em>14 ngày gần nhất</em></h3>
                    <MiniBars data={d.daily} />
                </section>
                <section className={s.card}>
                    <h3><NIcon name="layers" /> Theo nhóm nội dung</h3>
                    {catData.length ? <Donut data={catData} center={String(catData.reduce((a, x) => a + x.value, 0))} sub="thông báo" /> : <div className={s.empty}>Chưa có thông báo đã gửi.</div>}
                </section>
            </div>

            <div className={s.grid3}>
                <section className={s.card}>
                    <h3><NIcon name="alert" /> Cần chú ý <em>đọc thấp / chưa xác nhận</em></h3>
                    <div className={s.rowList}>
                        {d.attention.length === 0 && <div className={s.empty}>Không có thông báo nào cần nhắc.</div>}
                        {d.attention.map((n) => <NoticeRow key={n.id} n={n} onOpen={onOpenNotice} extra={`Đã đọc ${n.read_rate}% · ${n.recipients_count} người nhận`} />)}
                    </div>
                </section>
                <section className={s.card}>
                    <h3><NIcon name="calendar" /> Sắp gửi</h3>
                    <div className={s.rowList}>
                        {d.upcoming.length === 0 && <div className={s.empty}>Chưa có thông báo lên lịch.</div>}
                        {d.upcoming.map((n) => <NoticeRow key={n.id} n={n} onOpen={onOpenNotice} extra={`Gửi lúc ${n.scheduled_at?.replace(' ', ' · ').slice(0, 18) ?? '—'}`} />)}
                    </div>
                </section>
                <section className={s.card}>
                    <h3><NIcon name="users" /> Lớp đọc thấp nhất</h3>
                    {d.low_classes.length === 0 && <div className={s.empty}>Chưa có dữ liệu.</div>}
                    {d.low_classes.map((x) => (
                        <div key={x.class_id} className={s.hbar}><span>Lớp {x.name}</span><RateBar value={x.rate} color={x.rate < 50 ? '#dc2626' : '#0b6aa2'} /><b>{x.rate}%</b></div>
                    ))}
                </section>
            </div>

            <section className={s.card}>
                <h3><NIcon name="bell" /> Gần đây
                    <em>
                        <button type="button" className={c.btnSoft} onClick={() => onGo('compose')}><NIcon name="send" size={16} /> Soạn thông báo</button>{' '}
                        <button type="button" className={c.btnSoft} onClick={() => onGo('learning')}><NIcon name="target" size={16} /> Theo dõi học lực</button>
                    </em>
                </h3>
                <div className={s.rowList}>
                    {d.recent.length === 0 && <div className={s.empty}>Chưa có hoạt động.</div>}
                    {d.recent.map((n) => <NoticeRow key={n.id} n={n} onOpen={onOpenNotice} extra={`${STATUS_META[n.status].label} · ${n.recipients_count} người nhận · ${timeAgo(n.sent_at ?? n.created_at)}`} />)}
                </div>
            </section>
        </>
    );
}