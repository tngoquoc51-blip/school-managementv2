'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import s from '../logs/logs.module.css';
import c from './competition.module.css';
import { errorMessage, getToken, loginForLogs } from '../logs/api';
import { Icon } from '../logs/components/Icons';
import { ErrorBox, Skeleton, ToastProvider, useAsync } from '../logs/components/ui';
import { cpApi } from './api';
import AwardDialog from './components/AwardDialog';
import ClassDrawer from './components/ClassDrawer';
import CriterionDialog from './components/CriterionDialog';
import EntryDialog, { EditTarget } from './components/EntryDialog';
import PeriodDialog from './components/PeriodDialog';
import { Tone } from './components/bits';
import { Ctx } from './ctx';
import type { CpCtx, EntryPrefill } from './ctx';
import { P_STATUS } from './format';
import AwardsTab from './tabs/AwardsTab';
import CriteriaTab from './tabs/CriteriaTab';
import EntriesTab from './tabs/EntriesTab';
import OverviewTab from './tabs/OverviewTab';
import PeriodsTab from './tabs/PeriodsTab';
import RankingTab from './tabs/RankingTab';
import ReportsTab from './tabs/ReportsTab';
import SettingsTab from './tabs/SettingsTab';
import type { Criterion, Lookups, Me, Period } from './types';

const TABS = [
    { key: 'overview', label: 'Tổng quan', icon: 'pulse' },
    { key: 'ranking', label: 'Bảng xếp hạng', icon: 'list' },
    { key: 'entries', label: 'Ghi nhận điểm', icon: 'check' },
    { key: 'periods', label: 'Kỳ thi đua', icon: 'clock' },
    { key: 'criteria', label: 'Tiêu chí', icon: 'shield' },
    { key: 'awards', label: 'Khen thưởng', icon: 'bell' },
    { key: 'reports', label: 'Báo cáo', icon: 'db' },
    { key: 'settings', label: 'Cài đặt', icon: 'cog' },
] as const;
type TabKey = (typeof TABS)[number]['key'];
const ALLOWED = ['principal', 'vice_principal', 'super_admin'];

export default function CompApp() {
    return <ToastProvider><Shell /></ToastProvider>;
}

