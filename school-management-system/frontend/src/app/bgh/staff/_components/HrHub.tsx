'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { hr } from '../_lib/api';
import { FeedbackProvider, useFeedback } from '../_lib/feedback';
import { PlError } from '../_lib/http';
import type { Dept, Employee, EmployeeDetail, Filters, ListMeta, Options, Stats, Workload as WorkloadData } from '../_lib/types';
import { downloadCsv, dmy, todayStr } from '../_lib/util';
import Contracts from './Contracts';
import Dashboard from './Dashboard';
import Departments from './Departments';
import Directory from './Directory';
import EmployeeDrawer from './EmployeeDrawer';
import EmployeeForm from './EmployeeForm';
import Evaluations from './Evaluations';
import Leaves from './Leaves';
import { Icon } from './ui';
import Workload from './Workload';
import '../hr.css';

type View = 'dashboard' | 'directory' | 'departments' | 'leaves' | 'contracts' | 'evaluations' | 'workload';
const VIEWS: { id: View; label: string; icon: string }[] = [
    { id: 'dashboard', label: 'Tổng quan', icon: 'grid' }, { id: 'directory', label: 'Danh bạ nhân sự', icon: 'users' }, { id: 'departments', label: 'Tổ chuyên môn', icon: 'sitemap' },
    { id: 'leaves', label: 'Nghỉ phép', icon: 'cal' }, { id: 'contracts', label: 'Hợp đồng', icon: 'doc' }, { id: 'evaluations', label: 'Đánh giá', icon: 'award' }, { id: 'workload', label: 'Giờ dạy', icon: 'scale' },
];
const FLAGS: [string, string][] = [['', 'Tất cả'], ['on_leave', 'Đang nghỉ hôm nay'], ['has_pending_leave', 'Có đơn chờ duyệt'], ['contract_expiring', 'HĐ sắp hết hạn'], ['no_contract', 'Chưa có hợp đồng'], ['incomplete', 'Hồ sơ chưa đủ']];
const DEF: Filters = { q: '', category: '', department: '', employment_type: '', status: '', flag: '', sort: 'name' };

