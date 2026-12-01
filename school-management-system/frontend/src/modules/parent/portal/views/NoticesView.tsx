'use client';

import { useState } from 'react';
import s from '../portal.module.css';
import { api, errorMessage } from '../api';
import { useLoad } from '../hooks';
import { fmtDateTime, timeAgo } from '../format';
import type { Notice } from '../types';
import { Card, Empty, ErrorBox, Ico, Pill, Skeleton, useFb } from '../ui';

const TYPE_TONE: Record<string, 'info' | 'warn' | 'violet' | 'good' | 'mute'> = { meeting: 'violet', fee: 'warn', exam: 'info', grade: 'good', general: 'mute' };

export default function NoticesView({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
    const fb = useFb();
    const [filter, setFilter] = useState<'all' | 'unread'>('all');
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<Notice | null>(null);
    const { data: d, err, reload, setData } = useLoad(() => api.notices(filter, page), [filter, page, refreshKey]);
    if (err) return <ErrorBox message={err} onRetry={reload} />;
    if (!d) return <Skeleton rows={6} />;

    const read = async (n: Notice) => {
        setOpen(n);
        if (n.read) return;
        try {
            const r = await api.readNotice(n.id);
            setData({ ...d, unread: r.unread, items: d.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)) });
            onChanged();
        } catch { /* không chặn việc đọc */ }
    };
    const readAll = async () => {
        try { await api.readAll(); fb.success('Đã đánh dấu đã đọc tất cả'); reload(); onChanged(); } catch (e) { fb.error('Không thực hiện được', errorMessage(e)); }
    };

    return (
        <div className={s.stack}>
            <div className={s.toolbar}>
                <div className={s.seg}>
                    <button className={filter === 'all' ? s.segOn : ''} onClick={() => { setFilter('all'); setPage(1); }}>Tất cả</button>
                    <button className={filter === 'unread' ? s.segOn : ''} onClick={() => { setFilter('unread'); setPage(1); }}>Chưa đọc{d.unread ? ` (${d.unread})` : ''}</button>
                </div>
                <span className={s.spacer} />
                <button className={s.btnSoft} onClick={readAll} disabled={d.unread === 0}><Ico name="success" size={16} /> Đánh dấu đã đọc tất cả</button>
            </div>

            <div className={s.grid2} style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.1fr)' }}>
                <Card title={`Thông báo (${d.meta.total})`} icon="bell">
                    {d.items.length === 0 ? <Empty text={filter === 'unread' ? 'Bạn đã đọc hết thông báo.' : 'Chưa có thông báo nào.'} icon="bell" /> : (
                        <ul className={s.noticeList}>
                            {d.items.map((n) => (
                                <li key={n.id}>
                                    <button className={`${s.noticeItem} ${n.read ? '' : s.unread} ${open?.id === n.id ? s.active : ''}`} onClick={() => read(n)}>
                                        <span className={s.dot} />
                                        <span><b>{n.title}</b><small>{n.sender} · {timeAgo(n.created_at)}</small></span>
                                        <Pill tone={TYPE_TONE[n.type] ?? 'mute'}>{n.type_label}</Pill>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {d.meta.last_page > 1 && (
                        <div className={s.pager}>
                            <button className={s.btnGhost} disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button>
                            <span>Trang {page}/{d.meta.last_page}</span>
                            <button className={s.btnGhost} disabled={page >= d.meta.last_page} onClick={() => setPage(page + 1)}>Sau</button>
                        </div>
                    )}
                </Card>
                <Card title={open ? open.title : 'Nội dung thông báo'} icon="info">
                    {open ? (
                        <article className={s.article}>
                            <p className={s.muted}>{open.sender} · {fmtDateTime(open.created_at)} · <Pill tone={TYPE_TONE[open.type] ?? 'mute'}>{open.type_label}</Pill></p>
                            <div className={s.body}>{open.body}</div>
                        </article>
                    ) : <Empty text="Chọn một thông báo ở bên trái để xem nội dung." icon="bell" />}
                </Card>
            </div>
        </div>
    );
}