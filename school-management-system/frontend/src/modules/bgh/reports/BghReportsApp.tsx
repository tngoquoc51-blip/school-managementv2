'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import s from './bgh.module.css';
import { bghApi, errorMessage, getToken, loginStaff } from './api';
import { ClassDrawer, NotifyDialog, StudentDrawer, TeacherDrawer, WatchDialog } from './components/Dialogs';
import { Ctx } from './ctx';
import type { BghCtx } from './ctx';
import type { Lookups, Me } from './types';
import { ErrorBox, Icon, Skeleton, ToastProvider, useAsync } from './ui';
import AcademicTab from './tabs/AcademicTab';
import AlertsTab from './tabs/AlertsTab';
import ClassesTab from './tabs/ClassesTab';
import ConductTab from './tabs/ConductTab';
import FinanceTab from './tabs/FinanceTab';
import OverviewTab from './tabs/OverviewTab';
import ReportsTab from './tabs/ReportsTab';
import StudentsTab from './tabs/StudentsTab';
import TeachersTab from './tabs/TeachersTab';
import WatchTab from './tabs/WatchTab';

const TABS = [
    { key: 'overview', label: 'Tổng quan', icon: 'dash' }, { key: 'academic', label: 'Học lực & điểm', icon: 'chart' }, { key: 'classes', label: 'Lớp học', icon: 'school' },
    { key: 'students', label: 'Học sinh', icon: 'users' }, { key: 'conduct', label: 'Hạnh kiểm', icon: 'shield' }, { key: 'teachers', label: 'Giáo viên', icon: 'award' },
    { key: 'finance', label: 'Tài chính', icon: 'wallet' }, { key: 'alerts', label: 'Cảnh báo', icon: 'alert' }, { key: 'watch', label: 'Theo dõi', icon: 'eye' }, { key: 'reports', label: 'Báo cáo & xuất', icon: 'file' },
] as const;
type TabKey = (typeof TABS)[number]['key'];
type Pop = { t: 'student' | 'class' | 'teacher'; id: number } | { t: 'watch'; id: number; cat?: string } | { t: 'notify'; id: number; preset?: { title?: string; message?: string } };

export default function BghReportsApp() {
    return <ToastProvider><Shell /></ToastProvider>;
}

function Login({ onDone }: { onDone: () => void }) {
    const [u, setU] = useState(''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await loginStaff(u.trim(), pw); onDone(); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); } };
    return (
        <form onSubmit={submit} className={`${s.card} ${s.loginCard}`}>
            <h3>Đăng nhập tài khoản Ban Giám hiệu</h3>
            <p className={s.muted}>Phiên đăng nhập đã hết hạn hoặc chưa có. Hãy đăng nhập lại để xem báo cáo và thống kê.</p>
            <input className={s.input} placeholder="Tên đăng nhập / Email" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" required />
            <input className={s.input} type="password" placeholder="Mật khẩu" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
            {err && <div className={s.errLine}>{err}</div>}
            <button className={`${s.btn} ${s.primary}`} disabled={busy} type="submit">{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        </form>
    );
}

