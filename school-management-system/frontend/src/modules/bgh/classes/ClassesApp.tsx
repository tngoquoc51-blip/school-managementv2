'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './classes.css';
import { cApi, errMsg } from './api';
import { BcProvider, DetailTab, Preset, TabId } from './ctx';
import { Icon, Seg, Skeleton, UIProvider, useUI } from './ui';
import OverviewTab from './OverviewTab';
import ClassListTab from './ClassListTab';
import ClassDetail from './ClassDetail';
import HomeroomTab from './HomeroomTab';
import TransfersTab from './TransfersTab';
import NotesTab from './NotesTab';
import SettingsTab from './SettingsTab';
import LogsTab from './LogsTab';
import { ClassFormModal } from './Modals';
import type { ClassRow, Meta } from './types';

const TABS: { id: TabId; label: string; icon: string }[] = [
    { id: 'overview', label: 'Tổng quan', icon: 'grid' }, { id: 'classes', label: 'Danh sách lớp', icon: 'layers' }, { id: 'homeroom', label: 'Chủ nhiệm & phân công', icon: 'user' },
    { id: 'transfers', label: 'Chuyển lớp', icon: 'swap' }, { id: 'notes', label: 'Chỉ đạo', icon: 'clipboard' }, { id: 'settings', label: 'Cấu hình', icon: 'settings' }, { id: 'logs', label: 'Nhật ký', icon: 'list' },
];

const TAB_IDS: TabId[] = TABS.map((t) => t.id);
const DETAIL_IDS: DetailTab[] = ['overview', 'students', 'teaching', 'academic', 'conduct', 'notes'];
type Open = { id: number; tab?: DetailTab } | null;

/** Trạng thái màn hình được lưu trong địa chỉ: #tab=classes&class=19&ctab=students */
function readHash(): { tab: TabId; cls: Open } {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const t = h.get('tab') as TabId;
    const c = Number(h.get('class'));
    const ct = h.get('ctab') as DetailTab;
    return { tab: TAB_IDS.includes(t) ? t : 'overview', cls: c > 0 ? { id: c, tab: DETAIL_IDS.includes(ct) ? ct : undefined } : null };
}
const hashOf = (t: TabId, c: Open) => `#tab=${t}${c ? `&class=${c.id}&ctab=${c.tab || 'overview'}` : ''}`;

