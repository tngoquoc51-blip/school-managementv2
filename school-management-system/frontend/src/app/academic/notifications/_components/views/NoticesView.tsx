'use client';

import { useState } from 'react';
import { A } from '../../_lib/api';
import { ago, CAT_COLOR, fDateTime, fInt, fPct, PRIORITY_LABEL, PRIORITY_TONE, rate, STATUS_LABEL, STATUS_TONE, until } from '../../_lib/format';
import { useReport } from '../../_lib/useReport';
import { useHub } from '../context';
import { Badge, Card, Empty, ErrorBox, Icon, Progress, Skeleton } from '../ui';
import { useNoticeActions } from '../useNoticeActions';

const ST = ['all', 'sent', 'scheduled', 'draft', 'pending', 'rejected', 'archived'] as const;

export function NoticesView() {
    const { version, openNotice, compose, meta } = useHub();
    const { run, remove } = useNoticeActions();
    const [status, setStatus] = useState<string>('all');
    const [q, setQ] = useState('');
    const [cat, setCat] = useState('');
    const [prio, setPrio] = useState('');
    const [sort, setSort] = useState('new');
    const [mine, setMine] = useState(false);
    const [page, setPage] = useState(1);

    const { data, loading, error, reload } = useReport(async () => {
        const r = await A.notices({ status, q: q || undefined, category: cat || undefined, priority: prio || undefined, sort, mine: mine || undefined, page, per: 12 });
        return { data: { rows: r.data, meta: r.meta, counts: r.counts || {} } };
    }, [status, q, cat, prio, sort, mine, page, version]);

    if (loading && !data) return <Skeleton rows={4} h={90} />;
    if (error || !data) return <ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} />;
    const c = data.counts;

    return (
        <Card title="Thông báo đã soạn & đã gửi" icon="send" sub="Quản lý toàn bộ vòng đời: nháp → hẹn giờ → đã gửi → theo dõi đọc → nhắc lại / thu hồi"
              actions={<button className="an-btn sm" onClick={() => compose()}><Icon n="plus" s={14} />Soạn mới</button>}>
            <div className="an-toolbar">
                <div className="an-seg sm">{ST.map((s) => <button key={s} className={status === s ? 'on' : ''} onClick={() => { setStatus(s); setPage(1); }}>{s === 'all' ? 'Tất cả' : STATUS_LABEL[s]} <em>{fInt(c[s] ?? 0)}</em></button>)}</div>
                <span className="an-grow" />
                <label className="an-search"><Icon n="search" s={15} /><input placeholder="Tìm tiêu đề, mã, người soạn…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></label>
                <select className="an-miniselect" value={cat} onChange={(e) => { setCat(e.target.value); setPage(1); }}><option value="">Mọi chuyên mục</option>{meta.categories.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
                <select className="an-miniselect" value={prio} onChange={(e) => { setPrio(e.target.value); setPage(1); }}><option value="">Mọi mức</option><option value="urgent">Khẩn</option><option value="high">Quan trọng</option><option value="normal">Bình thường</option></select>
                <select className="an-miniselect" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Mới nhất</option><option value="old">Cũ nhất</option><option value="read">Đọc nhiều nhất</option></select>
                <label className="an-check"><input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); setPage(1); }} />Của tôi</label>
            </div>

            {data.rows.length === 0 ? <Empty icon="send" title="Không có thông báo nào" text="Thử đổi bộ lọc hoặc soạn thông báo mới." action={<button className="an-btn" onClick={() => compose()}><Icon n="edit" s={15} />Soạn thông báo</button>} /> : (
                <ul className="an-nrows">
                    {data.rows.map((n) => {
                        const r = rate(n.reads_count, n.recipients_total);
                        const edit = ['draft', 'rejected', 'scheduled'].includes(n.status);
                        return (
                            <li key={n.id}>
                                <span className="an-nrow-ic" style={{ background: CAT_COLOR[n.category] || '#0284c7' }}><Icon n={n.pinned ? 'pin' : 'bell'} s={20} /></span>
                                <div className="an-nrow-b" onClick={() => openNotice(n.id)}>
                                    <div className="an-nrow-t"><b>{n.title}</b></div>
                                    <p>{n.excerpt}</p>
                                    <div className="an-chips">
                                        <Badge tone={STATUS_TONE[n.status]} dot>{STATUS_LABEL[n.status]}</Badge>
                                        {n.priority !== 'normal' && <Badge tone={PRIORITY_TONE[n.priority]}>{PRIORITY_LABEL[n.priority]}</Badge>}
                                        <Badge tone="sky">{n.audience_label}</Badge><Badge tone="mute">{n.category_label}</Badge>
                                        {n.require_ack ? <Badge tone="violet">Xác nhận</Badge> : null}{n.expired ? <Badge tone="mute">Hết hạn</Badge> : null}
                                        <small>{n.code} · {n.created_by_name} · {n.status === 'scheduled' ? `hẹn ${fDateTime(n.scheduled_at)} (${until(n.scheduled_at)})` : ago(n.sent_at || n.updated_at)}</small>
                                    </div>
                                </div>
                                {(n.status === 'sent' || n.status === 'archived') && (
                                    <div className="an-nrow-r" onClick={() => openNotice(n.id)} title="Bấm để xem ai đã đọc">
                                        <b>{fPct(r)}</b><Progress value={r} tone={(r ?? 0) < 50 ? 'warn' : 'ok'} /><small>{fInt(n.reads_count)} / {fInt(n.recipients_total)} đã đọc</small>
                                    </div>
                                )}
                                <div className="an-row-act">
                                    <button title="Theo dõi đọc" onClick={() => openNotice(n.id)}><Icon n="eye" s={16} /></button>
                                    {edit && <button title="Sửa" onClick={() => compose(undefined, n.id)}><Icon n="edit" s={16} /></button>}
                                    {edit && <button title="Gửi ngay" className="ok" onClick={() => run(n, 'send_now')}><Icon n="send" s={16} /></button>}
                                    {n.status === 'sent' && <button title="Nhắc lại" onClick={() => run(n, 'remind')}><Icon n="bell" s={16} /></button>}
                                    {['sent', 'draft', 'scheduled'].includes(n.status) && <button title={n.pinned ? 'Bỏ ghim' : 'Ghim'} onClick={() => run(n, n.pinned ? 'unpin' : 'pin')}><Icon n="pin" s={16} /></button>}
                                    <button title="Nhân bản" onClick={() => run(n, 'duplicate')}><Icon n="layers" s={16} /></button>
                                    {n.status === 'sent' && <button title="Thu hồi" className="danger" onClick={() => run(n, 'archive')}><Icon n="alert" s={16} /></button>}
                                    {['draft', 'rejected', 'archived'].includes(n.status) && <button title="Xóa" className="danger" onClick={() => remove(n)}><Icon n="trash" s={16} /></button>}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
            {data.meta?.pages > 1 && <div className="an-pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)}><Icon n="chevL" s={16} /></button><span>Trang {data.meta.page}/{data.meta.pages} · {fInt(data.meta.total)} thông báo</span><button disabled={page >= data.meta.pages} onClick={() => setPage(page + 1)}><Icon n="chevR" s={16} /></button></div>}
        </Card>
    );
}