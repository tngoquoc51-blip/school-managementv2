'use client';
// Công văn – Ban giám hiệu  (/bgh/documents)
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import './_dc/dc.css';
import { Btn, DcContext, ErrorBox, Ico, Loading, dc, useLoad, useToast, type DCtx, type FormState, type Meta } from './_dc/lib';
import { DocDrawer } from './_dc/drawer';
import { DocForm } from './_dc/form';
import { TabOverview } from './_dc/tab-overview';
import { TabList } from './_dc/tab-list';
import { TabQueue } from './_dc/tab-queue';
import { TabReport } from './_dc/tab-report';
import { TabCatalog } from './_dc/tab-catalog';

const TABS = [
    { id: 'tongquan', t: 'Tổng quan', i: 'chart' }, { id: 'den', t: 'Văn bản đến', i: 'inbox' }, { id: 'di', t: 'Văn bản đi & nội bộ', i: 'send' },
    { id: 'xuly', t: 'Cần xử lý', i: 'bell' }, { id: 'baocao', t: 'Báo cáo', i: 'chart' }, { id: 'danhmuc', t: 'Danh mục & cài đặt', i: 'gear' },
];

function Documents() {
    const router = useRouter(); const path = usePathname(); const sp = useSearchParams();
    const tab = TABS.some((t) => t.id === sp.get('tab')) ? (sp.get('tab') as string) : 'tongquan';
    const [year, setYear] = useState(0); const [tick, setTick] = useState(0); const [stamp, setStamp] = useState(() => new Date()); const [auto, setAuto] = useState(true);
    const [docId, setDocId] = useState<number | null>(null);
    const [form, setForm] = useState<{ dir: FormState['direction']; edit: number | null; pre?: Partial<FormState> } | null>(null);
    const { toast, node } = useToast();
    const M = useLoad<Meta>(() => dc<Meta>('meta'), [tick]); const meta = M.data;
    const [badge, setBadge] = useState(0);
    useEffect(() => { if (meta && year === 0) setYear(meta.year); }, [meta, year]);
    useEffect(() => { dc<{ alerts: { level: string }[] }>(`overview?year=${year || ''}`).then((o) => setBadge(o.alerts.filter((a) => a.level === 'danger').length)).catch(() => setBadge(0)); }, [year, tick]);
    const bump = useCallback(() => { setTick((n) => n + 1); setStamp(new Date()); }, []);
    useEffect(() => { if (!auto) return; const t = setInterval(() => { if (document.visibilityState === 'visible' && !docId && !form) bump(); }, 90000); return () => clearInterval(t); }, [auto, bump, docId, form]);
    const go = useCallback((t: string, extra: Record<string, string> = {}) => { router.replace(`${path}?${new URLSearchParams({ tab: t, ...extra }).toString()}`, { scroll: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }, [router, path]);
    const init = useMemo(() => Object.fromEntries(sp.entries()), [sp]);
    const ctx = useMemo<DCtx | null>(() => (meta ? { meta, toast, openDoc: setDocId, openForm: (dir, edit = null, pre) => setForm({ dir, edit, pre }), go, tick, bump, year: year || meta.year } : null), [meta, toast, go, tick, bump, year]);
    const h = new Date().getHours(); const hello = h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';

    if (M.err && !meta) return <div className="dc"><ErrorBox msg={M.err} retry={() => M.reload()} /></div>;
    if (!meta || !ctx) return <div className="dc"><Loading rows={5} /></div>;
    const listKey = `${tab}-${sp.toString()}`;
    return (
        <DcContext.Provider value={ctx}>
            <div className="dc">
                <header className="dc-hero">
                    <div className="l"><span className="dc-hero-ic"><Ico n="stamp" s={26} /></span>
                        <div><small>{new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}</small><h1>{hello}, {meta.me.name}</h1><p>Quản lý công văn · {meta.settings.org_name || 'Nhà trường'} · {meta.me.title}</p></div></div>
                    <div className="r">
                        <label className="dc-year"><Ico n="cal" s={15} /><select value={ctx.year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Năm">{meta.years.map((y) => <option key={y} value={y}>Năm {y}</option>)}</select></label>
                        <button type="button" className={`dc-auto ${auto ? 'on' : ''}`} onClick={() => setAuto(!auto)} title="Tự làm mới mỗi 90 giây"><i />Tự làm mới</button>
                        <Btn icon="refresh" onClick={() => { bump(); toast('Đã làm mới.'); }}>Làm mới</Btn>
                        <button type="button" className="dc-btn hero" onClick={() => setForm({ dir: 'in', edit: null })}><Ico n="inbox" s={15} />Vào sổ đến</button>
                        <button type="button" className="dc-btn hero" onClick={() => setForm({ dir: 'out', edit: null })}><Ico n="edit" s={15} />Soạn văn bản</button>
                    </div>
                </header>
                <nav className="dc-tabs" role="tablist" aria-label="Các mục công văn">
                    {TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t.id} key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}><Ico n={t.i} s={16} />{t.t}{t.id === 'xuly' && badge > 0 && <em>{badge}</em>}</button>)}
                    <span className="stamp">Cập nhật {stamp.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                </nav>
                <main>
                    {tab === 'tongquan' && <TabOverview />}
                    {tab === 'den' && <TabList key={listKey} dir="in" init={init} />}
                    {tab === 'di' && <TabList key={listKey} dir="out" init={init} />}
                    {tab === 'xuly' && <TabQueue />}
                    {tab === 'baocao' && <TabReport />}
                    {tab === 'danhmuc' && <TabCatalog key={tick} />}
                </main>
                <DocDrawer id={docId} onClose={() => setDocId(null)} />
                {form && <DocForm open dir={form.dir} editId={form.edit} pre={form.pre} onClose={() => setForm(null)} />}
                {node}
            </div>
        </DcContext.Provider>
    );
}

export default function DocumentsPage() {
    return <Suspense fallback={<div className="dc"><Loading rows={5} /></div>}><Documents /></Suspense>;
}