function App() {
    const { toast } = useUI();
    const [meta, setMeta] = useState<Meta | null>(null);
    const [fail, setFail] = useState('');
    const [yearId, setYearId] = useState(0);
    const [semester, setSemester] = useState(0);
    const [days, setDays] = useState(30);
    const [classes, setClasses] = useState<ClassRow[]>([]);
    const [tab, setTab] = useState<TabId>('overview');
    const [tick, setTick] = useState(0);
    const [preset, setPreset] = useState<Preset | null>(null);
    const [open, setOpen] = useState<Open>(null);
    const tabRef = useRef<TabId>('overview');
    tabRef.current = tab;
    const [creating, setCreating] = useState(false);

    // ---- tự động cập nhật dữ liệu từ máy chủ ----
    const [auto, setAuto] = useState(true);
    const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
    const [justUpdated, setJustUpdated] = useState(false);
    const stampRef = useRef('');
    const lastFullRef = useRef(Date.now());

    const refresh = useCallback(() => { lastFullRef.current = Date.now(); setTick((t) => t + 1); }, []);
    useEffect(() => { try { if (localStorage.getItem('bc_auto') === '0') setAuto(false); } catch { /* bỏ qua */ } }, []);
    const toggleAuto = () => setAuto((v) => { const n = !v; try { localStorage.setItem('bc_auto', n ? '1' : '0'); } catch { /* bỏ qua */ } return n; });

    useEffect(() => {
        cApi.meta().then((m) => {
            setMeta(m); setYearId(m.current_year_id); setDays(m.settings.window_days || 30);
            setSemester(m.semesters.find((s) => s.school_year_id === m.current_year_id && s.is_current)?.code || 1);
        }).catch((e) => { setFail(errMsg(e)); toast('error', 'Không kết nối được máy chủ', errMsg(e)); });
    }, [toast]);

    useEffect(() => {
        if (!yearId) return;
        let live = true;
        cApi.classes({ year_id: yearId, semester, days, per_page: 100 }).then((r) => { if (live) { setClasses(r.data); setUpdatedAt(new Date()); } }).catch((e) => toast('error', 'Không tải được danh sách lớp', errMsg(e)));
        return () => { live = false; };
    }, [yearId, semester, days, tick, toast]);

    // chuyển màn hình và ghi vào lịch sử trình duyệt để nút Quay lại lùi từng bước
    const nav = useCallback((t: TabId, cls: Open, mode: 'push' | 'replace' = 'push') => {
        setTab(t); setOpen(cls);
        const state = { bc: 1, open: cls ? 1 : 0 };
        if (mode === 'push') window.history.pushState(state, '', hashOf(t, cls)); else window.history.replaceState(state, '', hashOf(t, cls));
    }, []);
    // ghi nhớ dấu vân tay sau mỗi lần tải để lần hỏi tiếp theo so sánh
    useEffect(() => {
        if (!yearId) return;
        cApi.pulse(yearId).then((r) => { stampRef.current = r.stamp; }).catch(() => { /* bỏ qua */ });
    }, [yearId, tick]);

    // hỏi máy chủ mỗi 30 giây (và khi quay lại tab): dữ liệu đổi thì tải lại; 5 phút tải lại toàn bộ một lần
    useEffect(() => {
        if (!yearId || !auto) return;
        let busy = false;
        const check = async () => {
            if (busy || document.hidden) return;
            busy = true;
            try {
                if (Date.now() - lastFullRef.current > 5 * 60 * 1000) { refresh(); setJustUpdated(true); return; }
                const r = await cApi.pulse(yearId);
                if (stampRef.current && r.stamp !== stampRef.current) { stampRef.current = r.stamp; refresh(); setJustUpdated(true); }
                else if (!stampRef.current) stampRef.current = r.stamp;
            } catch { /* mất mạng tạm thời: lần sau thử lại */ } finally { busy = false; }
        };
        const id = window.setInterval(check, 30000);
        const onVisible = () => { if (!document.hidden) check(); };
        document.addEventListener('visibilitychange', onVisible);
        window.addEventListener('focus', onVisible);
        return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible); };
    }, [yearId, auto, refresh]);

    useEffect(() => { if (!justUpdated) return; const t = window.setTimeout(() => setJustUpdated(false), 4000); return () => window.clearTimeout(t); }, [justUpdated]);

    const go = useCallback((t: TabId, filters?: Record<string, string | boolean>) => { if (filters) setPreset({ nonce: Date.now(), filters }); nav(t, null); }, [nav]);
    const openClass = useCallback((id: number, t?: DetailTab) => nav(tabRef.current, { id, tab: t }), [nav]);
    const closeClass = useCallback(() => {
        if (window.history.state?.open) window.history.back(); else nav(tabRef.current, null, 'replace');
    }, [nav]);
    const onDetailTab = useCallback((ct: DetailTab) => {
        setOpen((o) => { if (o && o.tab !== ct) window.history.replaceState({ bc: 1, open: 1 }, '', hashOf(tabRef.current, { id: o.id, tab: ct })); return o && { ...o, tab: ct }; });
    }, []);

    // mở lại đúng màn hình khi tải trang hoặc bấm Quay lại / Tiến tới
    useEffect(() => {
        const apply = () => { const r = readHash(); setTab(r.tab); setOpen(r.cls); };
        apply();
        window.addEventListener('popstate', apply);
        return () => window.removeEventListener('popstate', apply);
    }, []);

    const scope = useMemo(() => ({ year_id: yearId, semester, days }), [yearId, semester, days]);
    const pill = useMemo(() => ({
        classes: classes.filter((c) => c.level === 'bad').length, homeroom: classes.filter((c) => c.status === 'active' && !c.homeroom_teacher_id).length,
        notes: classes.reduce((a, c) => a + c.notes_open, 0),
    } as Record<string, number>), [classes]);

    if (fail) return <div className="bc"><div className="bc-wrap"><div className="bc-card"><div className="bc-callout bad"><Icon n="alert" /><div><b>Không kết nối được API Lớp học.</b> {fail}<br />Kiểm tra: máy chủ Laravel đang chạy, đã chạy file SQL <span className="bc-code">bghclass_schema.sql</span> hoặc <span className="bc-code">php artisan migrate</span>, và đã thêm đoạn route <span className="bc-code">v1/bgh/classes</span> vào routes/api.php.</div></div></div></div></div>;
    if (!meta || !yearId) return <div className="bc"><div className="bc-wrap"><div className="bc-card"><Skeleton rows={9} /></div></div></div>;

    const isPrincipal = ['principal', 'super_admin', 'admin'].includes(meta.me.role);
    const semesters = meta.semesters.filter((s) => s.school_year_id === yearId);

    return (
        <BcProvider value={{ meta, scope, classes, tick, refresh, openClass, go, preset, isPrincipal, openCreate: () => setCreating(true) }}>
            <div className="bc">
                <div className="bc-wrap">
                    <header className="bc-mast">
                        <div>
                            <h1><span className="mk"><Icon n="layers" size={22} /></span>Lớp học</h1>
                            <p>Theo dõi sĩ số, học tập, chuyên cần và nề nếp của từng lớp; phân công giáo viên, chuyển lớp và giao chỉ đạo ngay trên hồ sơ lớp.</p>
                        </div>
                        <div className="bc-pick">
                            <select className="bc-sel" aria-label="Năm học" value={yearId} onChange={(e) => { const y = Number(e.target.value); setYearId(y); setSemester(meta.semesters.find((s) => s.school_year_id === y && s.is_current)?.code || meta.semesters.find((s) => s.school_year_id === y)?.code || 1); }}>
                                {meta.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}
                            </select>
                            <Seg value={String(semester)} label="Học kỳ" onChange={(v) => setSemester(Number(v))} options={(semesters.length ? semesters : [{ code: 1 }, { code: 2 }] as { code: number }[]).map((s) => ({ v: String(s.code), label: `HK${s.code}` }))} />
                            <select className="bc-sel" aria-label="Số ngày tính chuyên cần" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[14, 30, 60, 90].map((d) => <option key={d} value={d}>Chuyên cần {d} ngày</option>)}</select>
                            <button className={`bc-live${auto ? '' : ' off'}${justUpdated ? ' flash' : ''}`} onClick={toggleAuto} aria-pressed={auto}
                                    title={auto ? 'Số liệu tự cập nhật khi dữ liệu trong hệ thống thay đổi. Bấm để tắt.' : 'Đang tắt tự cập nhật. Bấm để bật.'}>
                                <i />{justUpdated ? 'Vừa cập nhật' : auto ? 'Tự động cập nhật' : 'Tự cập nhật: tắt'}{updatedAt && !justUpdated ? ` · ${updatedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}
                            </button>
                            <button className="bc-btn" onClick={refresh} title="Tải lại số liệu ngay"><Icon n="refresh" /> Làm mới</button>
                        </div>
                    </header>

                    <nav className="bc-tabs" role="tablist" aria-label="Chức năng lớp học">
                        {TABS.map((t) => <button key={t.id} role="tab" aria-selected={tab === t.id} className="bc-tab" onClick={() => nav(t.id, null)}><Icon n={t.icon} />{t.label}{(pill[t.id] || 0) > 0 && <span className="bc-pill">{pill[t.id]}</span>}</button>)}
                    </nav>

                    {tab === 'overview' && <OverviewTab />}
                    {tab === 'classes' && <ClassListTab />}
                    {tab === 'homeroom' && <HomeroomTab />}
                    {tab === 'transfers' && <TransfersTab />}
                    {tab === 'notes' && <NotesTab />}
                    {tab === 'settings' && <SettingsTab />}
                    {tab === 'logs' && <LogsTab />}
                </div>
                {open && <ClassDetail key={open.id} id={open.id} initialTab={open.tab} onClose={closeClass} onTabChange={onDetailTab} />}
                {creating && <ClassFormModal onClose={() => setCreating(false)} onDone={(id) => { refresh(); if (id) openClass(id, 'teaching'); }} />}
            </div>
        </BcProvider>
    );
}

export default function ClassesApp() {
    return <UIProvider><App /></UIProvider>;
}