function Inner() {
    const { toast, ask } = useFeedback();
    const [opts, setOpts] = useState<Options | null>(null);
    const [view, setView] = useState<View>('dashboard');
    const [mode, setMode] = useState<'grid' | 'table'>('grid');
    const [f, setF] = useState<Filters>(DEF);
    const [qIn, setQIn] = useState('');
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<Employee[]>([]);
    const [meta, setMeta] = useState<ListMeta | null>(null);
    const [stats, setStats] = useState<Stats | null>(null);
    const [depts, setDepts] = useState<Dept[] | null>(null);
    const [work, setWork] = useState<WorkloadData | null>(null);
    const [people, setPeople] = useState<Employee[]>([]);
    const [loading, setLoading] = useState(true);
    const [fatal, setFatal] = useState<{ message: string; status?: number } | null>(null);
    const [tick, setTick] = useState(0);
    const [drawer, setDrawer] = useState<number | null>(null);
    const [form, setForm] = useState<null | { initial?: EmployeeDetail | null }>(null);
    const [full, setFull] = useState(false);
    const [syncedAt, setSyncedAt] = useState<Date | null>(null);

    const refresh = useCallback(() => setTick((t) => t + 1), []);
    const fail = useCallback((e: any) => setFatal({ message: e.message, status: e instanceof PlError ? e.status : undefined }), []);

    useEffect(() => { hr.options().then(setOpts).catch(fail); }, [fail]);

    useEffect(() => {
        if (!opts) return;
        let dead = false;
        setLoading(true);
        const done = () => { if (!dead) { setLoading(false); setSyncedAt(new Date()); setFatal(null); } };
        const bad = (e: any) => { if (!dead) { setLoading(false); fail(e); } };
        if (view === 'dashboard') hr.stats().then((s) => { if (!dead) { setStats(s); done(); } }).catch(bad);
        else if (view === 'directory') hr.list({ ...f, page, per_page: 24 }).then((r) => { if (!dead) { setRows(r.rows); setMeta(r.meta); done(); } }).catch(bad);
        else if (view === 'departments') hr.departments().then((r) => { if (!dead) { setDepts(r); done(); } }).catch(bad);
        else if (view === 'workload') hr.workload().then((r) => { if (!dead) { setWork(r); done(); } }).catch(bad);
        else setLoading(false);
        return () => { dead = true; };
    }, [opts, view, f, page, tick, fail]);

    /* danh sách nhân sự đang công tác cho các ô chọn người */
    useEffect(() => { if (opts) hr.list({ all: 1 }).then((r) => setPeople(r.rows)).catch(() => undefined); }, [opts, tick]);

    useEffect(() => { const t = setInterval(() => { if (!document.hidden && !drawer && !form) refresh(); }, 90000); return () => clearInterval(t); }, [refresh, drawer, form]);
    useEffect(() => { const t = setTimeout(() => { setF((s) => (s.q === qIn.trim() ? s : { ...s, q: qIn.trim() })); setPage(1); }, 350); return () => clearTimeout(t); }, [qIn]);

    useEffect(() => {
        const k = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement;
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable || e.ctrlKey || e.metaKey || drawer || form) return;
            if (e.key === 'n' && opts) { e.preventDefault(); setForm({}); }
            if (e.key === 'Escape' && full) setFull(false);
        };
        window.addEventListener('keydown', k);
        return () => window.removeEventListener('keydown', k);
    }, [drawer, form, full, opts]);

    const go = (v: string, flag?: string) => { setView(v as View); if (v === 'directory') { setF({ ...DEF, flag: flag ?? '' }); setQIn(''); setPage(1); } };
    const setFilter = (p: Partial<Filters>) => { setF((s) => ({ ...s, ...p })); setPage(1); };

    const sync = async () => {
        if ((await ask({ title: 'Đồng bộ nhân sự từ hệ thống?', text: 'Thêm hồ sơ cho giáo viên / tài khoản mới chưa có trong danh sách nhân sự. Không ghi đè dữ liệu đã nhập.', ok: 'Đồng bộ' })) === null) return;
        try { const r = await hr.sync(); toast({ tone: 'success', title: 'Đã đồng bộ nhân sự', text: `Thêm ${r.data.created} hồ sơ · liên kết ${r.data.linked} tài khoản · tổng ${r.data.total}.` }); refresh(); } catch (e: any) { toast({ tone: 'error', title: 'Không đồng bộ được', text: e.message }); }
    };

    const exportCsv = async () => {
        try {
            const r = await hr.list({ ...f, all: 1 });
            downloadCsv(`nhan-su-${todayStr()}.csv`, ['Mã', 'Họ tên', 'Giới tính', 'Ngày sinh', 'Chức vụ', 'Tổ / bộ phận', 'Bộ môn', 'Hình thức', 'Trạng thái', 'Ngày vào làm', 'Điện thoại', 'Email', 'Trình độ'],
                r.rows.map((e) => [e.code, e.full_name, e.gender, e.birth_date ? dmy(e.birth_date) : '', e.position, e.department, e.subject_name, opts?.employment_types[e.employment_type], opts?.statuses[e.status], e.joined_at ? dmy(e.joined_at) : '', e.phone, e.email, e.degree_level]));
            toast({ tone: 'success', title: 'Đã xuất danh sách', text: `${r.rows.length} nhân sự (CSV, mở được bằng Excel).` });
        } catch (e: any) { toast({ tone: 'error', title: 'Không xuất được', text: e.message }); }
    };

    const onSaved = (id: number) => { setForm(null); refresh(); setDrawer(id); };
    const anyFilter = useMemo(() => !!(f.q || f.category || f.department || f.employment_type || f.status || f.flag), [f]);

    return (
        <div className={`hr${full ? ' hr--full' : ''}`}>
            <header className="hr-hero">
                <span className="hr-orb o1" /><span className="hr-orb o2" /><span className="hr-orb o3" />
                <div>
                    <div className="hr-crumb"><Icon n="users" s={15} />Ban Giám hiệu · Nhân sự &amp; Học sinh</div>
                    <h1>Quản lý Nhân sự</h1>
                    <p>Hồ sơ cán bộ – giáo viên – nhân viên, tổ chuyên môn, hợp đồng, nghỉ phép và dạy thay, đánh giá xếp loại, giờ dạy theo phân công. Đồng bộ trực tiếp từ danh sách giáo viên và tài khoản của hệ thống.</p>
                    <div className="hr-hero-meta">
                        {stats && <span>{stats.total} nhân sự · {stats.on_leave_today} vắng hôm nay</span>}
                        {syncedAt && <span>Cập nhật lúc {syncedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>}
                        <span className="hr-keys"><kbd>N</kbd> thêm nhân sự</span>
                    </div>
                </div>
                <div className="hr-actions">
                    <button className="hr-btn glass" onClick={refresh} title="Làm mới"><Icon n="refresh" s={16} /></button>
                    <button className="hr-btn glass" disabled={!opts} onClick={sync} title="Đồng bộ từ danh sách giáo viên / tài khoản"><Icon n="repeat" s={16} />Đồng bộ</button>
                    <button className="hr-btn glass" onClick={() => setFull((v) => !v)}><Icon n={full ? 'exit' : 'full'} s={16} />{full ? 'Thu nhỏ' : 'Toàn màn hình'}</button>
                    <button className="hr-btn white" disabled={!opts} onClick={() => setForm({})}><Icon n="userplus" s={17} />Thêm nhân sự</button>
                </div>
            </header>

            {fatal && (
                <div className="hr-alert err big"><Icon n="alert" s={22} /><div>
                    <b>{fatal.status === 404 ? 'Chưa kết nối được API Nhân sự' : fatal.status === 500 ? 'Máy chủ báo lỗi' : 'Không tải được dữ liệu'}</b><p>{fatal.message}</p>
                    {fatal.status === 404 && <p className="hr-hint">Kiểm tra route <code>gv/hr</code> đã dán vào <code>routes/api.php</code>, chạy <code>php artisan optimize:clear</code> và backend đang chạy ở cổng 8000.</p>}
                    {fatal.status === 500 && <p className="hr-hint">Xem <code>backend/storage/logs/laravel.log</code> (dòng cuối) để biết nguyên nhân.</p>}
                    <button className="hr-btn sm" onClick={() => { setFatal(null); hr.options().then(setOpts).catch(fail); refresh(); }}>Thử lại</button></div></div>
            )}

            <div className="hr-bar"><nav className="hr-views" role="tablist">{VIEWS.map((v) => <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}><Icon n={v.icon} s={16} />{v.label}</button>)}</nav></div>

            {view === 'directory' && opts && (
                <>
                    <div className="hr-filters">
                        <label className="hr-search"><Icon n="search" s={16} /><input value={qIn} placeholder="Tìm theo tên, mã, SĐT, email, chức vụ, bộ môn…" onChange={(e) => setQIn(e.target.value)} /></label>
                        <select value={f.category} onChange={(e) => setFilter({ category: e.target.value })}><option value="">Mọi nhóm</option>{Object.entries(opts.categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <select value={f.department} onChange={(e) => setFilter({ department: e.target.value })}><option value="">Mọi tổ / bộ phận</option>{opts.departments.map((d) => <option key={d}>{d}</option>)}</select>
                        <select value={f.employment_type} onChange={(e) => setFilter({ employment_type: e.target.value })}><option value="">Mọi hình thức</option>{Object.entries(opts.employment_types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <select value={f.status} onChange={(e) => setFilter({ status: e.target.value })}><option value="">Đang công tác</option>{Object.entries(opts.statuses).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <select value={f.sort} onChange={(e) => setFilter({ sort: e.target.value })}><option value="name">Xếp theo tên</option><option value="code">Xếp theo mã</option><option value="joined">Vào trường lâu nhất</option><option value="joined_desc">Vào trường mới nhất</option></select>
                        {anyFilter && <button className="hr-btn ghost sm" onClick={() => { setF(DEF); setQIn(''); setPage(1); }}><Icon n="x" s={14} />Xóa lọc</button>}
                    </div>
                    <div className="hr-quick">
                        {FLAGS.map(([k, l]) => <button key={k} className={f.flag === k ? 'on' : ''} onClick={() => setFilter({ flag: k })}>{l}</button>)}
                        <span className="hr-sum">{meta ? `${meta.total} nhân sự` : ''}</span>
                        <div className="hr-seg sm"><button className={mode === 'grid' ? 'on' : ''} onClick={() => setMode('grid')}><Icon n="grid" s={14} /></button><button className={mode === 'table' ? 'on' : ''} onClick={() => setMode('table')}><Icon n="list" s={14} /></button></div>
                        <button className="hr-btn ghost sm" onClick={exportCsv}><Icon n="download" s={14} />Xuất Excel (CSV)</button>
                    </div>
                </>
            )}

            <main className="hr-main">
                {!opts && !fatal && <div className="hr-skel"><i style={{ height: 120 }} /><i style={{ height: 320 }} /></div>}
                {opts && view === 'dashboard' && <Dashboard stats={stats} opts={opts} loading={loading} onOpen={setDrawer} onGo={go} onSync={sync} />}
                {opts && view === 'directory' && <Directory rows={rows} meta={meta} opts={opts} loading={loading} mode={mode} page={page} onPage={setPage} onOpen={setDrawer} onCreate={() => setForm({})} />}
                {opts && view === 'departments' && <Departments rows={depts} onOpen={setDrawer} onFilter={(name) => { setView('directory'); setF({ ...DEF, department: name }); setQIn(''); setPage(1); }} />}
                {opts && view === 'leaves' && <Leaves opts={opts} people={people} tick={tick} onOpen={setDrawer} onChanged={refresh} />}
                {opts && view === 'contracts' && <Contracts opts={opts} people={people} tick={tick} onOpen={setDrawer} onChanged={refresh} />}
                {opts && view === 'evaluations' && <Evaluations opts={opts} tick={tick} onOpen={setDrawer} onChanged={refresh} />}
                {opts && view === 'workload' && <Workload data={work} opts={opts} onOpen={setDrawer} />}
            </main>

            {drawer !== null && opts && <EmployeeDrawer id={drawer} opts={opts} tick={tick} onClose={() => setDrawer(null)} onChanged={refresh} onEdit={(d) => setForm({ initial: d })} />}
            {form && opts && <EmployeeForm opts={opts} initial={form.initial} onClose={() => setForm(null)} onSaved={onSaved} />}
        </div>
    );
}

export default function HrHub() {
    return <FeedbackProvider><Inner /></FeedbackProvider>;
}