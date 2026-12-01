'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import s from './promotion.module.css';
import { api, errorMessage } from './api';
import { StudentDrawer } from './parts';
import type { Meta, SearchHit, TabKey } from './types';
import { ErrorBox, FbProvider, Ico, Skeleton } from './ui';
import AuditView from './views/AuditView';
import ClassesView from './views/ClassesView';
import OverviewView from './views/OverviewView';
import RetakesView from './views/RetakesView';

export default function PromotionPage() {
    return <FbProvider><Inner /></FbProvider>;
}

function Inner() {
    const [meta, setMeta] = useState<Meta | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [yearId, setYearId] = useState<number | null>(null);
    const [tab, setTab] = useState<TabKey>('overview');
    const [classId, setClassId] = useState<number | null>(null);
    const [studentId, setStudentId] = useState<number | null>(null);
    const [key, setKey] = useState(0);
    const [full, setFull] = useState(false);
    const [q, setQ] = useState('');
    const [hits, setHits] = useState<SearchHit[]>([]);
    const [pending, setPending] = useState(0);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const loadMeta = useCallback((y?: number | null) => {
        setErr(null);
        api.meta(y).then((m) => { setMeta(m); setYearId((cur) => cur ?? m.year_id); }).catch((e) => setErr(errorMessage(e)));
    }, []);
    useEffect(() => loadMeta(), [loadMeta]);

    useEffect(() => {
        if (yearId === null) return;
        api.retakes(yearId, 'pending').then((r) => setPending(r.counts.pending)).catch(() => undefined);
    }, [yearId, key]);

    useEffect(() => {
        if (timer.current) clearTimeout(timer.current);
        if (q.trim().length < 2 || yearId === null) { setHits([]); return; }
        timer.current = setTimeout(() => { api.search(q.trim(), yearId).then(setHits).catch(() => setHits([])); }, 250);
        return () => { if (timer.current) clearTimeout(timer.current); };
    }, [q, yearId]);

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

    const refresh = () => setKey((k) => k + 1);
    const go = (t: TabKey, cid?: number) => { setTab(t); if (t === 'classes') setClassId(cid ?? null); };

    if (err) return <div className={s.shell}><ErrorBox message={err} onRetry={() => loadMeta()} /></div>;
    if (!meta || yearId === null) return <div className={s.shell}><Skeleton rows={8} /></div>;

    const TABS: { k: TabKey; label: string; icon: string; badge?: number }[] = [
        { k: 'overview', label: 'Tổng quan', icon: 'home' },
        { k: 'classes', label: 'Theo lớp', icon: 'school' },
        { k: 'retakes', label: 'Thi lại / rèn luyện hè', icon: 'repeat', badge: pending },
        { k: 'audit', label: 'Nhật ký', icon: 'history' },
    ];
    const yearLabel = meta.years.find((y) => y.id === yearId)?.label ?? '';

    return (
        <div className={`${s.shell} ${full ? s.fs : ''}`}>
            <header className={s.top}>
                <span className={s.avatar}><Ico name="up" size={26} /></span>
                <div className={s.topTitle}>
                    <p>Cổng Giáo vụ · {meta.me.name}{meta.me.can_manage ? '' : ' · chỉ xem'}</p>
                    <h1>Xét lên lớp</h1>
                    <span>Năm học {yearLabel}</span>
                </div>
                <div className={s.searchBox}>
                    <Ico name="search" size={17} />
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm học sinh theo tên hoặc mã…" aria-label="Tìm học sinh" />
                    {hits.length > 0 && (
                        <div className={s.hits}>{hits.map((h) => (
                            <button key={h.student_id} onClick={() => { setStudentId(h.student_id); setQ(''); setHits([]); }}><span><b>{h.full_name}</b></span><small>{h.class_name} · {h.code}</small></button>
                        ))}</div>
                    )}
                </div>
                <select className={s.yearSel} value={yearId} onChange={(e) => { setYearId(Number(e.target.value)); setClassId(null); refresh(); }} aria-label="Năm học">
                    {meta.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}
                </select>
                <button className={s.topBtn} onClick={refresh}><Ico name="refresh" size={17} /> Làm mới</button>
                <button className={s.topBtn} onClick={toggleFull}><Ico name={full ? 'shrink' : 'expand'} size={17} /> {full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
            </header>

            <nav className={s.tabs} aria-label="Chức năng xét lên lớp">
                {TABS.map((t) => (
                    <button key={t.k} className={`${s.tab} ${tab === t.k ? s.tabOn : ''}`} onClick={() => go(t.k, t.k === 'classes' ? undefined : undefined)}>
                        <Ico name={t.icon} size={18} />{t.label}{!!t.badge && t.badge > 0 && <span className={s.badge}>{t.badge}</span>}
                    </button>
                ))}
            </nav>

            <main className={s.content}>
                <p className={s.muted} style={{ margin: '0 0 14px' }}>{meta.rule}</p>
                {tab === 'overview' && <OverviewView yearId={yearId} refreshKey={key} go={go} openStudent={setStudentId} />}
                {tab === 'classes' && <ClassesView meta={meta} yearId={yearId} classId={classId} setClassId={setClassId} refreshKey={key} onChanged={refresh} openStudent={setStudentId} />}
                {tab === 'retakes' && <RetakesView meta={meta} yearId={yearId} refreshKey={key} onChanged={refresh} openStudent={setStudentId} />}
                {tab === 'audit' && <AuditView meta={meta} yearId={yearId} refreshKey={key} />}
            </main>

            {studentId !== null && <StudentDrawer studentId={studentId} yearId={yearId} canManage={meta.me.can_manage} onClose={() => setStudentId(null)} onChanged={refresh} />}
        </div>
    );
}