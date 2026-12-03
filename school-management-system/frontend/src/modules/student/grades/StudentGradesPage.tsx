'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import './grades.css';
import { get } from './api';
import { ErrorBox, Skeleton, ToastProvider, useLoad, useToast } from './ui';
import Overview from './Overview';
import GradeTable from './GradeTable';
import Goals from './Goals';
import Simulator from './Simulator';
import Compare from './Compare';
import Inquiries from './Inquiries';
import Notifications from './Notifications';
import PrintView from './PrintView';
import SubjectDetail from './SubjectDetail';

const TABS = [
    ['overview', '🏠 Tổng quan'], ['grades', '📋 Bảng điểm'], ['goals', '🎯 Mục tiêu'], ['simulate', '🧮 Giả lập'],
    ['compare', '⚖️ So sánh'], ['inquiries', '✉️ Thắc mắc'], ['notifications', '🔔 Thông báo'], ['print', '🖨 In & Xuất'],
];

function Shell() {
    const toast = useToast();
    const { data, loading, error, reload } = useLoad(() => get('/meta'), []);
    const [tab, setTab] = useState('overview');
    const [yearId, setYearId] = useState<number | null>(null);
    const [sem, setSem] = useState<number>(1);
    const [subj, setSubj] = useState<any>(null);
    const [full, setFull] = useState<boolean>(true);
    useEffect(() => { try { const v = localStorage.getItem('sg_full'); if (v === '0') setFull(false); } catch { /* bỏ qua */ } }, []);
    const toggleFull = () => { const n = !full; setFull(n); try { localStorage.setItem('sg_full', n ? '1' : '0'); } catch { /* bỏ qua */ } };
    const told = useRef(false);
    const meta: any = data?.data;

    useEffect(() => {
        if (!meta) return;
        if (yearId === null) { const cur = meta.years.find((y: any) => y.is_current) || meta.years[0]; setYearId(cur ? cur.year_id : 0); setSem(meta.current_semester === 2 ? 2 : 1); }
        if (!told.current && meta.unread > 0) { told.current = true; toast(`Bạn có ${meta.unread} thông báo điểm mới`, 'info'); }
    }, [meta]); // eslint-disable-line react-hooks/exhaustive-deps

    const go = useCallback((t: string, s?: number) => { setTab(t); if (s !== undefined) setSem(s); if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);
    const ctx: any = { meta, yearId, sem, setSem, go, reloadMeta: reload,
        openSubject: (id: number, s: number, y?: number) => setSubj({ id, sem: s, year: y }) };

    const wrap = (inner: any) => (
        <div className={'sg-shell' + (full ? ' full' : '')}>
            {full ? (
                <div className="sg-topbar sg-noprint">
                    <a className="sg-btn sm" href="/student/dashboard">← Cổng Học sinh</a>
                    <b>Bảng điểm · THPT Ngô Sỹ Liên</b>
                    <button className="sg-btn sm" onClick={toggleFull}>⤡ Thu nhỏ</button>
                </div>
            ) : null}
            {inner}
        </div>
    );
    if (loading && !meta) return wrap(<div className="sg-root"><div className="sg-grid"><Skeleton h={170} /><Skeleton h={300} /></div></div>);
    if (error) return wrap(<div className="sg-root"><ErrorBox msg={error} onRetry={reload} /></div>);
    if (!meta) return null;
    const st = meta.student;
    const cur = meta.years.find((y: any) => y.year_id === yearId);

    return wrap(
        <div className="sg-root">
            <div className="sg-hero sg-noprint">
                <div>
                    <h1>Bảng điểm của {st.name}</h1>
                    <div className="sub">Cổng học sinh · THPT Ngô Sỹ Liên</div>
                    <div className="sg-chips"><span className="sg-chip">Mã HS: {st.code}</span>{cur ? <span className="sg-chip">Lớp {cur.class_name}</span> : null}{cur ? <span className="sg-chip">Năm học {cur.label}</span> : null}{meta.open_inquiries ? <span className="sg-chip">{meta.open_inquiries} thắc mắc đang chờ</span> : null}</div>
                </div>
                <div className="sg-hero-r">
                    <select className="sg-select" value={yearId ?? ''} onChange={(e) => setYearId(Number(e.target.value))}>
                        {meta.years.map((y: any) => <option key={y.year_id} value={y.year_id}>Năm {y.label} · {y.class_name}</option>)}
                    </select>
                    {!full ? <button className="sg-btn sm" style={{ background: 'rgba(255,255,255,.16)', color: '#fff', borderColor: 'rgba(255,255,255,.3)' }} onClick={toggleFull}>⛶ Toàn màn hình</button> : null}
                    <button className="sg-bell" aria-label="Thông báo" onClick={() => go('notifications')}>🔔{meta.unread > 0 ? <b>{meta.unread}</b> : null}</button>
                </div>
            </div>

            <div className="sg-tabs sg-noprint">
                {TABS.map(([k, l]) => (
                    <button key={k} className={'sg-tab' + (tab === k ? ' on' : '')} onClick={() => go(k)}>{l}{k === 'notifications' && meta.unread > 0 ? <em>{meta.unread}</em> : null}{k === 'inquiries' && meta.open_inquiries > 0 ? <em>{meta.open_inquiries}</em> : null}</button>
                ))}
            </div>

            {!meta.years.length ? <div className="sg-card">Tài khoản chưa được ghi danh vào lớp nào. Liên hệ giáo vụ.</div> : yearId === null ? <Skeleton h={300} /> : (
                <div key={tab + ':' + yearId}>
                    {tab === 'overview' && <Overview ctx={ctx} />}
                    {tab === 'grades' && <GradeTable ctx={ctx} />}
                    {tab === 'goals' && <Goals ctx={ctx} />}
                    {tab === 'simulate' && <Simulator ctx={ctx} />}
                    {tab === 'compare' && <Compare ctx={ctx} />}
                    {tab === 'inquiries' && <Inquiries ctx={ctx} />}
                    {tab === 'notifications' && <Notifications ctx={ctx} />}
                    {tab === 'print' && <PrintView ctx={ctx} />}
                </div>
            )}
            {subj ? <SubjectDetail ctx={ctx} subjectId={subj.id} semester={subj.sem} yearId={subj.year} onClose={() => setSubj(null)} /> : null}
        </div>
    );
}

export default function StudentGradesPage() {
    return <ToastProvider><Shell /></ToastProvider>;
}