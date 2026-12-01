'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError, getBase, probeBase } from '../_lib/http';
import { Meta } from '../_lib/types';
import Agenda from './Agenda';
import Dashboard from './Dashboard';
import { FeedbackProvider, useFeedback } from './feedback';
import Library from './Library';
import NewNoteModal, { Preset } from './NewNoteModal';
import NoteDrawer from './NoteDrawer';
import NoteEditor from './NoteEditor';
import NoteList from './NoteList';
import ReviewBoard from './ReviewBoard';
import Templates from './Templates';
import WeekPlanner from './WeekPlanner';
import { Btn, cx, Empty, Icon, IconName, Skeleton } from './ui';

type TabKey = 'overview' | 'mine' | 'agenda' | 'week' | 'library' | 'templates' | 'review';
const TABS: { k: TabKey; label: string; icon: IconName }[] = [
    { k: 'overview', label: 'Tổng quan', icon: 'chart' },
    { k: 'mine', label: 'Giáo án của tôi', icon: 'book' },
    { k: 'agenda', label: 'Lịch dạy theo TKB', icon: 'clock' },
    { k: 'week', label: 'Kế hoạch tuần', icon: 'calendar' },
    { k: 'library', label: 'Thư viện chung', icon: 'globe' },
    { k: 'templates', label: 'Mẫu giáo án', icon: 'template' },
    { k: 'review', label: 'Duyệt giáo án', icon: 'shield' },
];

