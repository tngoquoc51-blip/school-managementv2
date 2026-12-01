'use client';

import '@/app/teacher/lesson-notes/lesson-notes.css';
import './tt.css';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, cx, Empty, Icon, IconName, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { FeedbackProvider, useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import AuditLog from './AuditLog';
import CheckPanel from './CheckPanel';
import FreeTeachers from './FreeTeachers';
import Requests from './Requests';
import SchoolView from './SchoolView';
import SettingsPanel from './SettingsPanel';
import Workbench, { Focus } from './Workbench';
import { Meta, T } from './lib';

type Tab = 'work' | 'school' | 'check' | 'free' | 'requests' | 'audit' | 'settings';

function Inner() {
    const { toast } = useFeedback();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [err, setErr] = useState('');
    const [tab, setTab] = useState<Tab>('work');
    const [focus, setFocus] = useState<Focus | null>(null);
    const [rk, setRk] = useState(0);
    const [issues, setIssues] = useState<number | null>(null);

    const loadMeta = useCallback(() => {
        T.meta().then((m) => { setMeta(m); setErr(''); }).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không tải được dữ liệu.'));
    }, []);
    useEffect(() => { loadMeta(); }, [loadMeta]);
    // Giữ tương thích liên kết cũ: /academic/timetable?class_id=12 mở thẳng lớp đó.
    useEffect(() => {
        const c = Number(new URLSearchParams(window.location.search).get('class_id'));
        if (c > 0) setFocus({ mode: 'class', id: c, n: Date.now() });
    }, []);
    const bump = useCallback(() => { setRk((x) => x + 1); loadMeta(); }, [loadMeta]);
    const go = useCallback((mode: 'class' | 'teacher', id: number, weekday?: number, period?: number) => { setFocus({ mode, id, weekday, period, n: Date.now() }); setTab('work'); }, []);

    if (err && !meta) {
        return (
            <div className="gn-wrap"><div className="gn-fail"><span className="gn-empty-ic"><Icon n="alert" s={28} /></span><h2>Chưa tải được Thời khóa biểu</h2><p>{err}</p>
                <ol><li>Import file <code>backend/database/sql/academic_timetable_module.sql</code> vào <code>school_db</code>.</li><li>Dán dòng route <code>gv/ttm</code> vào <code>backend/routes/api.php</code> (xem hướng dẫn bàn giao).</li><li>Chạy <code>php artisan route:clear</code>.</li></ol>
                <Btn kind="primary" icon="refresh" onClick={loadMeta}>Thử lại</Btn></div></div>
        );
    }
    if (!meta) return <div className="gn-wrap"><Skeleton rows={4} h={90} /></div>;

    const pct = meta.totals.capacity ? Math.round((meta.totals.cells / meta.totals.capacity) * 100) : 0;
    const full = meta.classes.filter((c) => c.placed >= c.slots).length;
    const tabs: { k: Tab; label: string; icon: IconName; badge?: number }[] = [
        { k: 'work', label: 'Xếp thời khóa biểu', icon: 'grid' }, { k: 'school', label: 'Toàn trường', icon: 'school' },
        { k: 'check', label: 'Kiểm tra xung đột', icon: 'shield', badge: issues ?? undefined }, { k: 'free', label: 'Giáo viên rảnh', icon: 'users' },
        { k: 'requests', label: 'Yêu cầu của giáo viên', icon: 'inbox', badge: meta.pending_requests || undefined }, { k: 'audit', label: 'Nhật ký & công bố', icon: 'history', badge: meta.pending_publish || undefined },
        { k: 'settings', label: 'Cài đặt', icon: 'lock' },
    ];

    return (
        <div className="gn-wrap tt-app">
            <header className="gn-hero tt-hero">
                <div className="gn-hero-t">
                    <small>Năm học {meta.year.label} · {meta.totals.classes} lớp · {meta.totals.teachers_active} giáo viên có tiết</small>
                    <h1>Thời khóa biểu</h1>
                    <p>Xếp, kiểm tra và công bố thời khóa biểu toàn trường. Mọi chỉnh sửa cập nhật ngay vào lịch dạy, sổ đầu bài và giáo án của giáo viên.</p>
                </div>
                <div className="tt-hero-s">
                    <div><b>{pct}%</b><span>{meta.totals.cells}/{meta.totals.capacity} ô đã xếp</span></div>
                    <div><b>{full}/{meta.classes.length}</b><span>lớp đủ tiết</span></div>
                    <div className={meta.settings.locked ? 'lock' : ''}><b><Icon n={meta.settings.locked ? 'lock' : 'edit'} s={22} /></b><span>{meta.settings.locked ? 'Đang khóa' : 'Đang mở'}</span></div>
                </div>
            </header>

            <nav className="gn-nav" role="tablist" aria-label="Chức năng thời khóa biểu">
                {tabs.map((t) => (
                    <button key={t.k} role="tab" aria-selected={tab === t.k} className={cx(tab === t.k && 'on')} onClick={() => setTab(t.k)}>
                        <Icon n={t.icon} s={17} />{t.label}{t.badge ? <em className="tt-badge">{t.badge}</em> : null}
                    </button>
                ))}
            </nav>

            <section className="gn-view" key={tab}>
                {tab === 'work' && <Workbench meta={meta} reloadMeta={loadMeta} focus={focus} rk={rk} />}
                {tab === 'school' && <SchoolView meta={meta} rk={rk} onGo={go} />}
                {tab === 'check' && <CheckPanel rk={rk} onGo={go} onChecked={setIssues} />}
                {tab === 'free' && <FreeTeachers meta={meta} onGo={go} />}
                {tab === 'requests' && <Requests rk={rk} onDone={bump} />}
                {tab === 'audit' && <AuditLog rk={rk} onPublished={bump} />}
                {tab === 'settings' && <SettingsPanel meta={meta} onSaved={() => { toast({ tone: 'info', title: 'Đã cập nhật cài đặt' }); bump(); }} />}
            </section>
        </div>
    );
}

export default function TimetableApp() {
    return <FeedbackProvider><Inner /></FeedbackProvider>;
}