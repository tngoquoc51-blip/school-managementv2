'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '../../admin/settings/settings.css';
import '../../admin/reports/reports.css';
import './delegations.css';
import { Btn, ConfirmProvider, Icon, Skeleton, ToastProvider, useToast } from '../../admin/settings/ui';
import { ago, dgApi, errMsg } from './api';
import Overview from './Overview';
import List from './List';
import Calendar from './Calendar';
import Matrix from './Matrix';
import Inbox from './Inbox';
import Rules from './Rules';
import Logs from './Logs';
import FormDialog from './FormDialog';
import Detail from './Detail';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: 'dashboard', desc: 'Ai đang được ủy quyền, cảnh báo sắp hết hạn và hoạt động duyệt thay' },
    { id: 'list', label: 'Danh sách ủy quyền', icon: 'clipboard', desc: 'Tạo, sửa, gia hạn, thu hồi ủy quyền phê duyệt' },
    { id: 'calendar', label: 'Lịch ủy quyền', icon: 'calendar', desc: 'Dòng thời gian ủy quyền của Ban giám hiệu, phát hiện chồng chéo' },
    { id: 'matrix', label: 'Ma trận quyền duyệt', icon: 'shield', desc: 'Mỗi loại hồ sơ hiện do ai duyệt, kèm công cụ kiểm tra quyền' },
    { id: 'inbox', label: 'Việc được ủy quyền', icon: 'send', desc: 'Hồ sơ đang chờ mà bạn được quyền duyệt thay và lịch sử đã duyệt' },
    { id: 'rules', label: 'Mẫu & quy tắc', icon: 'key', desc: 'Mẫu ủy quyền nhanh và quy tắc của trường' },
    { id: 'logs', label: 'Nhật ký', icon: 'file', desc: 'Mọi thao tác ủy quyền được ghi lại để kiểm tra' },
] as const;

