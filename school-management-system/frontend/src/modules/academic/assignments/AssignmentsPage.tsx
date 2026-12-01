// Đặt tại: frontend/src/modules/academic/assignments/AssignmentsPage.tsx
'use client';
import { useCallback, useEffect, useState } from 'react';
import './assign.css';
import { ErrorBox, Toast, useToast } from '@/app/academic/_components/ui';
import { asg } from './api';
import { Ctx, Skel } from './ui';
import OverviewView from './views/OverviewView';
import MatrixView from './views/MatrixView';
import ClassesView from './views/ClassesView';
import TeachersView from './views/TeachersView';
import SuggestView from './views/SuggestView';
import ConflictsView from './views/ConflictsView';
import HistoryView from './views/HistoryView';
import ReassignModal from './dialogs/ReassignModal';
import SwapModal from './dialogs/SwapModal';
import BulkModal from './dialogs/BulkModal';
import TeacherDrawer from './dialogs/TeacherDrawer';

const TABS = [
    { k: 'overview', l: 'Tổng quan', i: '📊' }, { k: 'matrix', l: 'Ma trận phân công', i: '🧩' }, { k: 'classes', l: 'Theo lớp', i: '🏫' },
    { k: 'teachers', l: 'Giáo viên', i: '👩‍🏫' }, { k: 'suggest', l: 'Cân bằng tải', i: '⚖️' }, { k: 'conflicts', l: 'Xung đột', i: '⚠️' }, { k: 'history', l: 'Nhật ký', i: '🕘' },
];

export default function AssignmentsPage() {
    const toast = useToast();
    const [meta, setMeta] = useState<any>(null);
    const [err, setErr] = useState('');
    const [year, setYear] = useState<number>(0);
    const [grade, setGrade] = useState<number | ''>('');
    const [tab, setTab] = useState('overview');
    const [nav, setNav] = useState<Record<string, any>>({});
    const [rev, setRev] = useState(0);
    const [ov, setOv] = useState<any>(null);
    const [reassign, setReassign] = useState<number | null>(null);
    const [swap, setSwap] = useState<number | null>(null);
    const [bulk, setBulk] = useState<{ subject_id?: number; teacher_id?: number } | null>(null);
    const [teacher, setTeacher] = useState<number | null>(null);

    // đọc ?class_id=… (liên kết từ trang khác) để mở thẳng tab Theo lớp
    useEffect(() => {
        try { const c = new URLSearchParams(window.location.search).get('class_id'); if (c) { setNav({ class_id: c }); setTab('classes'); } } catch {}
    }, []);

    useEffect(() => {
        asg.meta(year || undefined).then((m) => { setMeta(m); if (!year) setYear(m.year); setErr(''); }).catch((e) => setErr(e.message));
    }, [year, rev]);
    useEffect(() => { if (year) asg.overview(year).then(setOv).catch(() => {}); }, [year, rev]);

    const changed = useCallback(() => setRev((r) => r + 1), []);
    const notify = useCallback((ok: boolean, msg: string) => (ok ? toast.ok(msg) : toast.fail(msg)), []); // eslint-disable-line
    const go = useCallback((t: string, extra?: Record<string, any>) => { setNav(extra ?? {}); setTab(t); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);

    if (err) return <ErrorBox msg={err} retry={() => setRev((r) => r + 1)} />;
    if (!meta || !year) return <div className="as"><Skel rows={6} /></div>;

    const ctx: Ctx = {
        year, grade, meta, rev, notify, go, changed, nav,
        openReassign: setReassign, openTeacher: setTeacher, openBulk: (p) => setBulk(p ?? {}), openSwap: setSwap,
    };
    const badge: Record<string, number> = { conflicts: ov?.kpi?.conflicts ?? 0, suggest: ov?.kpi?.levels?.over ?? 0 };
    const yearLabel = meta.years.find((y: any) => y.id === year)?.label ?? '';

    return (
        <div className="as">
            <div className="as-hero">
                <div>
                    <h1>Phân công giảng dạy</h1>
                    <p>Năm học {yearLabel} · {meta.classes.length} lớp · {meta.teachers.filter((t: any) => t.status === 'active').length} giáo viên · dữ liệu thật từ hệ thống</p>
                </div>
                <div className="as-acts">
                    <select className="as-sel" value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Năm học">
                        {meta.years.map((y: any) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}
                    </select>
                    <select className="as-sel" value={grade} onChange={(e) => setGrade(e.target.value ? Number(e.target.value) : '')} aria-label="Khối">
                        <option value="">Tất cả khối</option>{[10, 11, 12].map((g) => <option key={g} value={g}>Khối {g}</option>)}
                    </select>
                    <button className="as-btn" onClick={changed}>↻ Làm mới</button>
                    <button className="as-btn pri" onClick={() => setBulk({})}>⚡ Phân công hàng loạt</button>
                </div>
            </div>

            <nav className="as-tabs" role="tablist">
                {TABS.map((t) => (
                    <button key={t.k} role="tab" aria-selected={tab === t.k} className={`as-tab ${tab === t.k ? 'on' : ''}`} onClick={() => go(t.k)}>
                        <span>{t.i}</span>{t.l}{badge[t.k] > 0 && <em>{badge[t.k]}</em>}
                    </button>
                ))}
            </nav>

            {tab === 'overview' && <OverviewView ctx={ctx} ov={ov} />}
            {tab === 'matrix' && <MatrixView ctx={ctx} />}
            {tab === 'classes' && <ClassesView ctx={ctx} />}
            {tab === 'teachers' && <TeachersView key={JSON.stringify(nav)} ctx={ctx} />}
            {tab === 'suggest' && <SuggestView ctx={ctx} />}
            {tab === 'conflicts' && <ConflictsView ctx={ctx} />}
            {tab === 'history' && <HistoryView ctx={ctx} />}

            {reassign && <ReassignModal csId={reassign} ctx={ctx} onClose={() => setReassign(null)} />}
            {swap && <SwapModal csId={swap} ctx={ctx} onClose={() => setSwap(null)} />}
            {bulk && <BulkModal preset={bulk} ctx={ctx} onClose={() => setBulk(null)} />}
            {teacher && <TeacherDrawer id={teacher} ctx={ctx} onClose={() => setTeacher(null)} />}
            <Toast t={toast.t} clear={toast.clear} />
        </div>
    );
}