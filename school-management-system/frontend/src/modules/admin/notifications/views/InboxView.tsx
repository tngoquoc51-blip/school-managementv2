'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import { Badge, EmptyState, ErrorState, Pagination, SkeletonRows, timeAgo } from '@/modules/admin/categories/components/ui';
import { useDebounce } from '@/modules/admin/categories/hooks/useDebounce';
import s from '../notices.module.css';
import { noticeApi } from '../noticeApi';
import { CATEGORY_META, PRIORITY_META, STATUS_META, categoryOf } from '../constants';
import type { Meta, Notice } from '../types';
import NIcon from '../components/NIcon';
import { RateBar } from '../components/Charts';

interface Props { refreshKey: number; initialStatus?: string; onOpenNotice: (id: number) => void; onCompose: () => void }

const TABS: { v: string; l: string }[] = [{ v: '', l: 'Tất cả' }, { v: 'sent', l: 'Đã gửi' }, { v: 'scheduled', l: 'Đã lên lịch' }, { v: 'draft', l: 'Bản nháp' }, { v: 'recalled', l: 'Đã thu hồi' }];

export default function InboxView({ refreshKey, initialStatus = '', onOpenNotice, onCompose }: Props) {
    const [status, setStatus] = useState(initialStatus);
    const [category, setCategory] = useState('');
    const [priority, setPriority] = useState('');
    const [pinned, setPinned] = useState(false);
    const [q, setQ] = useState('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [page, setPage] = useState(1);
    const [per, setPer] = useState(15);
    const [items, setItems] = useState<Notice[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const dq = useDebounce(q, 300);

    useEffect(() => setStatus(initialStatus), [initialStatus]);

    const load = useCallback(() => {
        setLoading(true); setErr(null);
        noticeApi.notices({ status, category, priority, pinned: pinned ? 1 : '', search: dq, from, to, page, per_page: per })
            .then((r) => { setItems(r.items); setMeta(r.meta); })
            .catch((e) => setErr(getErrorMessage(e)))
            .finally(() => setLoading(false));
    }, [status, category, priority, pinned, dq, from, to, page, per]);
    useEffect(load, [load, refreshKey]);

    const reset = () => { setStatus(''); setCategory(''); setPriority(''); setPinned(false); setQ(''); setFrom(''); setTo(''); setPage(1); };

    return (
        <section className={c.panel}>
            <div className={c.toolbar} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12 }}>
                <div className={s.tabsRow}>
                    {TABS.map((t) => <button key={t.v} type="button" className={`${s.tabBtn} ${status === t.v ? s.tabOn : ''}`} onClick={() => { setStatus(t.v); setPage(1); }}>{t.l}</button>)}
                    <button type="button" className={`${s.tabBtn} ${pinned ? s.tabOn : ''}`} onClick={() => { setPinned(!pinned); setPage(1); }}><NIcon name="pin" size={15} /> Đã ghim</button>
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <label className={c.search} style={{ flex: 1, minWidth: 240 }}><NIcon name="search" size={18} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Tìm theo tiêu đề, nội dung, mã…" /></label>
                    <select className={c.select} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
                        <option value="">Mọi nhóm</option>
                        {Object.entries(CATEGORY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                    <select className={c.select} value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }}>
                        <option value="">Mọi mức ưu tiên</option>
                        {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                    <input type="date" className={c.select} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Từ ngày" />
                    <input type="date" className={c.select} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Đến ngày" />
                    <button className={c.btnGhost} onClick={reset}>Xóa lọc</button>
                    <button className={c.btnPrimary} onClick={onCompose}><NIcon name="plus" size={16} /> Soạn mới</button>
                </div>
            </div>

            {err ? <ErrorState message={err} onRetry={load} /> : loading ? (
                <table className={c.table}><tbody><SkeletonRows rows={8} cols={5} /></tbody></table>
            ) : items.length === 0 ? (
                <EmptyState icon="bell" title="Không có thông báo nào" hint="Thử đổi bộ lọc hoặc soạn thông báo mới." action={<button className={c.btnPrimary} onClick={onCompose}>Soạn thông báo</button>} />
            ) : (
                <>
                    <div className={c.tableWrap}>
                        <table className={c.table}>
                            <thead><tr><th>Thông báo</th><th>Đối tượng</th><th>Trạng thái</th><th>Đã đọc</th><th>Thời gian</th></tr></thead>
                            <tbody>
                            {items.map((n) => {
                                const m = categoryOf(n.category);
                                return (
                                    <tr key={n.id} style={{ cursor: 'pointer' }} onClick={() => onOpenNotice(n.id)}>
                                        <td>
                                            <div className={s.titleCell}>
                                                <span className={s.catDot} style={{ background: m.color }}><NIcon name={m.icon} size={18} /></span>
                                                <div><b>{n.is_pinned && <span className={s.pinned}><NIcon name="pin" size={14} /> </span>}{n.title}</b><small>{n.code} · {m.label}</small></div>
                                            </div>
                                        </td>
                                        <td>{n.recipients_count ? `${n.recipients_count.toLocaleString('vi-VN')} người` : '—'}<br /><Badge tone={PRIORITY_META[n.priority].tone}>{PRIORITY_META[n.priority].label}</Badge></td>
                                        <td><Badge tone={STATUS_META[n.status].tone} dot>{STATUS_META[n.status].label}</Badge></td>
                                        <td style={{ minWidth: 130 }}>{n.status === 'sent' ? <><RateBar value={n.read_rate} color="#059669" /><small className={s.muted}>{n.read_rate}% · {n.read_count}/{n.recipients_count}</small></> : '—'}</td>
                                        <td>{timeAgo(n.sent_at ?? n.scheduled_at ?? n.created_at)}</td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    </div>
                    {meta && <Pagination meta={meta} onPage={setPage} onPerPage={(v) => { setPer(v); setPage(1); }} />}
                </>
            )}
        </section>
    );
}