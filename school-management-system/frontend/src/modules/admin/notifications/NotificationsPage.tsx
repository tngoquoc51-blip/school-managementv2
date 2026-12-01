'use client';

import { useCallback, useEffect, useState } from 'react';
import cat from '@/modules/admin/categories/categories.module.css';
import { FeedbackProvider } from '@/modules/admin/categories/components/Feedback';
import { ErrorState } from '@/modules/admin/categories/components/ui';
import { getErrorMessage } from '@/modules/admin/categories/catalogApi';
import s from './notices.module.css';
import { noticeApi } from './noticeApi';
import type { Audience, Lookups, NoticeDetail, Template } from './types';
import NIcon from './components/NIcon';
import NoticeDrawer from './components/NoticeDrawer';
import OverviewView from './views/OverviewView';
import InboxView from './views/InboxView';
import ComposeView from './views/ComposeView';
import LearningView from './views/LearningView';
import TemplatesView from './views/TemplatesView';

type View = 'overview' | 'inbox' | 'compose' | 'learning' | 'templates';

const NAV: { v: View; l: string; icon: string; t: string; d: string }[] = [
    { v: 'overview', l: 'Tổng quan', icon: 'dashboard', t: 'Tổng quan thông báo', d: 'Hiệu quả truyền thông của nhà trường trong một màn hình.' },
    { v: 'inbox', l: 'Hộp thông báo', icon: 'bell', t: 'Hộp thông báo', d: 'Mọi thông báo đã gửi, hẹn giờ, bản nháp và theo dõi người đã đọc.' },
    { v: 'compose', l: 'Soạn thông báo', icon: 'send', t: 'Soạn thông báo mới', d: 'Chọn mẫu, người nhận theo lớp / khối / GVCN và gửi hoặc hẹn giờ.' },
    { v: 'learning', l: 'Theo dõi học lực', icon: 'target', t: 'Theo dõi học lực & GVCN', d: 'Dữ liệu riêng của từng học sinh, tính từ bảng điểm thật, gắn với 18 GVCN.' },
    { v: 'templates', l: 'Mẫu thông báo', icon: 'file', t: 'Mẫu thông báo', d: 'Soạn sẵn nội dung dùng lại cho các tình huống thường gặp.' },
];

function Inner() {
    const [view, setView] = useState<View>('overview');
    const [lookups, setLookups] = useState<Lookups | null>(null);
    const [yearId, setYearId] = useState<number | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [key, setKey] = useState(0);
    const [openId, setOpenId] = useState<number | null>(null);
    const [inboxStatus, setInboxStatus] = useState('');
    const [editing, setEditing] = useState<NoticeDetail | null>(null);
    const [preset, setPreset] = useState<{ audience: Audience; title?: string; category?: string } | null>(null);
    const [full, setFull] = useState(false);

    const loadLookups = useCallback((y?: number) => {
        setErr(null);
        noticeApi.lookups(y).then((l) => { setLookups(l); setYearId(l.year_id); }).catch((e) => setErr(getErrorMessage(e)));
    }, []);
    useEffect(() => loadLookups(), [loadLookups]);

    // Toàn màn hình: CSS cố định + Fullscreen API (nếu trình duyệt cho phép)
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
        try {
            if (next) void document.documentElement.requestFullscreen?.();
            else if (document.fullscreenElement) void document.exitFullscreen();
        } catch { /* bỏ qua */ }
    };

    const refresh = () => setKey((k) => k + 1);
    const go = (v: View, status?: string) => { if (v !== 'compose') { setEditing(null); setPreset(null); } setInboxStatus(status ?? ''); setView(v); };

    const composeForStudent = (studentId: number) => { setEditing(null); setPreset({ audience: { type: 'students', student_ids: [studentId] }, category: 'academic' }); setView('compose'); };
    const useTemplate = (_t: Template) => { setEditing(null); setPreset({ audience: { type: 'all_students' } }); setView('compose'); };

    if (err) return <ErrorState message={err} onRetry={() => loadLookups()} />;
    if (!lookups || yearId === null) return <div className={s.empty}>Đang tải trung tâm thông báo…</div>;

    const cur = NAV.find((n) => n.v === view)!;

    return (
        <div className={`${s.shell} ${full ? s.fs : ''}`}>
            <div className={s.main}>
                <header className={s.topbar}>
                    <div className={s.topTitle}><h1>{cur.t}</h1><p>{cur.d}</p></div>
                    <select className={cat.select} value={yearId} onChange={(e) => { loadLookups(Number(e.target.value)); refresh(); }} aria-label="Năm học">
                        {lookups.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}
                    </select>
                    <button className={cat.btnSoft} onClick={refresh}><NIcon name="refresh" size={16} /> Làm mới</button>
                    <button className={`${cat.btnSoft} ${s.fsBtn}`} onClick={toggleFull} aria-pressed={full}><NIcon name={full ? 'compress' : 'expand'} size={16} /> {full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
                    {view !== 'compose' && <button className={cat.btnPrimary} onClick={() => go('compose')}><NIcon name="plus" size={16} /> Soạn thông báo</button>}
                </header>

                <nav className={s.tabs} aria-label="Chức năng thông báo">
                    {NAV.map((n) => (
                        <button key={n.v} type="button" className={`${s.tabItem} ${view === n.v ? s.tabItemOn : ''}`} onClick={() => go(n.v)}>
                            <NIcon name={n.icon} size={18} />{n.l}
                            {n.v === 'templates' && <span className={s.navCount}>{lookups.templates.length}</span>}
                            {n.v === 'learning' && <span className={s.navCount}>{lookups.classes.length}</span>}
                        </button>
                    ))}
                </nav>

                <div className={s.content}>
                    {view === 'overview' && <OverviewView refreshKey={key} onOpenNotice={setOpenId} onGo={go} />}
                    {view === 'inbox' && <InboxView refreshKey={key} initialStatus={inboxStatus} onOpenNotice={setOpenId} onCompose={() => go('compose')} />}
                    {view === 'compose' && <ComposeView lookups={lookups} yearId={yearId} editing={editing} preset={preset} onDone={(id) => { refresh(); setEditing(null); setPreset(null); setView('inbox'); if (id) setOpenId(id); }} />}
                    {view === 'learning' && <LearningView lookups={lookups} yearId={yearId} refreshKey={key} onOpenNotice={setOpenId} onCompose={(p) => composeForStudent(p.studentId)} onChanged={refresh} />}
                    {view === 'templates' && <TemplatesView onUse={useTemplate} onChanged={() => loadLookups(yearId)} />}
                </div>
            </div>

            <NoticeDrawer noticeId={openId} onClose={() => setOpenId(null)} onChanged={refresh} onEdit={(n) => { setOpenId(null); setEditing(n); setView('compose'); }} />
        </div>
    );
}

export default function NotificationsPage() {
    return (
        <FeedbackProvider>
            <div className={cat.root} style={{ padding: 0, background: 'transparent' }}>
                <Inner />
            </div>
        </FeedbackProvider>
    );
}