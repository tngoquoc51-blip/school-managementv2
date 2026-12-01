'use client';

import { useState } from 'react';
import { A } from '../../_lib/api';
import { ago, CAT_COLOR, fDateTime, fInt, PRIORITY_LABEL, PRIORITY_TONE } from '../../_lib/format';
import { useFeedback } from '../../_lib/feedback';
import type { InboxItem } from '../../_lib/types';
import { useReport } from '../../_lib/useReport';
import { useHub } from '../context';
import { Badge, Card, Drawer, Empty, ErrorBox, Icon, Seg, Skeleton } from '../ui';

const TYPE_COLOR: Record<string, string> = { system: '#6366f1', profile: '#0ea5e9', grade: '#059669', schedule: '#d97706', fee: '#db2777', general: '#0284c7', meeting: '#7c3aed', exam: '#ea580c' };

export function InboxView({ onUnread }: { onUnread: (n: number) => void }) {
    const { version, bump, quick } = useHub();
    const { toast, ask } = useFeedback();
    const [status, setStatus] = useState('all');
    const [q, setQ] = useState('');
    const [type, setType] = useState('');
    const [priority, setPriority] = useState('');
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<InboxItem | null>(null);
    const [busy, setBusy] = useState(false);

    const { data, loading, error, reload, setData } = useReport(async () => {
        const r = await A.inbox({ status, q: q || undefined, type: type || undefined, priority: priority || undefined, page, per: 15 });
        onUnread(r.counts?.unread ?? 0);
        return { data: { items: r.data, counts: r.counts, meta: r.meta, types: r.raw?.types || [] }, meta: r.meta };
    }, [status, q, type, priority, page, version]);

    const wrap = async (fn: () => Promise<{ message?: string }>, ok?: string, silent = false) => {
        setBusy(true);
        try { const r = await fn(); if (!silent) toast({ tone: 'success', title: ok || r.message || 'Đã thực hiện' }); await reload(); bump(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa thực hiện được', text: (e as Error).message }); }
        finally { setBusy(false); }
    };

    const openItem = async (n: InboxItem) => {
        setOpen(n);
        if (!n.is_read && n.direction !== 'out') { try { await A.inboxRead(n.id); setOpen({ ...n, is_read: true }); reload(); } catch { /* bỏ qua */ } }
    };
    const readAll = async () => {
        const ok = await ask({ title: 'Đánh dấu tất cả đã đọc?', text: 'Toàn bộ thông báo chưa đọc trong hộp thư của bạn sẽ chuyển thành đã đọc.', ok: 'Đánh dấu' });
        if (ok === null) return;
        wrap(() => A.inboxReadAll());
    };
    const del = async (n: InboxItem) => {
        const ok = await ask({ title: 'Xóa thông báo này?', text: 'Chỉ xóa được thông báo do chính bạn gửi. Thông báo của người khác hãy dùng “Lưu trữ”.', tone: 'danger', ok: 'Xóa' });
        if (ok === null) return;
        setOpen(null);
        wrap(() => A.inboxDelete(n.id));
    };

    if (loading && !data) return <Skeleton rows={4} h={90} />;
    if (error || !data) return <ErrorBox message={error || 'Không có dữ liệu'} onRetry={reload} />;
    const c = data.counts, items: InboxItem[] = data.items;
    const tabs = [{ v: 'all', label: `Tất cả ${c.all}` }, { v: 'unread', label: `Chưa đọc ${c.unread}` }, { v: 'read', label: `Đã đọc ${c.read}` }, { v: 'starred', label: `Gắn sao ${c.starred}` }, { v: 'sent', label: `Đã gửi ${c.sent}` }, { v: 'archived', label: `Lưu trữ ${c.archived}` }];

    return (
        <div className="an-stack-y">
            <Card title="Hộp thư nội bộ" icon="bell" sub="Thông báo hệ thống, đề nghị hồ sơ, lịch thi… gửi tới Giáo vụ và các tin bạn đã gửi"
                  actions={<>
                      <button className="an-btn sm ghost" disabled={busy || !c.unread} onClick={readAll}><Icon n="check" s={14} />Đọc hết</button>
                      <button className="an-btn sm" onClick={() => quick()}><Icon n="send" s={14} />Tin nhanh</button>
                  </>}>
                <div className="an-toolbar">
                    <Seg small value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={tabs} />
                    <span className="an-grow" />
                    <label className="an-search"><Icon n="search" s={15} /><input placeholder="Tìm tiêu đề, nội dung, người gửi…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></label>
                    <select className="an-miniselect" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">Mọi loại</option>{data.types.map((t: any) => <option key={t.key} value={t.key}>{t.label}</option>)}</select>
                    <select className="an-miniselect" value={priority} onChange={(e) => { setPriority(e.target.value); setPage(1); }}><option value="">Mọi mức</option><option value="high">Ưu tiên cao</option><option value="normal">Bình thường</option></select>
                </div>
                {items.length === 0 ? <Empty icon="bell" title="Không có thông báo nào" text="Thử đổi bộ lọc hoặc bấm “Tin nhanh” để gửi thông báo nội bộ." /> : (
                    <ul className="an-inbox">
                        {items.map((n) => (
                            <li key={n.id} className={`${!n.is_read && n.direction !== 'out' ? 'unread' : ''}`}>
                                <button className={`an-star ${n.starred ? 'on' : ''}`} aria-label="Gắn sao" onClick={() => wrap(() => A.inboxStar(n.id, !n.starred), n.starred ? 'Đã bỏ gắn sao' : 'Đã gắn sao')}><Icon n="star" s={18} /></button>
                                <span className="an-type-ic" style={{ background: TYPE_COLOR[n.type] || '#0284c7' }}>{n.type_label.slice(0, 2)}</span>
                                <div className="an-inbox-b" onClick={() => openItem(n)}>
                                    <div className="an-inbox-r"><b>{n.title}</b><time title={fDateTime(n.created_at)}>{ago(n.created_at)}</time></div>
                                    <p>{n.body}</p>
                                    <div className="an-chips"><Badge tone="sky">{n.type_label}</Badge>{n.priority === 'high' && <Badge tone="bad">Ưu tiên cao</Badge>}
                                        {n.direction === 'out' ? <Badge tone="ok">Bạn gửi · {n.audience_label}</Badge> : <Badge tone="mute">Từ {n.sender_name}</Badge>}{!n.is_read && n.direction !== 'out' && <Badge tone="violet" dot>Mới</Badge>}</div>
                                </div>
                                <div className="an-row-act">
                                    <button title={n.is_read ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc'} onClick={() => wrap(() => (n.is_read ? A.inboxUnread(n.id) : A.inboxRead(n.id)), n.is_read ? 'Đã đánh dấu chưa đọc' : 'Đã đánh dấu đã đọc')}><Icon n={n.is_read ? 'eye' : 'check'} s={16} /></button>
                                    <button title={n.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'} onClick={() => wrap(() => A.inboxArchive(n.id, !n.archived), n.archived ? 'Đã bỏ lưu trữ' : 'Đã lưu trữ')}><Icon n="layers" s={16} /></button>
                                    {n.direction === 'out' && <button className="danger" title="Xóa" onClick={() => del(n)}><Icon n="trash" s={16} /></button>}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
                {data.meta?.pages > 1 && (
                    <div className="an-pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)}><Icon n="chevL" s={16} /></button><span>Trang {data.meta.page}/{data.meta.pages} · {fInt(data.meta.total)} thông báo</span><button disabled={page >= data.meta.pages} onClick={() => setPage(page + 1)}><Icon n="chevR" s={16} /></button></div>
                )}
            </Card>

            <Drawer open={!!open} onClose={() => setOpen(null)} z={85}>
                {open && (
                    <div className="an-dr-body">
                        <header className="an-dr-head"><button className="an-x" onClick={() => setOpen(null)}><Icon n="x" /></button><span className="an-cat-ic" style={{ background: TYPE_COLOR[open.type] || CAT_COLOR.general }}><Icon n="bell" s={26} /></span>
                            <div className="an-dr-id"><h2>{open.title}</h2><p><span>{open.sender_name}</span><i>·</i><span>{fDateTime(open.created_at)}</span></p>
                                <div className="an-dr-tags"><Badge tone="sky">{open.type_label}</Badge><Badge tone={PRIORITY_TONE[open.priority] || 'mute'}>{PRIORITY_LABEL[open.priority] || open.priority}</Badge><Badge tone="mute">Gửi tới: {open.audience_label}</Badge></div></div></header>
                        <div className="an-dr-scroll"><Card title="Nội dung" icon="note"><div className="an-body-text">{open.body}</div></Card></div>
                        <footer className="an-dr-foot">
                            <button className="an-btn ghost" onClick={async () => { await wrap(() => A.inboxUnread(open.id), 'Đã đánh dấu chưa đọc'); setOpen(null); }}><Icon n="eye" s={15} />Đánh dấu chưa đọc</button>
                            <button className="an-btn ghost" onClick={() => wrap(() => A.inboxStar(open.id, !open.starred), open.starred ? 'Đã bỏ gắn sao' : 'Đã gắn sao').then(() => setOpen({ ...open, starred: !open.starred }))}><Icon n="star" s={15} />{open.starred ? 'Bỏ sao' : 'Gắn sao'}</button>
                            <button className="an-btn ghost" onClick={async () => { await wrap(() => A.inboxArchive(open.id, !open.archived), open.archived ? 'Đã bỏ lưu trữ' : 'Đã lưu trữ'); setOpen(null); }}><Icon n="layers" s={15} />{open.archived ? 'Bỏ lưu trữ' : 'Lưu trữ'}</button>
                            {open.direction === 'out' && <button className="an-btn ghost danger" onClick={() => del(open)}><Icon n="trash" s={15} />Xóa</button>}
                        </footer>
                    </div>
                )}
            </Drawer>
        </div>
    );
}