function Bell({ meta, onOpen }: { meta: any; onOpen: (id: number) => void }) {
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState<any[]>([]);
    const [unread, setUnread] = useState(0);
    const seen = useRef<number>(0);
    const ref = useRef<HTMLDivElement>(null);

    const load = useCallback(() => dgApi.notices({ limit: 30 }).then((r) => {
        setItems(r.items); setUnread(r.unread);
        const newest = r.items.find((x: any) => !x.read_at && x.id > seen.current);
        if (seen.current && newest) toast(newest.level === 'bad' ? 'err' : newest.level === 'warn' ? 'info' : 'ok', newest.title, newest.body || undefined);
        const mx = Math.max(0, ...r.items.map((x: any) => x.id)); if (mx > seen.current) seen.current = mx;
    }).catch(() => {}), [toast]);

    useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);
    useEffect(() => {
        const h = (e: MouseEvent) => { if (open && ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
    }, [open]);

    const readAll = () => dgApi.readNotices({ all: true }).then(load);
    return (
        <div className="dg-bell" ref={ref}>
            <button className="st-btn" onClick={() => { setOpen(!open); if (!open) load(); }} aria-label="Thông báo ủy quyền"><Icon name="bell" size={16} />Thông báo{unread > 0 && <span className="cnt">{unread > 99 ? '99+' : unread}</span>}</button>
            {open && (
                <div className="dg-pop">
                    <header><span>Thông báo ủy quyền</span>{unread > 0 && <button className="st-btn ghost sm" onClick={readAll}>Đọc tất cả</button>}</header>
                    <div className="list">
                        {items.length === 0 ? <div className="st-empty" style={{ padding: 28 }}>Chưa có thông báo nào</div> : items.map((n) => (
                            <div key={n.id} className={`dg-nt ${n.level} ${n.read_at ? 'read' : ''}`} onClick={() => { dgApi.readNotices({ ids: [n.id] }).then(load); if (n.delegation_id) { setOpen(false); onOpen(n.delegation_id); } }}>
                                <span className="dot" /><div><b>{n.title}</b>{n.body && <span>{n.body}</span>}<time>{ago(n.created_at)}</time></div>
                            </div>))}
                    </div>
                </div>)}
        </div>
    );
}

function Inner() {
    const toast = useToast();
    const [tab, setTab] = useState<string>('overview');
    const [focus, setFocus] = useState<any>(null);
    const [meta, setMeta] = useState<any>(null);
    const [err, setErr] = useState<string | null>(null);
    const [tick, setTick] = useState(0);
    const [form, setForm] = useState<any>(null);
    const [detail, setDetail] = useState<number | null>(null);

    const load = () => dgApi.meta().then((m) => { setMeta(m); setErr(null); }).catch((e) => setErr(errMsg(e)));
    useEffect(() => {
        const read = () => { const h = window.location.hash.replace('#', ''); if (TABS.some((t) => t.id === h)) setTab(h); };
        read(); window.addEventListener('hashchange', read);
        load();
        return () => window.removeEventListener('hashchange', read);
    }, []); // eslint-disable-line

    const go = (id: string, extra?: any) => { setFocus(extra ? { ...extra, n: Date.now() } : null); setTab(id); history.replaceState(null, '', `#${id}`); window.scrollTo({ top: 0, behavior: 'smooth' }); };
    const refresh = () => { setTick((x) => x + 1); load(); };
    const cur = TABS.find((t) => t.id === tab) || TABS[0];
    const p = { meta, tick, refresh, go, focus, openDetail: (id: number) => setDetail(id), openForm: (init?: any) => setForm(init || {}) };

    return (
        <div className="st-root dg-root">
            <div className="dg-toolbar rp-noprint">
                <div className="dg-crumb">Ban giám hiệu › Phê duyệt & Điều hành › <b>Ủy quyền phê duyệt</b><span>{cur.desc}</span></div>
                {meta && <Bell meta={meta} onOpen={(id) => setDetail(id)} />}
            </div>

            {err && <div className="st-alert bad"><Icon name="alert" /><div><b>Không tải được dữ liệu.</b> {err}<br />Kiểm tra: đã chạy file SQL <code>approval_delegation_module.sql</code>; đã thêm route <code>v1/bgh/delegations</code> vào <code>routes/api.php</code>; chạy <code>php artisan optimize:clear</code>.</div></div>}
            {!meta && !err && <Skeleton rows={3} />}

            {meta && (
                <>
                    <div className="dg-hero rp-noprint">
                        <div className="grow">
                            <h2>Ủy quyền để công việc không bị gián đoạn</h2>
                            <p>Khi Hiệu trưởng / Phó hiệu trưởng vắng mặt, chuyển quyền phê duyệt có thời hạn, có phạm vi và hạn mức. Hệ thống tự thông báo, tự hết hạn và ghi nhật ký đầy đủ.</p>
                        </div>
                        <div className="act">
                            <Btn icon="refresh" onClick={() => { refresh(); toast('ok', 'Đã làm mới dữ liệu'); }}>Làm mới</Btn>
                            {meta.me.can_create && <Btn kind="pri" icon="plus" onClick={() => setForm({})}>Tạo ủy quyền</Btn>}
                        </div>
                    </div>

                    <div className="st-tabs" role="tablist">
                        {TABS.filter((x) => x.id !== 'logs' || meta.me.can_see_all).map((x) => <button key={x.id} role="tab" className={`st-tab ${tab === x.id ? 'on' : ''}`} onClick={() => go(x.id)}><span className="ic"><Icon name={x.icon} size={14} /></span>{x.label}</button>)}
                    </div>

                    <main className="st-main"><div className="st-body">
                        {(() => {
                            switch (tab) {
                                case 'list': return <List key={`l${tick}`} {...p} />;
                                case 'calendar': return <Calendar key={`c${tick}`} {...p} />;
                                case 'matrix': return <Matrix key={`m${tick}`} {...p} />;
                                case 'inbox': return <Inbox key={`i${tick}`} {...p} />;
                                case 'rules': return <Rules key={`r${tick}`} {...p} />;
                                case 'logs': return <Logs key={`g${tick}`} {...p} />;
                                default: return <Overview key={`o${tick}`} {...p} />;
                            }
                        })()}
                    </div></main>

                    {form && <FormDialog meta={meta} init={form} onClose={() => setForm(null)} onSaved={(d) => { setForm(null); refresh(); toast('ok', form.id ? 'Đã cập nhật ủy quyền' : 'Đã tạo ủy quyền', `${d.code || ''} · ${d.delegate_name}`); if (!form.id) go('list'); }} />}
                    {detail != null && <Detail id={detail} meta={meta} onClose={() => setDetail(null)} onChanged={refresh} onEdit={(d) => { setDetail(null); setForm(d); }} />}
                </>
            )}
        </div>
    );
}

export default function DelegationsPage() {
    return <ToastProvider><ConfirmProvider><Inner /></ConfirmProvider></ToastProvider>;
}