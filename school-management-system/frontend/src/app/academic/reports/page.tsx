'use client';
import './reports.css';
import { useCallback, useState } from 'react';
import { fmt, SEM, Toast, useGet } from './_lib/rp';
import OverviewTab from './_components/OverviewTab';
import ClassesTab from './_components/ClassesTab';
import SubjectsTab from './_components/SubjectsTab';
import AttentionTab from './_components/AttentionTab';
import RankingTab from './_components/RankingTab';

type T = { id: number; m: string; k: 'ok' | 'err'; t?: string };

/** Báo cáo thống kê (Giáo vụ) — dữ liệu thật từ /api/gv/reports-hub/* (sm_grades, sm_conduct, sm_att_records, sm_enrollments…). */
export default function ReportsPage() {
    const [tab, setTab] = useState<'overview' | 'classes' | 'subjects' | 'attention' | 'ranking'>('overview');
    const [f, setF] = useState({ semester: 'year', grade: '', classId: '' });
    const [toasts, setToasts] = useState<T[]>([]);
    const toast: Toast = useCallback((m, k = 'ok', t) => {
        const id = Date.now() + Math.random();
        setToasts((l) => [...l.slice(-3), { id, m, k, t }]);
        setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), k === 'err' ? 6500 : 3800);
    }, []);
    const meta = useGet<any>('meta');
    const ov = useGet<any>('overview', { semester: f.semester, grade: f.grade, class_id: f.classId });
    const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v, ...(k === 'grade' ? { classId: '' } : {}) }));

    if (meta.err) return <div className="rp"><div className="rp-card rp-empty">{meta.err}<br /><br /><button className="rp-btn pri" onClick={meta.reload}>Thử lại</button></div></div>;
    if (!meta.data) return <div className="rp"><div className="rp-empty">Đang tải báo cáo…</div></div>;
    const s = ov.data?.summary;
    const classOpts = (meta.data.classes as any[]).filter((c) => !f.grade || String(c.grade) === f.grade);

    return (
        <div className="rp">
            <header className="rp-hero">
                <div className="rp-top">
                    <div><h1>Báo cáo thống kê</h1><p>Năm học {meta.data.year.label} · {SEM[f.semester]}{f.grade ? ` · Khối ${f.grade}` : ' · Toàn trường'}{f.classId ? ` · ${classOpts.find((c) => String(c.id) === f.classId)?.name ?? ''}` : ''}</p></div>
                    <div className="rp-filters">
                        <select className="rp-sel" value={f.semester} onChange={(e) => set('semester', e.target.value)} aria-label="Học kỳ"><option value="year">Cả năm</option><option value="1">Học kỳ 1</option><option value="2">Học kỳ 2</option></select>
                        <select className="rp-sel" value={f.grade} onChange={(e) => set('grade', e.target.value)} aria-label="Khối"><option value="">Mọi khối</option><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select>
                        <select className="rp-sel" value={f.classId} onChange={(e) => set('classId', e.target.value)} aria-label="Lớp"><option value="">Mọi lớp</option>{classOpts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                        <button className="rp-btn" onClick={() => window.print()}>In báo cáo</button>
                    </div>
                </div>
                <div className="rp-kpis">
                    <div className="rp-kpi"><span>Học sinh</span><b>{s?.students ?? '—'}</b><small>{s ? `${s.male} nam · ${s.female} nữ` : ''}</small></div>
                    <div className="rp-kpi"><span>Điểm trung bình</span><b>{fmt(s?.avg)}</b></div>
                    <div className="rp-kpi"><span>Khá – Giỏi</span><b>{s ? `${s.pct_good}%` : '—'}</b></div>
                    <div className="rp-kpi"><span>Yếu – Kém</span><b>{s ? `${s.pct_weak}%` : '—'}</b></div>
                    <div className="rp-kpi"><span>Hạnh kiểm Tốt</span><b>{s ? `${s.pct_conduct_good}%` : '—'}</b></div>
                    <div className="rp-kpi"><span>Chuyên cần</span><b>{s?.att_rate != null ? `${s.att_rate}%` : '—'}</b><small>{s ? `${s.abs_unexcused} buổi vắng không phép` : ''}</small></div>
                </div>
                <nav className="rp-tabs">
                    {([['overview', 'Tổng quan'], ['classes', 'Theo lớp'], ['subjects', 'Theo môn'], ['attention', 'Cần quan tâm'], ['ranking', 'Xếp hạng']] as const).map(([k, l]) => (
                        <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{k === 'attention' && ov.data?.attention_count ? <i>{ov.data.attention_count}</i> : null}</button>))}
                </nav>
            </header>
            <main>
                {tab === 'overview' && (ov.err ? <div className="rp-note b">{ov.err}</div> : ov.data ? <OverviewTab d={ov.data} /> : <div className="rp-empty">Đang tải…</div>)}
                {tab === 'classes' && <ClassesTab semester={f.semester} grade={f.grade} toast={toast} />}
                {tab === 'subjects' && <SubjectsTab semester={f.semester} grade={f.grade} />}
                {tab === 'attention' && <AttentionTab semester={f.semester} grade={f.grade} classId={f.classId} classes={meta.data.classes} toast={toast} />}
                {tab === 'ranking' && <RankingTab semester={f.semester} grade={f.grade} />}
            </main>
            <div className="rp-toasts">{toasts.map((t) => <div key={t.id} className={`rp-toast ${t.k === 'err' ? 'err' : ''}`}>{t.t && <b>{t.t}</b>}{t.m}</div>)}</div>
        </div>
    );
}