function Login({ onDone }: { onDone: () => void }) {
    const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const submit = async (x: React.FormEvent) => { x.preventDefault(); setBusy(true); setErr(''); try { await loginForLogs(email.trim(), pw); onDone(); } catch (y) { setErr(errorMessage(y)); } finally { setBusy(false); } };
    return (
        <form onSubmit={submit} className={c.form} style={{ marginTop: 16 }}>
            <div style={{ fontWeight: 800 }}>Đăng nhập tài khoản Ban Giám hiệu</div>
            <input className={c.input} placeholder="Email hoặc tên đăng nhập" value={email} onChange={(x) => setEmail(x.target.value)} autoComplete="username" required />
            <input className={c.input} type="password" placeholder="Mật khẩu" value={pw} onChange={(x) => setPw(x.target.value)} autoComplete="current-password" required />
            {err && <div className={c.errLine}>{err}</div>}
            <button className={`${s.btn} ${s.primary}`} disabled={busy} type="submit">{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        </form>
    );
}

function Shell() {
    const router = useRouter();
    const [theme, setTheme] = useState<'dark' | 'light'>('light');
    const [tab, setTab] = useState<TabKey>('overview');
    const [tick, setTick] = useState(0);
    const [noToken, setNoToken] = useState(false);
    const [me, setMe] = useState<Me | null>(null);
    const [lk, setLk] = useState<Lookups | null>(null);
    const [periodId, setPeriodId] = useState(0);

    const [classId, setClassId] = useState<number | null>(null);
    const [entry, setEntry] = useState<null | { prefill?: EntryPrefill; edit?: EditTarget }>(null);
    const [period, setPeriod] = useState<null | { p?: Period }>(null);
    const [crit, setCrit] = useState<null | { k?: Criterion }>(null);
    const [award, setAward] = useState<null | { classId?: number }>(null);
    const boot = useAsync<true>();

    const start = useCallback(() => boot.run(async () => {
        const [m, l] = await Promise.all([cpApi.me(), cpApi.lookups()]);
        setMe(m); setLk(l); setPeriodId((cur) => cur || l.default_period || 0);
        return true as const;
    }), []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        try { const t = localStorage.getItem('cp_theme'); if (t === 'light' || t === 'dark') setTheme(t); } catch {}
        const h = window.location.hash.replace('#', '') as TabKey;
        if (TABS.some((x) => x.key === h)) setTab(h);
        if (!getToken()) { setNoToken(true); return; }
        start();
    }, [start]);
    useEffect(() => { try { localStorage.setItem('cp_theme', theme); } catch {} }, [theme]);
    useEffect(() => { document.title = 'Thi đua — Ban Giám hiệu'; }, []);

    const reload = useCallback(() => setTick((t) => t + 1), []);
    const reloadAll = useCallback(async () => {
        try {
            const l = await cpApi.lookups();
            setLk(l);
            setPeriodId((cur) => (l.periods.some((p) => p.id === cur) ? cur : l.default_period || 0));
        } catch { /* giữ dữ liệu cũ, tab sẽ tự hiện lỗi nếu có */ }
        setTick((t) => t + 1);
    }, []);
    const goTab = useCallback((t: string) => { setTab(t as TabKey); window.location.hash = t; }, []);

    const ctx: CpCtx | null = useMemo(() => (me && lk ? {
        me, lk, periodId, period: lk.periods.find((p) => p.id === periodId), setPeriodId, tick, reload, reloadAll, goTab,
        openClass: (id: number) => setClassId(id),
        newEntry: (prefill?: EntryPrefill) => setEntry({ prefill }),
        editEntry: (e: EditTarget) => setEntry({ edit: e }),
        editPeriod: (p?: Period) => setPeriod({ p }),
        editCriterion: (k?: Criterion) => setCrit({ k }),
        newAward: (cid?: number) => setAward({ classId: cid }),
    } : null), [me, lk, periodId, tick, reload, reloadAll, goTab]);

    if (!ctx) {
        const failed = noToken || !!boot.error;
        return (
            <div className={`${s.root} ${c.skin}`} data-theme={theme} style={{ placeItems: 'center' }}>
                <div style={{ width: 'min(560px, 92vw)' }}>
                    {failed ? (
                        <>
                            <ErrorBox message={noToken ? 'Chưa đăng nhập. Hãy đăng nhập bằng tài khoản Ban Giám hiệu.' : boot.error} onRetry={noToken ? undefined : start} />
                            <Login onDone={() => { setNoToken(false); start(); }} />
                            <button className={`${s.btn} ${s.ghost}`} style={{ marginTop: 12 }} onClick={() => router.push('/bgh/dashboard')}><Icon name="back" size={16} /> Về bảng điều khiển</button>
                        </>
                    ) : <Skeleton h={90} />}
                </div>
            </div>
        );
    }
    if (ctx.me.user.role && !ALLOWED.includes(ctx.me.user.role)) return null;
    const cur = ctx.period;

    const saved = (after?: () => void) => () => { after?.(); reloadAll(); };

    return (
        <Ctx.Provider value={ctx}>
            <div className={`${s.root} ${c.skin}`} data-theme={theme}>
                <div className={s.main}>
                    <header className={`${s.topbar} ${c.noPrint}`}>
                        <button className={s.iconBtn} onClick={() => router.push('/bgh/dashboard')} aria-label="Về bảng điều khiển" title="Về bảng điều khiển"><Icon name="back" /></button>
                        <nav className={s.tabbar} aria-label="Phân hệ thi đua">
                            {TABS.map((t) => (
                                <button key={t.key} className={`${s.tabBtn} ${tab === t.key ? s.active : ''}`} onClick={() => goTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}>
                                    <Icon name={t.icon} size={16} /><span>{t.label}</span>
                                </button>
                            ))}
                        </nav>
                        <div className={s.spacer} />
                        {cur && <Tone tone={P_STATUS[cur.status].tone}>{P_STATUS[cur.status].label}</Tone>}
                        <select className={`${s.field} ${c.periodSel}`} value={periodId} onChange={(e) => setPeriodId(Number(e.target.value))} aria-label="Kỳ thi đua" disabled={ctx.lk.periods.length === 0}>
                            {ctx.lk.periods.length === 0 && <option value={0}>Chưa có kỳ</option>}
                            {ctx.lk.periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <button className={s.iconBtn} onClick={reloadAll} aria-label="Làm mới" title="Làm mới"><Icon name="refresh" /></button>
                        <button className={s.iconBtn} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Đổi giao diện sáng/tối"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
                    </header>
                    <main className={s.content}>
                        {tab === 'overview' && <OverviewTab />}
                        {tab === 'ranking' && <RankingTab />}
                        {tab === 'entries' && <EntriesTab />}
                        {tab === 'periods' && <PeriodsTab />}
                        {tab === 'criteria' && <CriteriaTab />}
                        {tab === 'awards' && <AwardsTab />}
                        {tab === 'reports' && <ReportsTab />}
                        {tab === 'settings' && <SettingsTab />}
                    </main>
                </div>

                {classId !== null && <ClassDrawer id={classId} onClose={() => setClassId(null)} />}
                {entry && cur && <EntryDialog prefill={entry.prefill} edit={entry.edit} onClose={() => setEntry(null)} onSaved={saved(() => setEntry(null))} />}
                {period && <PeriodDialog period={period.p} onClose={() => setPeriod(null)} onSaved={saved(() => setPeriod(null))} />}
                {crit && <CriterionDialog criterion={crit.k} onClose={() => setCrit(null)} onSaved={saved(() => setCrit(null))} />}
                {award && cur && <AwardDialog classId={award.classId} onClose={() => setAward(null)} onSaved={saved(() => setAward(null))} />}
            </div>
        </Ctx.Provider>
    );
}