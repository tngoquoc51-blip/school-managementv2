'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { A } from '../_lib/api';
import { FeedbackProvider } from '../_lib/feedback';
import type { Prefill, TabKey } from '../_lib/types';
import { useReport } from '../_lib/useReport';
import { HubCtx } from './context';
import { NoticeDrawer } from './NoticeDrawer';
import { QuickSend } from './QuickSend';
import { RosterDrawer } from './RosterDrawer';
import { ErrorBox, Icon, Skeleton } from './ui';
import { ComposeView } from './views/ComposeView';
import { HomeroomView } from './views/HomeroomView';
import { InboxView } from './views/InboxView';
import { NoticesView } from './views/NoticesView';
import { OverviewView } from './views/OverviewView';
import { StatsView } from './views/StatsView';
import { TemplatesView } from './views/TemplatesView';

const TABS: { key: TabKey; label: string; icon: string }[] = [
    { key: 'overview', label: 'Tổng quan', icon: 'grid' }, { key: 'inbox', label: 'Hộp thư', icon: 'bell' }, { key: 'compose', label: 'Soạn thông báo', icon: 'edit' },
    { key: 'notices', label: 'Đã soạn & đã gửi', icon: 'send' }, { key: 'homeroom', label: 'GVCN & Lớp', icon: 'users' }, { key: 'templates', label: 'Mẫu', icon: 'note' }, { key: 'stats', label: 'Thống kê', icon: 'chart' },
];
const KEYS = TABS.map((t) => t.key);

export function NotificationHub() {
    return <FeedbackProvider><Hub /></FeedbackProvider>;
}

function Hub() {
    const [tab, setTab] = useState<TabKey>('overview');
    const [full, setFull] = useState(false);
    const [version, setVersion] = useState(0);
    const [unread, setUnread] = useState(0);
    const [noticeId, setNoticeId] = useState<number | null>(null);
    const [roster, setRoster] = useState<{ classId: number; noticeId?: number } | null>(null);
    const [quick, setQuick] = useState<{ open: boolean; preset?: { audience?: string; title?: string; body?: string } }>({ open: false });
    const [cmp, setCmp] = useState<{ key: number; prefill?: Prefill; editId?: number }>({ key: 0 });
    const metaQ = useReport(() => A.meta(), []);

    useEffect(() => {
        const h = window.location.hash.replace('#', '') as TabKey;
        if (KEYS.includes(h)) setTab(h);
    }, []);
    useEffect(() => { window.history.replaceState(null, '', `#${tab}`); }, [tab]);
    useEffect(() => { A.inbox({ status: 'unread', per: 5 }).then((r) => setUnread(r.counts?.unread ?? 0)).catch(() => undefined); }, [version]);
    useEffect(() => {
        const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && full && noticeId == null && !roster && !quick.open) setFull(false); };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [full, noticeId, roster, quick.open]);

    const bump = useCallback(() => setVersion((v) => v + 1), []);
    const compose = useCallback((prefill?: Prefill, editId?: number) => { setCmp({ key: Date.now(), prefill, editId }); setTab('compose'); }, []);
    const hub = useMemo(() => (metaQ.data ? {
        meta: metaQ.data, version, bump, goTab: setTab, openNotice: setNoticeId,
        openRoster: (classId: number, nid?: number) => setRoster({ classId, noticeId: nid }), compose,
        quick: (preset?: { audience?: string; title?: string; body?: string }) => setQuick({ open: true, preset }),
    } : null), [metaQ.data, version, bump, compose]);

    if (metaQ.error) return <div className="an an-pad"><ErrorBox message={metaQ.error} onRetry={metaQ.reload} /></div>;
    if (!hub) return <div className="an an-pad"><Skeleton rows={4} h={110} /></div>;

    const view = ({
        overview: <OverviewView unread={unread} />, inbox: <InboxView onUnread={setUnread} />,
        compose: <ComposeView key={cmp.key} prefill={cmp.prefill} editId={cmp.editId} onDone={(id) => { setCmp({ key: Date.now() }); setTab(id ? 'notices' : 'overview'); }} />,
        notices: <NoticesView />, homeroom: <HomeroomView />, templates: <TemplatesView />, stats: <StatsView />,
    } as Record<TabKey, JSX.Element>)[tab];

    return (
        <HubCtx.Provider value={hub}>
            <div className={`an ${full ? 'an--full' : ''}`}>
                <header className="an-hero">
                    <i className="an-orb a" /><i className="an-orb b" />
                    <div className="an-hero-t">
                        <span className="an-crumb"><Icon n="bell" s={14} />Cổng Giáo vụ · Hệ thống</span>
                        <h1>Trung tâm thông báo</h1>
                        <p>Gửi thông báo chính thức tới giáo viên, 18 GVCN, học sinh và phụ huynh; theo dõi từng lớp đã đọc chưa, nhắc lại người chưa đọc – dữ liệu thật từ hệ thống nhà trường.</p>
                    </div>
                    <div className="an-hero-r">
                        <span className="an-live"><i />Dữ liệu trực tiếp</span>
                        <div className="an-hero-btns">
                            <button className="an-btn glass" onClick={() => setQuick({ open: true })}><Icon n="send" s={15} />Tin nhanh</button>
                            <button className="an-btn glass" onClick={() => compose()}><Icon n="plus" s={15} />Soạn thông báo</button>
                            <button className="an-btn glass" onClick={() => setFull((v) => !v)}><Icon n={full ? 'exit' : 'full'} s={15} />{full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
                        </div>
                    </div>
                </header>
                <div className="an-sticky">
                    <nav className="an-tabs" role="tablist">
                        {TABS.map((t) => (
                            <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>
                                <Icon n={t.icon} s={16} /><span>{t.label}</span>{t.key === 'inbox' && unread > 0 && <em className="an-tabbadge">{unread}</em>}
                            </button>
                        ))}
                    </nav>
                </div>
                <main className="an-main" key={tab}>{view}</main>
                <NoticeDrawer id={noticeId} onClose={() => setNoticeId(null)} />
                <RosterDrawer classId={roster?.classId ?? null} noticeId={roster?.noticeId} onClose={() => setRoster(null)} />
                <QuickSend open={quick.open} preset={quick.preset} onClose={() => setQuick({ open: false })} />
            </div>
        </HubCtx.Provider>
    );
}