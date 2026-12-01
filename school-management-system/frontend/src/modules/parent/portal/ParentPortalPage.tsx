'use client';

import { useCallback, useEffect, useState } from 'react';
import s from './portal.module.css';
import { api, errorMessage } from './api';
import { initials } from './format';
import type { Me, TabKey } from './types';
import { ErrorBox, FbProvider, Ico, Skeleton } from './ui';
import OverviewView from './views/OverviewView';
import AcademicsView from './views/AcademicsView';
import AttendanceView from './views/AttendanceView';
import TimetableView from './views/TimetableView';
import FeesView from './views/FeesView';
import NoticesView from './views/NoticesView';
import MessagesView from './views/MessagesView';
import LeavesView from './views/LeavesView';
import ProfileView from './views/ProfileView';

const TABS: { k: TabKey; label: string; icon: string }[] = [
    { k: 'overview', label: 'Tổng quan', icon: 'home' },
    { k: 'academics', label: 'Học tập', icon: 'book' },
    { k: 'attendance', label: 'Chuyên cần', icon: 'calendar' },
    { k: 'timetable', label: 'Thời khóa biểu', icon: 'table' },
    { k: 'fees', label: 'Học phí', icon: 'wallet' },
    { k: 'notices', label: 'Thông báo', icon: 'bell' },
    { k: 'messages', label: 'Nhắn GVCN', icon: 'chat' },
    { k: 'leaves', label: 'Xin nghỉ phép', icon: 'clipboard' },
    { k: 'profile', label: 'Hồ sơ của con', icon: 'user' },
];

export default function ParentPortalPage() {
    return <FbProvider><Inner /></FbProvider>;
}

function Inner() {
    const [me, setMe] = useState<Me | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [childId, setChildId] = useState<number | null>(null);
    const [tab, setTab] = useState<TabKey>('overview');
    const [key, setKey] = useState(0);
    const [full, setFull] = useState(false);

    const loadMe = useCallback(() => {
        setErr(null);
        api.me().then((m) => {
            setMe(m);
            let saved: number | null = null;
            try { saved = Number(localStorage.getItem('pp_child')) || null; } catch { /* bỏ qua */ }
            setChildId((cur) => cur ?? (saved && m.children.some((c) => c.id === saved) ? saved : m.children[0]?.id ?? null));
        }).catch((e) => setErr(errorMessage(e)));
    }, []);
    useEffect(() => loadMe(), [loadMe]);

    useEffect(() => {
        const onFs = () => { if (!document.fullscreenElement) setFull(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) setFull(false); };
        document.addEventListener('fullscreenchange', onFs);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('keydown', onKey); };
    }, []);
    const toggleFull = () => {
        const next = !full;
        setFull(next);
        try { if (next) void document.documentElement.requestFullscreen?.(); else if (document.fullscreenElement) void document.exitFullscreen(); } catch { /* bỏ qua */ }
    };

    const changed = () => { setKey((k) => k + 1); loadMe(); };
    const pick = (id: number) => { setChildId(id); try { localStorage.setItem('pp_child', String(id)); } catch { /* bỏ qua */ } setKey((k) => k + 1); };

    if (err) return <div className={s.shell}><ErrorBox message={err} onRetry={loadMe} /></div>;
    if (!me || childId === null) {
        return <div className={s.shell}>{me && me.children.length === 0 ? <ErrorBox message="Tài khoản chưa được liên kết với học sinh nào. Vui lòng liên hệ nhà trường để được liên kết." /> : <Skeleton rows={8} />}</div>;
    }

    const child = me.children.find((c) => c.id === childId) ?? me.children[0];
    const badge = (k: TabKey) => (k === 'notices' ? me.unread_notices : k === 'messages' ? child.unread_messages : k === 'leaves' ? child.pending_leaves : 0);

    return (
        <div className={`${s.shell} ${full ? s.fs : ''}`}>
            <header className={s.top}>
                <span className={s.avatar}>{initials(child.name)}</span>
                <div className={s.topTitle}>
                    <p>Cổng phụ huynh · Xin chào {me.name}</p>
                    <h1>{child.name}</h1>
                    <span>Lớp {child.class_name ?? '—'} · Mã học sinh {child.code}</span>
                </div>
                {me.children.length > 1 && (
                    <select className={s.topSelect} value={childId} onChange={(e) => pick(Number(e.target.value))} aria-label="Chọn con">
                        {me.children.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.class_name}</option>)}
                    </select>
                )}
                <button className={s.topBtn} onClick={changed}><Ico name="refresh" size={17} /> Làm mới</button>
                <button className={s.topBtn} onClick={toggleFull}><Ico name={full ? 'shrink' : 'expand'} size={17} /> {full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
            </header>

            <nav className={s.tabs} aria-label="Chức năng cổng phụ huynh">
                {TABS.map((t) => (
                    <button key={t.k} className={`${s.tab} ${tab === t.k ? s.tabOn : ''}`} onClick={() => setTab(t.k)}>
                        <Ico name={t.icon} size={18} />{t.label}{badge(t.k) > 0 && <span className={s.badge}>{badge(t.k)}</span>}
                    </button>
                ))}
            </nav>

            <main className={s.content}>
                {tab === 'overview' && <OverviewView childId={childId} refreshKey={key} go={setTab} />}
                {tab === 'academics' && <AcademicsView childId={childId} refreshKey={key} />}
                {tab === 'attendance' && <AttendanceView childId={childId} refreshKey={key} go={setTab} />}
                {tab === 'timetable' && <TimetableView childId={childId} refreshKey={key} />}
                {tab === 'fees' && <FeesView childId={childId} refreshKey={key} />}
                {tab === 'notices' && <NoticesView refreshKey={key} onChanged={loadMe} />}
                {tab === 'messages' && <MessagesView childId={childId} refreshKey={key} onChanged={loadMe} />}
                {tab === 'leaves' && <LeavesView childId={childId} refreshKey={key} onChanged={loadMe} />}
                {tab === 'profile' && <ProfileView childId={childId} refreshKey={key} />}
            </main>
        </div>
    );
}