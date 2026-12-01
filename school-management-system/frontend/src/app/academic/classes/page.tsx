'use client';
// Quản lý lớp – Giáo vụ  (/academic/classes)
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import './_cl/cl.css';
import { Btn, ClContext, ErrorBox, Ico, Loading, cl, useLoad, useToast, type ClCtx, type Meta } from './_cl/lib';
import { ClassDrawer } from './_cl/drawer';
import { ClassForm, MoveModal } from './_cl/form';
import { TabOverview } from './_cl/tab-overview';
import { TabClasses } from './_cl/tab-classes';
import { TabGvcn } from './_cl/tab-gvcn';
import { TabMove } from './_cl/tab-move';
import { TabReport } from './_cl/tab-report';
import { TabLog } from './_cl/tab-log';

const TABS = [
    { id: 'tongquan', t: 'Tổng quan', i: 'chart' }, { id: 'lop', t: 'Danh sách lớp', i: 'home' }, { id: 'gvcn', t: 'Giáo viên chủ nhiệm', i: 'user' },
    { id: 'chuyenlop', t: 'Chuyển lớp & xếp lớp', i: 'swap' }, { id: 'baocao', t: 'Báo cáo', i: 'file' }, { id: 'nhatky', t: 'Nhật ký', i: 'list' },
];

function Classes() {
    const router = useRouter(); const path = usePathname(); const sp = useSearchParams();
    const tab = TABS.some((t) => t.id === sp.get('tab')) ? (sp.get('tab') as string) : 'tongquan';
    const [year, setYear] = useState(0); const [tick, setTick] = useState(0); const [stamp, setStamp] = useState(() => new Date()); const [auto, setAuto] = useState(true);
    const [drawer, setDrawer] = useState<{ id: number; tab: string } | null>(null);
    const [form, setForm] = useState<{ edit: number | null } | null>(null);
    const [move, setMove] = useState<{ ids: number[]; from: number | null } | null>(null);
    const { toast, node } = useToast();
    const M = useLoad<Meta>(() => cl<Meta>(`meta${year ? `?year_id=${year}` : ''}`), [tick, year]); const meta = M.data;
    useEffect(() => { if (meta && year === 0) setYear(meta.year_id); }, [meta, year]);
    const bump = useCallback(() => { setTick((n) => n + 1); setStamp(new Date()); }, []);
    useEffect(() => { if (!auto) return; const t = setInterval(() => { if (document.visibilityState === 'visible' && !drawer && !form && !move) bump(); }, 120000); return () => clearInterval(t); }, [auto, bump, drawer, form, move]);
    const go = useCallback((t: string, extra: Record<string, string> = {}) => { router.replace(`${path}?${new URLSearchParams({ tab: t, ...extra }).toString()}`, { scroll: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }, [router, path]);
    const init = useMemo(() => Object.fromEntries(sp.entries()), [sp]);
    const ctx = useMemo<ClCtx | null>(() => (meta ? {
        meta, toast, openClass: (id, t = 'tq') => setDrawer({ id, tab: t }), openForm: (e = null) => setForm({ edit: e }), openMove: (ids = [], from = null) => setMove({ ids, from }),
        go, tick, bump, yearId: year || meta.year_id, editable: meta.editable,
    } : null), [meta, toast, go, tick, bump, year]);

    if (M.err && !meta) return <div className="cl"><ErrorBox msg={M.err} retry={() => M.reload()} /></div>;
    if (!meta || !ctx) return <div className="cl"><Loading rows={5} /></div>;
    const h = new Date().getHours(); const hello = h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
    const key = `${tab}-${sp.toString()}`;
    return (
        <ClContext.Provider value={ctx}>
            <div className="cl">
                <header className="cl-hero">
                    <div className="l"><span className="cl-hero-ic"><Ico n="home" s={26} /></span>
                        <div><small>{new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</small><h1>{hello}, {meta.me.name}</h1><p>Quản lý lớp học · phân công GVCN · chuyển lớp · báo cáo</p></div></div>
                    <div className="r">
                        <label className="cl-year"><Ico n="cal" s={15} /><select value={ctx.yearId} onChange={(e) => setYear(Number(e.target.value))} aria-label="Năm học">{meta.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select></label>
                        <button type="button" className={`cl-auto ${auto ? 'on' : ''}`} onClick={() => setAuto(!auto)} title="Tự làm mới mỗi 2 phút"><i />Tự làm mới</button>
                        <Btn icon="refresh" onClick={() => { bump(); toast('Đã làm mới.'); }}>Làm mới</Btn>
                        {meta.editable && <><button type="button" className="cl-btn hero" onClick={() => setForm({ edit: null })}><Ico n="plus" s={15} />Thêm lớp</button><button type="button" className="cl-btn hero" onClick={() => setMove({ ids: [], from: null })}><Ico n="swap" s={15} />Chuyển lớp</button></>}
                    </div>
                </header>
                {!meta.editable && <div className="cl-warnbox"><Ico n="lock" s={16} /><span>Đang xem năm học cũ – chỉ đọc, không thể thay đổi lớp hoặc chuyển học sinh.</span></div>}
                <nav className="cl-tabs" role="tablist" aria-label="Các mục quản lý lớp">
                    {TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t.id} key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}><Ico n={t.i} s={16} />{t.t}</button>)}
                    <span className="stamp">Cập nhật {stamp.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                </nav>
                <main>
                    {tab === 'tongquan' && <TabOverview />}
                    {tab === 'lop' && <TabClasses key={key} init={init} />}
                    {tab === 'gvcn' && <TabGvcn key={key} init={init} />}
                    {tab === 'chuyenlop' && <TabMove />}
                    {tab === 'baocao' && <TabReport />}
                    {tab === 'nhatky' && <TabLog />}
                </main>
                <ClassDrawer id={drawer?.id ?? null} tab0={drawer?.tab || 'tq'} onClose={() => setDrawer(null)} />
                <ClassForm open={!!form} editId={form?.edit ?? null} onClose={() => setForm(null)} />
                <MoveModal open={!!move} ids0={move?.ids || []} from={move?.from ?? null} onClose={() => setMove(null)} />
                {node}
            </div>
        </ClContext.Provider>
    );
}

export default function ClassesPage() {
    return <Suspense fallback={<div className="cl"><Loading rows={5} /></div>}><Classes /></Suspense>;
}