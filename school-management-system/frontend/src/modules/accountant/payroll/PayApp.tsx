'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { ErrorBox, Icon, Skeleton, ToastProvider, useAsync } from '@/modules/accountant/dashboard/ui';
import { errorMessage, getToken, loginAccountant, payApi } from './api';
import SlipDrawer from './components/SlipDrawer';
import StaffDialog from './components/StaffDialog';
import { Ctx } from './ctx';
import type { PayCtx } from './ctx';
import type { Lookups, Me } from './types';
import AdjustmentsTab from './tabs/AdjustmentsTab';
import AllowancesTab from './tabs/AllowancesTab';
import OverviewTab from './tabs/OverviewTab';
import PeriodsTab from './tabs/PeriodsTab';
import ReportsTab from './tabs/ReportsTab';
import SettingsTab from './tabs/SettingsTab';
import StaffTab from './tabs/StaffTab';
import TeachingTab from './tabs/TeachingTab';
import TimekeepingTab from './tabs/TimekeepingTab';

const TABS = [
    { key: 'overview', label: 'Tổng quan', icon: 'dash' },
    { key: 'periods', label: 'Bảng lương', icon: 'wallet' },
    { key: 'staff', label: 'Hồ sơ lương', icon: 'users' },
    { key: 'allowances', label: 'Phụ cấp', icon: 'gift' },
    { key: 'adjust', label: 'Thưởng & khấu trừ', icon: 'coin' },
    { key: 'timekeeping', label: 'Chấm công', icon: 'calendar' },
    { key: 'teaching', label: 'Giờ dạy', icon: 'clock' },
    { key: 'reports', label: 'Báo cáo', icon: 'chart' },
    { key: 'settings', label: 'Cài đặt', icon: 'cog' },
] as const;
type TabKey = (typeof TABS)[number]['key'];
const WITH_MONTH: TabKey[] = ['overview', 'adjust', 'timekeeping', 'reports'];
const WITH_YEAR: TabKey[] = ['staff', 'teaching'];

export default function PayApp() {
    return <ToastProvider><Shell /></ToastProvider>;
}

function Login({ onDone }: { onDone: () => void }) {
    const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await loginAccountant(email.trim(), pw); onDone(); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); } };
    return (
        <form onSubmit={submit} className={`${s.card} ${s.loginCard}`}>
            <h3>Đăng nhập tài khoản Kế toán</h3>
            <p className={s.muted}>Phân hệ Lương & Phụ cấp chứa dữ liệu nhạy cảm nên cần đăng nhập bằng tài khoản có quyền (Kế toán, Hiệu trưởng, Phó hiệu trưởng).</p>
            <input className={s.input} placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
            <input className={s.input} type="password" placeholder="Mật khẩu" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
            {err && <div className={s.errLine}>{err}</div>}
            <button className={`${s.btn} ${s.primary}`} disabled={busy} type="submit">{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        </form>
    );
}

function Shell() {
    const [tab, setTab] = useState<TabKey>('overview');
    const [tabFilter, setTabFilter] = useState<{ tab: string; value: string } | null>(null);
    const [tick, setTick] = useState(0); const [noToken, setNoToken] = useState(false);
    const [me, setMe] = useState<Me | null>(null); const [lk, setLk] = useState<Lookups | null>(null); const [yearId, setYearId] = useState(0); const [month, setMonth] = useState('');
    const [slipId, setSlipId] = useState<number | null>(null); const [staffId, setStaffId] = useState<number | null>(null);
    const boot = useAsync<true>();

    const start = useCallback(() => boot.run(async () => {
        try {
            const m = await payApi.me(); const l = await payApi.lookups();
            setMe(m); setLk(l); setYearId((c) => c || l.default_year); setMonth((c) => c || l.default_month);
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
    const reloadAll = useCallback(async () => {
        try { setLk(await payApi.lookups(yearId || undefined)); } catch { /* giữ dữ liệu cũ */ }
        setTick((t) => t + 1);
    }, [yearId]);
    const goTab = useCallback((t: string, filter?: string) => {
        if (!TABS.some((x) => x.key === t)) return;
        setTab(t as TabKey); setTabFilter({ tab: t, value: filter ?? '' });
        try { window.history.replaceState(null, '', '#' + t); } catch { /* bỏ qua */ }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    const ctx: PayCtx | null = useMemo(() => (me && lk && yearId && month ? {
        me, lk, month, setMonth, yearId, setYearId, tick, reload, reloadAll, goTab, tabFilter, openSlip: setSlipId, openStaff: setStaffId,
    } : null), [me, lk, yearId, month, tick, reload, reloadAll, goTab, tabFilter]);

    if (!ctx) {
        const failed = noToken || !!boot.error;
        return (
            <div className={s.root}>
                {failed ? <div className={s.stack}><ErrorBox message={noToken ? 'Chưa đăng nhập bằng tài khoản có quyền gọi API.' : boot.error} onRetry={noToken ? undefined : start} />{noToken && <Login onDone={() => { setNoToken(false); start(); }} />}</div>
                    : <div className={s.stack}><Skeleton h={90} /><Skeleton h={260} /></div>}
            </div>
        );
    }
    const monthOptions = lk!.months.some((m) => m.value === month) ? lk!.months : [{ value: month, label: month }, ...lk!.months];

    return (
        <Ctx.Provider value={ctx}>
            <div className={s.root}>
                <div className={`${s.toolbar} ${s.noPrint}`}>
                    <nav className={s.tabs} aria-label="Phân hệ lương và phụ cấp">
                        {TABS.map((t) => <button key={t.key} className={tab === t.key ? s.tabOn : ''} onClick={() => goTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}><Icon name={t.icon} size={16} /><span>{t.label}</span></button>)}
                    </nav>
                    <div className={s.toolRight}>
                        {WITH_MONTH.includes(tab) && <select className={s.input} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Tháng lương">{monthOptions.map((m) => <option key={m.value} value={m.value}>Tháng {m.label}</option>)}</select>}
                        {WITH_YEAR.includes(tab) && <select className={s.input} value={yearId} onChange={(e) => setYearId(Number(e.target.value))} aria-label="Năm học">{lk!.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select>}
                        <button className={s.iconBtn} onClick={reloadAll} aria-label="Làm mới dữ liệu" title="Làm mới"><Icon name="refresh" /></button>
                    </div>
                </div>
                <main key={tab}>
                    {tab === 'overview' && <OverviewTab />}
                    {tab === 'periods' && <PeriodsTab />}
                    {tab === 'staff' && <StaffTab />}
                    {tab === 'allowances' && <AllowancesTab />}
                    {tab === 'adjust' && <AdjustmentsTab />}
                    {tab === 'timekeeping' && <TimekeepingTab />}
                    {tab === 'teaching' && <TeachingTab />}
                    {tab === 'reports' && <ReportsTab />}
                    {tab === 'settings' && <SettingsTab />}
                </main>
                {slipId !== null && <SlipDrawer id={slipId} onClose={() => setSlipId(null)} />}
                {staffId !== null && <StaffDialog teacherId={staffId} onClose={() => setStaffId(null)} />}
            </div>
        </Ctx.Provider>
    );
}