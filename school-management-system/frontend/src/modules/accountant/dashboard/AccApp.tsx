'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import s from './acc.module.css';
import { accApi, errorMessage, getToken, loginAccountant } from './api';
import CollectDialog from './components/CollectDialog';
import InvoiceDrawer from './components/InvoiceDrawer';
import RemindDialog from './components/RemindDialog';
import StudentDrawer from './components/StudentDrawer';
import { Ctx } from './ctx';
import type { AccCtx } from './ctx';
import type { Lookups, Me } from './types';
import { ErrorBox, Icon, Skeleton, ToastProvider, useAsync } from './ui';
import CashbookTab from './tabs/CashbookTab';
import ClassesTab from './tabs/ClassesTab';
import DebtsTab from './tabs/DebtsTab';
import DisputesTab from './tabs/DisputesTab';
import OverviewTab from './tabs/OverviewTab';
import PaymentsTab from './tabs/PaymentsTab';
import PeriodsTab from './tabs/PeriodsTab';
import ReportsTab from './tabs/ReportsTab';
import SettingsTab from './tabs/SettingsTab';
import WaiversTab from './tabs/WaiversTab';

const TABS = [
    { key: 'overview', label: 'Tổng quan', icon: 'dash' },
    { key: 'debts', label: 'Công nợ', icon: 'alert' },
    { key: 'payments', label: 'Phiếu thu & hóa đơn', icon: 'receipt' },
    { key: 'classes', label: 'Theo lớp', icon: 'users' },
    { key: 'periods', label: 'Đợt thu', icon: 'calendar' },
    { key: 'disputes', label: 'Khiếu nại', icon: 'chat' },
    { key: 'waivers', label: 'Miễn giảm', icon: 'gift' },
    { key: 'cashbook', label: 'Quỹ cuối ngày', icon: 'lock' },
    { key: 'reports', label: 'Báo cáo', icon: 'chart' },
    { key: 'settings', label: 'Cài đặt', icon: 'cog' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

export default function AccApp() {
    return <ToastProvider><Shell /></ToastProvider>;
}

function Login({ onDone }: { onDone: () => void }) {
    const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await loginAccountant(email.trim(), pw); onDone(); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); } };
    return (
        <form onSubmit={submit} className={`${s.card} ${s.loginCard}`}>
            <h3>Đăng nhập tài khoản Kế toán</h3>
            <p className={s.muted}>Phiên đăng nhập hiện tại chưa có quyền gọi API thật. Đăng nhập lại để xem dữ liệu tài chính.</p>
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
    const [me, setMe] = useState<Me | null>(null); const [lk, setLk] = useState<Lookups | null>(null); const [yearId, setYearId] = useState(0);
    const [stuId, setStuId] = useState<number | null>(null); const [invId, setInvId] = useState<number | null>(null);
    const [collect, setCollect] = useState<null | { invoiceId?: number }>(null); const [remind, setRemind] = useState<number[] | null>(null);
    const boot = useAsync<true>();

    const start = useCallback(() => boot.run(async () => {
        try {
            const m = await accApi.me(); const l = await accApi.lookups(yearId || undefined);
            setMe(m); setLk(l); setYearId((cur) => cur || l.default_year);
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
        try { const l = await accApi.lookups(yearId || undefined); setLk(l); } catch { /* giữ dữ liệu cũ */ }
        setTick((t) => t + 1);
    }, [yearId]);
    const goTab = useCallback((t: string, filter?: string) => {
        if (!TABS.some((x) => x.key === t)) return;
        setTab(t as TabKey); setTabFilter({ tab: t, value: filter ?? '' });
        try { window.history.replaceState(null, '', '#' + t); } catch { /* bỏ qua */ }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);
    useEffect(() => { if (lk && yearId) accApi.lookups(yearId).then(setLk).catch(() => {}); }, [yearId]); // eslint-disable-line react-hooks/exhaustive-deps

    const ctx: AccCtx | null = useMemo(() => (me && lk && yearId ? {
        me, lk, yearId, setYearId, tick, reload, reloadAll, goTab, tabFilter,
        openStudent: setStuId, openInvoice: setInvId, collect: (invoiceId?: number) => setCollect({ invoiceId }), remind: (ids: number[]) => setRemind(ids),
    } : null), [me, lk, yearId, tick, reload, reloadAll, goTab, tabFilter]);

    if (!ctx) {
        const failed = noToken || !!boot.error;
        return (
            <div className={s.root}>
                {failed ? <div className={s.stack}><ErrorBox message={noToken ? 'Chưa đăng nhập bằng tài khoản có quyền gọi API.' : boot.error} onRetry={noToken ? undefined : start} />{noToken && <Login onDone={() => { setNoToken(false); start(); }} />}</div>
                    : <div className={s.stack}><Skeleton h={90} /><Skeleton h={260} /></div>}
            </div>
        );
    }

    return (
        <Ctx.Provider value={ctx}>
            <style>{'@media print{body *{visibility:hidden!important}.acc-print,.acc-print *{visibility:visible!important}.acc-print{position:absolute;left:0;top:0;width:100%;background:#fff}}'}</style>
            <div className={`${s.root} acc-print`}>
                <div className={`${s.toolbar} ${s.noPrint}`}>
                    <nav className={s.tabs} aria-label="Phân hệ kế toán">
                        {TABS.map((t) => <button key={t.key} className={tab === t.key ? s.tabOn : ''} onClick={() => goTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}><Icon name={t.icon} size={16} /><span>{t.label}</span></button>)}
                    </nav>
                    <div className={s.toolRight}>
                        <select className={s.input} value={yearId} onChange={(e) => setYearId(Number(e.target.value))} aria-label="Năm học">{lk!.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select>
                        <button className={s.iconBtn} onClick={reloadAll} aria-label="Làm mới dữ liệu" title="Làm mới"><Icon name="refresh" /></button>
                    </div>
                </div>
                <main key={tab}>
                    {tab === 'overview' && <OverviewTab />}
                    {tab === 'debts' && <DebtsTab />}
                    {tab === 'payments' && <PaymentsTab />}
                    {tab === 'classes' && <ClassesTab />}
                    {tab === 'periods' && <PeriodsTab />}
                    {tab === 'disputes' && <DisputesTab />}
                    {tab === 'waivers' && <WaiversTab />}
                    {tab === 'cashbook' && <CashbookTab />}
                    {tab === 'reports' && <ReportsTab />}
                    {tab === 'settings' && <SettingsTab />}
                </main>
                {stuId !== null && <StudentDrawer id={stuId} onClose={() => setStuId(null)} />}
                {invId !== null && <InvoiceDrawer id={invId} onClose={() => setInvId(null)} />}
                {collect && <CollectDialog invoiceId={collect.invoiceId} onClose={() => setCollect(null)} onDone={() => { setCollect(null); reloadAll(); }} />}
                {remind && <RemindDialog ids={remind} onClose={() => setRemind(null)} onDone={() => { setRemind(null); reloadAll(); }} />}
            </div>
        </Ctx.Provider>
    );
}