function Shell() {
    const [tab, setTab] = useState<TabKey>('overview'); const [tick, setTick] = useState(0); const [noToken, setNoToken] = useState(false);
    const [me, setMe] = useState<Me | null>(null); const [lk, setLk] = useState<Lookups | null>(null); const [yearId, setYearId] = useState(0); const [semester, setSemester] = useState(0);
    const [pop, setPop] = useState<Pop | null>(null); const boot = useAsync<true>();

    const start = useCallback(() => boot.run(async () => {
        try {
            const m = await bghApi.me(); const l = await bghApi.lookups();
            setMe(m); setLk(l); setYearId((c) => c || l.default_year);
            return true as const;
        } catch (e) {
            if ((e as { response?: { status?: number } }).response?.status === 401) setNoToken(true);
            throw e;
        }
    }), []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const h = window.location.hash.replace('#', '') as TabKey;
        if (TABS.some((x) => x.key === h)) setTab(h);
        if (!getToken()) { setNoToken(true); return; }
        start();
    }, [start]);

    const reload = useCallback(() => setTick((t) => t + 1), []);
    const goTab = useCallback((t: string) => {
        if (!TABS.some((x) => x.key === t)) return;
        setTab(t as TabKey); setPop(null);
        try { window.history.replaceState(null, '', '#' + t); } catch { /* bỏ qua */ }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    const ctx: BghCtx | null = useMemo(() => (me && lk && yearId ? {
        me, lk, yearId, semester, scope: { year_id: yearId, semester }, setYearId, setSemester, tick, reload, goTab,
        openStudent: (id) => setPop({ t: 'student', id }), openClass: (id) => setPop({ t: 'class', id }), openTeacher: (id) => setPop({ t: 'teacher', id }),
        openWatch: (id, cat) => setPop({ t: 'watch', id, cat }), openNotify: (id, preset) => setPop({ t: 'notify', id, preset }),
    } : null), [me, lk, yearId, semester, tick, reload, goTab]);

    if (!ctx) {
        const failed = noToken || !!boot.error;
        return (
            <div className={s.root}>
                {failed ? <div className={s.stack}><ErrorBox message={noToken ? 'Chưa đăng nhập bằng tài khoản có quyền gọi API.' : boot.error} onRetry={noToken ? undefined : start} />{noToken && <Login onDone={() => { setNoToken(false); start(); }} />}</div>
                    : <div className={s.stack}><Skeleton h={90} /><Skeleton h={260} /></div>}
            </div>
        );
    }
    const year = ctx.lk.years.find((y) => y.id === yearId);
    const close = () => setPop(null);
    return (
        <Ctx.Provider value={ctx}>
            <div className={s.root}>
                <header className={`${s.pageHead} ${s.noPrint}`}>
                    <div><p className={s.scopeNote}>Số liệu lấy trực tiếp từ cơ sở dữ liệu nhà trường · {ctx.me.full_name}{ctx.me.can_admin ? '' : ' · chỉ xem'}</p></div>
                    <div className={s.scopeBar}>
                        <select className={s.input} style={{ width: 'auto' }} value={yearId} onChange={(e) => setYearId(Number(e.target.value))} aria-label="Năm học">{ctx.lk.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện hành)' : ''}</option>)}</select>
                        <select className={s.input} style={{ width: 'auto' }} value={semester} onChange={(e) => setSemester(Number(e.target.value))} aria-label="Học kỳ"><option value={0}>Cả năm</option><option value={1}>Học kỳ 1</option><option value={2}>Học kỳ 2</option></select>
                        <button className={s.iconBtn} onClick={reload} aria-label="Làm mới dữ liệu" title="Làm mới"><Icon name="refresh" /></button>
                    </div>
                </header>
                {year && year.grade_rows === 0 && <div className={s.warnLine}><Icon name="alert" size={16} />Năm học {year.label} chưa có điểm nào được nhập nên các chỉ số học lực sẽ để trống. Hãy chọn năm học khác ở góc trên.</div>}
                <div className={`${s.toolbar} ${s.noPrint}`}>
                    <nav className={s.tabs} aria-label="Chức năng báo cáo">
                        {TABS.map((t) => <button key={t.key} className={tab === t.key ? s.tabOn : ''} onClick={() => goTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}><Icon name={t.icon} size={16} /><span>{t.label}</span></button>)}
                    </nav>
                </div>
                <main key={tab}>
                    {tab === 'overview' && <OverviewTab />}{tab === 'academic' && <AcademicTab />}{tab === 'classes' && <ClassesTab />}{tab === 'students' && <StudentsTab />}{tab === 'conduct' && <ConductTab />}
                    {tab === 'teachers' && <TeachersTab />}{tab === 'finance' && <FinanceTab />}{tab === 'alerts' && <AlertsTab />}{tab === 'watch' && <WatchTab />}{tab === 'reports' && <ReportsTab />}
                </main>
                {pop?.t === 'student' && <StudentDrawer id={pop.id} onClose={close} />}
                {pop?.t === 'class' && <ClassDrawer id={pop.id} onClose={close} />}
                {pop?.t === 'teacher' && <TeacherDrawer id={pop.id} onClose={close} />}
                {pop?.t === 'watch' && <WatchDialog studentId={pop.id} preset={pop.cat} onClose={close} />}
                {pop?.t === 'notify' && <NotifyDialog classId={pop.id} preset={pop.preset} onClose={close} />}
            </div>
        </Ctx.Provider>
    );
}