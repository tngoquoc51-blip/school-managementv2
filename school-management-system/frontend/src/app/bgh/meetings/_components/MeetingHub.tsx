'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { mt } from '../_lib/api';
import { FeedbackProvider, useFeedback } from '../_lib/feedback';
import { PlError } from '../_lib/http';
import type { Detail, Filters, FormState, ListMeta, Meeting, Options, Stats } from '../_lib/types';
import { addDays, addMonths, monthGrid, sod, startOfWeek, toInput, ymd } from '../_lib/util';
import ActionsView from './ActionsView';
import CalendarView from './CalendarView';
import Dashboard from './Dashboard';
import ListView from './ListView';
import MeetingDrawer from './MeetingDrawer';
import MeetingForm from './MeetingForm';
import RoomsView from './RoomsView';
import { Icon } from './ui';
import '../meetings.css';

type View = 'dashboard' | 'calendar' | 'list' | 'rooms' | 'actions';
const VIEWS: { id: View; label: string; icon: string }[] = [
    { id: 'dashboard', label: 'Tổng quan', icon: 'grid' }, { id: 'calendar', label: 'Lịch', icon: 'cal' }, { id: 'list', label: 'Danh sách', icon: 'list' },
    { id: 'rooms', label: 'Phòng họp', icon: 'door' }, { id: 'actions', label: 'Nhiệm vụ sau họp', icon: 'task' },
];
const QUICK: [string, string][] = [['', 'Tất cả'], ['today', 'Hôm nay'], ['week', 'Tuần này'], ['upcoming', 'Sắp diễn ra'], ['past', 'Đã qua'], ['minutes_missing', 'Thiếu biên bản']];
const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
const DEF: Filters = { q: '', type: '', status: '', department: '' };