function Inner() {
    const { toast } = useFeedback();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [err, setErr] = useState<{ msg: string; status: number } | null>(null);
    const [tab, setTab] = useState<TabKey>('overview');
    const [editId, setEditId] = useState<number | null>(null);
    const [viewId, setViewId] = useState<number | null>(null);
    const [newOpen, setNewOpen] = useState<Preset | null>(null);
    const [rk, setRk] = useState(0);
    const [busy, setBusy] = useState(false);
    const bump = useCallback(() => setRk((x) => x + 1), []);

    const loadMeta = useCallback(async () => {
        setErr(null);
        try { setMeta(await api.meta()); }
        catch (e) { setErr({ msg: e instanceof ApiError ? e.message : 'Không tải được dữ liệu.', status: e instanceof ApiError ? e.status : 0 }); }
    }, []);
    useEffect(() => { void loadMeta(); }, [loadMeta]);

    // Ghi nhớ tab và giáo án đang mở trên thanh địa chỉ (#tab=mine&note=12) để tải lại trang vẫn giữ nguyên chỗ.
    useEffect(() => {
        const h = new URLSearchParams(window.location.hash.slice(1));
        const t = h.get('tab') as TabKey | null;
        if (t && TABS.some((x) => x.k === t)) setTab(t);
        const n = Number(h.get('note'));
        if (n > 0) setEditId(n);
    }, []);
    useEffect(() => {
        const h = new URLSearchParams();
        h.set('tab', tab);
        if (editId) h.set('note', String(editId));
        history.replaceState(null, '', `${window.location.pathname}#${h.toString()}`);
    }, [tab, editId]);

    const retry = async () => {
        setBusy(true);
        const found = await probeBase();
        if (found) toast({ tone: 'success', title: 'Đã tìm thấy máy chủ API', text: found });
        await loadMeta();
        setBusy(false);
    };

    if (err) {
        const route = err.status === 404;
        return (
            <div className="gn-wrap"><div className="gn-fail">
                <span className="gn-empty-ic"><Icon n="alert" s={28} /></span>
                <h2>{route ? 'Chưa cài API Giáo án' : 'Chưa kết nối được máy chủ'}</h2>
                <p>{err.msg}</p>
                <ol>
                    <li>Bật Laragon (Apache/Nginx và MySQL) rồi chạy <code>php artisan serve</code> trong thư mục backend.</li>
                    <li>Import file <code>backend/database/sql/lesson_notes_module.sql</code> vào database <code>school_db</code>.</li>
                    <li>Dán dòng route của module vào <code>backend/routes/api.php</code> (xem file README_GIAO_AN.md).</li>
                </ol>
                <p className="gn-mu">Địa chỉ API đang dùng: <code>{getBase()}</code></p>
                <Btn kind="primary" icon="refresh" busy={busy} onClick={retry}>Dò lại địa chỉ API và thử lại</Btn>
            </div></div>
        );
    }
    if (!meta) return <div className="gn-wrap"><Skeleton rows={4} h={90} /></div>;

    const tabs = TABS.filter((t) => t.k !== 'review' || meta.is_head);
    const openEditor = (id: number) => setEditId(id);

    return (
        <div className="gn-wrap">
            <header className="gn-hero">
                <div className="gn-hero-t">
                    <small>{meta.year.label ? `Năm học ${meta.year.label} · ` : ''}Học kỳ {meta.current.semester} · Tuần {meta.current.week}</small>
                    <h1>Giáo án</h1>
                    <p>Soạn, nộp duyệt, chia sẻ và theo dõi tiến độ dạy của {meta.teacher.name}. Mọi thay đổi được tự động lưu.</p>
                </div>
                <div className="gn-hero-a">
                    <Btn kind="primary" size="lg" icon="plus" onClick={() => setNewOpen({})} disabled={meta.subjects.length === 0}>Soạn giáo án mới</Btn>
                </div>
            </header>

            {meta.subjects.length === 0 && (
                <div className="gn-banner warn"><Icon n="alert" s={18} /><p>Tài khoản của bạn chưa được phân công giảng dạy môn nào trong năm học hiện tại nên chưa thể soạn giáo án. Hãy liên hệ phòng giáo vụ.</p></div>
            )}

            <nav className="gn-nav" role="tablist" aria-label="Chức năng giáo án">
                {tabs.map((t) => (
                    <button key={t.k} role="tab" aria-selected={tab === t.k} className={cx(tab === t.k && 'on')} onClick={() => setTab(t.k)}><Icon n={t.icon} s={17} />{t.label}</button>
                ))}
            </nav>

            <section className="gn-view" key={tab}>
                {tab === 'overview' && <Dashboard meta={meta} refreshKey={rk} onOpen={openEditor} onNew={() => setNewOpen({})} goto={(t) => setTab(t as TabKey)} />}
                {tab === 'mine' && <NoteList meta={meta} refreshKey={rk} onOpen={openEditor} onNew={() => setNewOpen({})} onChanged={bump} />}
                {tab === 'agenda' && <Agenda meta={meta} refreshKey={rk} onOpen={openEditor} onNew={(p) => setNewOpen(p)} onChanged={bump} />}
                {tab === 'week' && <WeekPlanner meta={meta} refreshKey={rk} onOpen={openEditor} onNew={(w) => setNewOpen({ week: w })} />}
                {tab === 'library' && <Library meta={meta} refreshKey={rk} onView={setViewId} />}
                {tab === 'templates' && <Templates refreshKey={rk} onUse={(id) => setNewOpen({ templateId: id })} />}
                {tab === 'review' && meta.is_head && <ReviewBoard meta={meta} refreshKey={rk} onView={setViewId} />}
            </section>

            {newOpen && <NewNoteModal meta={meta} preset={newOpen} onClose={() => setNewOpen(null)} onCreated={(id) => { setNewOpen(null); bump(); setTab('mine'); setEditId(id); }} />}
            {viewId && <NoteDrawer id={viewId} meta={meta} onClose={() => setViewId(null)} onDone={bump} onOpenMine={(id) => { setViewId(null); setTab('mine'); setEditId(id); }} />}
            {editId && <NoteEditor key={editId} id={editId} meta={meta} onExit={(changed) => { setEditId(null); if (changed) bump(); }} onSwitch={(id) => { bump(); setEditId(id); }} />}
        </div>
    );
}

export default function LessonNotesApp() {
    return <FeedbackProvider><Inner /></FeedbackProvider>;
}