function Inner() {
    const { toast } = useFeedback();
    const root = useRef<HTMLDivElement>(null);
    const [opts, setOpts] = useState<Options | null>(null);
    const [view, setView] = useState<View>('dashboard');
    const [calMode, setCalMode] = useState<'month' | 'week'>('month');
    const [cursor, setCursor] = useState<Date>(() => sod(new Date()));
    const [f, setF] = useState<Filters>(DEF);
    const [qIn, setQIn] = useState('');
    const [quick, setQuick] = useState('');
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<Meeting[]>([]);
    const [meta, setMeta] = useState<ListMeta | null>(null);
    const [stats, setStats] = useState<Stats | null>(null);
    const [today, setToday] = useState<Meeting[]>([]);
    const [upcoming, setUpcoming] = useState<Meeting[]>([]);
    const [needs, setNeeds] = useState<Meeting[]>([]);
    const [loading, setLoading] = useState(true);
    const [fatal, setFatal] = useState<{ message: string; status?: number } | null>(null);
    const [tick, setTick] = useState(0);
    const [drawer, setDrawer] = useState<number | null>(null);
    const [form, setForm] = useState<null | { initial?: Detail | null; prefill?: Partial<FormState> }>(null);
    const [full, setFull] = useState(false);
    const [syncedAt, setSyncedAt] = useState<Date | null>(null);

    const refresh = useCallback(() => setTick((t) => t + 1), []);

    /* tùy chọn (nhân sự, phòng, tổ…) */
    useEffect(() => { mt.options().then(setOpts).catch((e) => setFatal({ message: e.message, status: e instanceof PlError ? e.status : undefined })); }, []);

    /* khoảng ngày cần tải cho lịch / phòng */
    const range = useMemo(() => {
        if (view === 'rooms') return { from: ymd(cursor), to: ymd(cursor) };
        if (calMode === 'week') { const s = startOfWeek(cursor); return { from: ymd(s), to: ymd(addDays(s, 6)) }; }
        const g = monthGrid(cursor);
        return { from: ymd(g[0]), to: ymd(g[41]) };
    }, [view, calMode, cursor]);

    const filterQ = useMemo(() => ({ q: f.q, type: f.type, status: f.status, department: f.department }), [f]);

    /* dữ liệu theo màn hình – tải im lặng khi tự làm mới */
    useEffect(() => {
        if (!opts) return;
        let dead = false;
        setLoading(true);
        const done = () => { if (!dead) { setLoading(false); setSyncedAt(new Date()); setFatal(null); } };
        const fail = (e: any) => { if (!dead) { setLoading(false); setFatal({ message: e.message, status: e instanceof PlError ? e.status : undefined }); } };
        if (view === 'dashboard') {
            Promise.all([mt.stats(), mt.list({ view: 'today', all: 1 }), mt.list({ view: 'upcoming', per_page: 6 }), mt.list({ view: 'minutes_missing', per_page: 5, dir: 'desc' })])
                .then(([s, t, u, n]) => { if (dead) return; setStats(s); setToday(t.rows); setUpcoming(u.rows); setNeeds(n.rows); done(); }).catch(fail);
        } else if (view === 'calendar' || view === 'rooms') {
            mt.list({ ...filterQ, ...range, all: 1 }).then((r) => { if (dead) return; setRows(r.rows); setMeta(r.meta); done(); }).catch(fail);
        } else if (view === 'list') {
            mt.list({ ...filterQ, view: quick, page, per_page: 15, dir: quick === 'past' || quick === 'minutes_missing' ? 'desc' : 'asc' })
                .then((r) => { if (dead) return; setRows(r.rows); setMeta(r.meta); done(); }).catch(fail);
        } else { setLoading(false); }
        return () => { dead = true; };
    }, [opts, view, range, filterQ, quick, page, tick]);

    /* tự làm mới mỗi 60 giây khi tab đang mở */
    useEffect(() => {
        const t = setInterval(() => { if (!document.hidden && !drawer && !form) refresh(); }, 60000);
        return () => clearInterval(t);
    }, [refresh, drawer, form]);

    /* debounce ô tìm kiếm */
    useEffect(() => { const t = setTimeout(() => { setF((s) => (s.q === qIn.trim() ? s : { ...s, q: qIn.trim() })); setPage(1); }, 350); return () => clearTimeout(t); }, [qIn]);

    const openNew = useCallback((prefill?: Partial<FormState>) => { if (opts) setForm({ prefill }); }, [opts]);
    const newOn = (d: Date, hour?: number) => {
        const p: Partial<FormState> = { date: ymd(d) };
        if (hour !== undefined) { p.start = `${String(hour).padStart(2, '0')}:00`; p.end = `${String(Math.min(hour + 1, 23)).padStart(2, '0')}:00`; }
        openNew(p);
    };

    /* phím tắt: N = tạo mới, T = hôm nay, ←/→ = chuyển kỳ */
    useEffect(() => {
        const k = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable || e.ctrlKey || e.metaKey || drawer || form) return;
            if (e.key === 'n') { e.preventDefault(); openNew(); }
            if (e.key === 't') setCursor(sod(new Date()));
            if (e.key === 'ArrowLeft') shift(-1);
            if (e.key === 'ArrowRight') shift(1);
            if (e.key === 'Escape' && full) setFull(false);
        };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [drawer, form, full, view, calMode, openNew]);

    const shift = (n: number) => setCursor((c) => (view === 'rooms' ? addDays(c, n) : calMode === 'week' ? addDays(c, 7 * n) : addMonths(c, n)));
    const title = view === 'rooms' ? '' : calMode === 'week' ? `${ymd(startOfWeek(cursor)).split('-').reverse().slice(0, 2).join('/')} – ${ymd(addDays(startOfWeek(cursor), 6)).split('-').reverse().join('/')}` : `${MONTHS[cursor.getMonth()]}, ${cursor.getFullYear()}`;

    const onQuick = (v: string) => { setQuick(v); setPage(1); setView('list'); };
    const onSaved = (id: number) => { setForm(null); refresh(); setDrawer(id); };

    const showFilters = view === 'calendar' || view === 'list';
    const live = stats?.ongoing ?? 0;

    return (
        <div ref={root} className={`mt${full ? ' mt--full' : ''}`}>
            <header className="mt-hero">
                <span className="mt-orb o1" /><span className="mt-orb o2" /><span className="mt-orb o3" />
                <div>
                    <div className="mt-crumb"><Icon n="cal" s={15} />Ban Giám hiệu · Điều hành</div>
                    <h1>Lịch công tác &amp; Họp</h1>
                    <p>Quản lý lịch họp BGH, hội đồng sư phạm, tổ chuyên môn, phụ huynh; kiểm tra trùng phòng – trùng người, điểm danh, biên bản và nhiệm vụ sau họp.</p>
                    <div className="mt-hero-meta">
                        {live > 0 && <span className="mt-live"><i />{live} cuộc họp đang diễn ra</span>}
                        {syncedAt && <span>Cập nhật lúc {syncedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>}
                        <span className="mt-keys"><kbd>N</kbd> tạo mới · <kbd>T</kbd> hôm nay · <kbd>←</kbd><kbd>→</kbd> chuyển kỳ</span>
                    </div>
                </div>
                <div className="mt-actions">
                    <button className="mt-btn glass" onClick={refresh} title="Làm mới dữ liệu"><Icon n="refresh" s={16} /></button>
                    <button className="mt-btn glass" onClick={() => setFull((v) => !v)} title="Toàn màn hình"><Icon n={full ? 'exit' : 'full'} s={16} />{full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
                    <button className="mt-btn white" disabled={!opts} onClick={() => openNew()}><Icon n="plus" s={17} />Tạo cuộc họp</button>
                </div>
            </header>

            {fatal && (
                <div className="mt-alert err big">
                    <Icon n="alert" s={22} />
                    <div>
                        <b>{fatal.status === 404 ? 'Chưa kết nối được API Lịch họp' : fatal.status === 500 ? 'Máy chủ báo lỗi' : 'Không tải được dữ liệu'}</b>
                        <p>{fatal.message}</p>
                        {fatal.status === 404 && <p className="mt-hint">Kiểm tra: đã chạy <code>php artisan migrate</code> (hoặc import <code>backend/database/sql/meetings.sql</code>), route <code>gv/meetings</code> đã có trong <code>routes/api.php</code>, và backend đang chạy ở cổng 8000.</p>}
                        {fatal.status === 500 && <p className="mt-hint">Thường do chưa tạo bảng <code>sm_meetings…</code>. Xem <code>backend/storage/logs/laravel.log</code>.</p>}
                        <button className="mt-btn sm" onClick={() => { setFatal(null); mt.options().then(setOpts).catch((e) => setFatal({ message: e.message, status: e instanceof PlError ? e.status : undefined })); refresh(); }}>Thử lại</button>
                    </div>
                </div>
            )}

            <div className="mt-bar">
                <nav className="mt-views" role="tablist">
                    {VIEWS.map((v) => <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}><Icon n={v.icon} s={16} />{v.label}</button>)}
                </nav>
                {(view === 'calendar' || view === 'rooms') && (
                    <div className="mt-nav">
                        <div className="mt-seg"><button onClick={() => shift(-1)} aria-label="Trước"><Icon n="chevL" s={16} /></button><button onClick={() => setCursor(sod(new Date()))}>Hôm nay</button><button onClick={() => shift(1)} aria-label="Sau"><Icon n="chevR" s={16} /></button></div>
                        {view === 'calendar' && <><b className="mt-ttl">{title}</b><div className="mt-seg"><button className={calMode === 'month' ? 'on' : ''} onClick={() => setCalMode('month')}>Tháng</button><button className={calMode === 'week' ? 'on' : ''} onClick={() => setCalMode('week')}>Tuần</button></div></>}
                    </div>
                )}
            </div>

            {showFilters && (
                <div className="mt-filters">
                    <label className="mt-search"><Icon n="search" s={16} /><input value={qIn} placeholder="Tìm theo tên, mã, địa điểm, chủ trì…" onChange={(e) => setQIn(e.target.value)} /></label>
                    <select value={f.type} onChange={(e) => { setF({ ...f, type: e.target.value }); setPage(1); }}><option value="">Mọi loại họp</option>{Object.entries(opts?.types ?? {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <select value={f.status} onChange={(e) => { setF({ ...f, status: e.target.value }); setPage(1); }}><option value="">Mọi trạng thái</option>{Object.entries(opts?.statuses ?? {}).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <select value={f.department} onChange={(e) => { setF({ ...f, department: e.target.value }); setPage(1); }}><option value="">Mọi tổ / bộ phận</option>{(opts?.departments ?? []).map((d) => <option key={d}>{d}</option>)}</select>
                    {(f.q || f.type || f.status || f.department) && <button className="mt-btn ghost sm" onClick={() => { setF(DEF); setQIn(''); setPage(1); }}><Icon n="x" s={14} />Xóa lọc</button>}
                </div>
            )}
            {view === 'list' && (
                <div className="mt-quick">
                    {QUICK.map(([k, l]) => <button key={k} className={quick === k ? 'on' : ''} onClick={() => { setQuick(k); setPage(1); }}>{l}{k === '' && meta ? <em>{Object.values(meta.summary).reduce((a, b) => a + b, 0)}</em> : null}</button>)}
                    {meta && <span className="mt-sum">{Object.entries(meta.summary).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${(opts?.statuses[k] ?? k).toLowerCase()}`).join(' · ')}</span>}
                </div>
            )}

            <main className="mt-main">
                {!opts && !fatal && <div className="mt-skel"><i style={{ height: 120 }} /><i style={{ height: 320 }} /></div>}
                {opts && view === 'dashboard' && <Dashboard stats={stats} today={today} upcoming={upcoming} needs={needs} opts={opts} loading={loading} onOpen={setDrawer} onCreate={() => openNew()} onQuick={onQuick} onActions={() => setView('actions')} />}
                {opts && view === 'calendar' && <CalendarView mode={calMode} cursor={cursor} rows={rows} opts={opts} loading={loading} onOpen={setDrawer} onCreate={newOn} onDay={(d) => { setCursor(d); setCalMode('week'); }} />}
                {opts && view === 'list' && <ListView rows={rows} meta={meta} opts={opts} loading={loading} page={page} onPage={setPage} onOpen={setDrawer} onCreate={() => openNew()} />}
                {opts && view === 'rooms' && <RoomsView day={cursor} rows={rows} opts={opts} onOpen={setDrawer} onCreate={(roomId) => openNew({ date: ymd(cursor), room_id: String(roomId) })} onShift={shift} onToday={() => setCursor(sod(new Date()))} />}
                {opts && view === 'actions' && <ActionsView opts={opts} tick={tick} onOpen={setDrawer} onChanged={refresh} />}
            </main>

            {drawer !== null && opts && <MeetingDrawer id={drawer} opts={opts} tick={tick} onClose={() => setDrawer(null)} onChanged={refresh} onEdit={(d) => { setForm({ initial: d }); }} />}
            {form && opts && <MeetingForm opts={opts} initial={form.initial} prefill={form.prefill} onClose={() => setForm(null)} onSaved={onSaved} />}
        </div>
    );
}

export default function MeetingHub() {
    return <FeedbackProvider><Inner /></FeedbackProvider>;
}