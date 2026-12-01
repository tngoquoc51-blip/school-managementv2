
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import s from './ex.module.css';
import { errorMessage, exApi, getToken, loginStaff } from './api';
import { Steps } from './components/bits';
import { Ctx } from './ctx';
import type { ExCtx } from './ctx';
import { dmy } from './format';
import type { Lookups, Me, Period } from './types';
import { Chip, ErrorBox, Icon, Skeleton, ToastProvider, useAsync } from './ui';
import CandidatesTab from './tabs/CandidatesTab';
import OverviewTab from './tabs/OverviewTab';
import PeriodsTab from './tabs/PeriodsTab';
import PrintTab from './tabs/PrintTab';
import RoomsTab from './tabs/RoomsTab';
import ScheduleTab from './tabs/ScheduleTab';
import SupervisionTab from './tabs/SupervisionTab';

const TABS = [
    { key: 'overview', label: 'Tổng quan', icon: 'dash', period: false },
    { key: 'periods', label: 'Kỳ thi', icon: 'flag', period: false },
    { key: 'schedule', label: 'Lịch thi', icon: 'calendar', period: true },
    { key: 'rooms', label: 'Phòng thi', icon: 'door', period: true },
    { key: 'candidates', label: 'Thí sinh & SBD', icon: 'users', period: true },
    { key: 'supervision', label: 'Giám thị', icon: 'shield', period: true },
    { key: 'print', label: 'In ấn & nhật ký', icon: 'print', period: true },
] as const;
type TabKey = (typeof TABS)[number]['key'];
const LS_PERIOD = 'ex_period_id';

export default function ExamApp() {
    return <ToastProvider><Shell /></ToastProvider>;
}

function Login({ onDone }: { onDone: () => void }) {
    const [u, setU] = useState(''); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const submit = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await loginStaff(u.trim(), pw); onDone(); } catch (x) { setErr(errorMessage(x)); } finally { setBusy(false); } };
    return (
        <form onSubmit={submit} className={`${s.card} ${s.loginCard}`}>
            <h3>Đăng nhập tài khoản Giáo vụ</h3>
            <p className={s.muted}>Phiên đăng nhập đã hết hạn hoặc chưa có. Hãy đăng nhập lại để xem và quản lý lịch thi.</p>
            <input className={s.input} placeholder="Tên đăng nhập / Email" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" required />
            <input className={s.input} type="password" placeholder="Mật khẩu" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
            {err && <div className={s.errLine}>{err}</div>}
            <button className={`${s.btn} ${s.primary}`} disabled={busy} type="submit">{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        </form>
    );
}

function pickDefault(list: Period[], today: string): number | null {
    if (!list.length) return null;
    const live = list.find((p) => p.status !== 'closed' && p.end_date >= today && p.start_date <= today);
    const soon = [...list].filter((p) => p.end_date >= today).sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
    return (live ?? soon ?? list[0]).id;
}

function Shell() {
    const [tab, setTab] = useState<TabKey>('overview');
    const [tick, setTick] = useState(0); const [noToken, setNoToken] = useState(false);
    const [me, setMe] = useState<Me | null>(null); const [lk, setLk] = useState<Lookups | null>(null); const [yearId, setYearId] = useState(0);
    const [periods, setPeriods] = useState<Period[]>([]); const [periodId, setPid] = useState<number | null>(null); const [plErr, setPlErr] = useState('');
    const boot = useAsync<true>();

    const start = useCallback(() => boot.run(async () => {
        try {
            const m = await exApi.me(); const l = await exApi.lookups();
            setMe(m); setLk(l); setYearId((c) => c || (l.years.find((y) => y.is_current)?.id ?? l.years[0]?.id ?? 0));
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

    // danh sách kỳ thi của năm học đang chọn
    useEffect(() => {
        if (!yearId || !lk) return;
        let live = true;
        exApi.periods(yearId).then((list) => {
            if (!live) return;
            setPeriods(list); setPlErr('');
            setPid((cur) => {
                if (cur && list.some((p) => p.id === cur)) return cur;
                let saved = 0; try { saved = Number(localStorage.getItem(LS_PERIOD)) || 0; } catch { /* bỏ qua */ }
                return list.some((p) => p.id === saved) ? saved : pickDefault(list, lk.today);
            });
        }).catch((e) => { if (live) setPlErr(errorMessage(e)); });
        return () => { live = false; };
    }, [yearId, lk, tick]);

    const setPeriodId = useCallback((id: number) => { setPid(id); try { localStorage.setItem(LS_PERIOD, String(id)); } catch { /* bỏ qua */ } }, []);
    const reload = useCallback(() => setTick((t) => t + 1), []);
    const goTab = useCallback((t: string) => {
        if (!TABS.some((x) => x.key === t)) return;
        setTab(t as TabKey);
        try { window.history.replaceState(null, '', '#' + t); } catch { /* bỏ qua */ }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    const period = useMemo(() => periods.find((p) => p.id === periodId) ?? null, [periods, periodId]);
    const ctx: ExCtx | null = useMemo(() => (me && lk && yearId ? { me, lk, yearId, setYearId, periods, period, setPeriodId, tick, reload, goTab } : null), [me, lk, yearId, periods, period, setPeriodId, tick, reload, goTab]);

    if (!ctx) {
        const failed = noToken || !!boot.error;
        return (
            <div className={s.root}>
                {failed ? <div className={s.stack}><ErrorBox message={noToken ? 'Chưa đăng nhập bằng tài khoản có quyền gọi API.' : boot.error} onRetry={noToken ? undefined : start} />{noToken && <Login onDone={() => { setNoToken(false); start(); }} />}</div>
                    : <div className={s.stack}><Skeleton h={90} /><Skeleton h={260} /></div>}
            </div>
        );
    }
    const cur = TABS.find((t) => t.key === tab)!;
    const year = lk!.years.find((y) => y.id === yearId);

    return (
        <Ctx.Provider value={ctx}>
            <div className={s.root}>
                <header className={`${s.pageHead} ${s.noPrint}`}>
                    <div>
                        <h1>Lịch thi</h1>
                        <p>Năm học {year?.label ?? '—'} · Hôm nay {dmy(lk!.today)} · {me!.full_name}</p>
                    </div>
                    <div className={s.toolRight}>
                        <select className={s.input} value={yearId} onChange={(e) => { setYearId(Number(e.target.value)); setPid(null); }} aria-label="Năm học">{lk!.years.map((y) => <option key={y.id} value={y.id}>Năm học {y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select>
                        <button className={s.iconBtn} onClick={reload} aria-label="Làm mới dữ liệu" title="Làm mới"><Icon name="refresh" /></button>
                    </div>
                </header>
                <div className={`${s.toolbar} ${s.noPrint}`}>
                    <nav className={s.tabs} aria-label="Chức năng lịch thi">
                        {TABS.map((t) => <button key={t.key} className={tab === t.key ? s.tabOn : ''} onClick={() => goTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}><Icon name={t.icon} size={16} /><span>{t.label}</span></button>)}
                    </nav>
                </div>
                {cur.period && (
                    <section className={`${s.periodBar} ${s.noPrint}`} aria-label="Kỳ thi đang làm việc">
                        {periods.length === 0 ? <span className={s.muted}>Năm học này chưa có kỳ thi. <button className={s.link} onClick={() => goTab('periods')}>Tạo kỳ thi mới</button></span> : (
                            <>
                                <div className={s.periodPick}>
                                    <label htmlFor="ex-period">Kỳ thi</label>
                                    <select id="ex-period" className={s.input} value={periodId ?? ''} onChange={(e) => setPeriodId(Number(e.target.value))}>{periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({dmy(p.start_date)})</option>)}</select>
                                    {period && <Chip tone={period.status === 'draft' ? 'mute' : period.status === 'closed' ? 'info' : 'ok'}>{period.status_label}</Chip>}
                                </div>
                                {period && <Steps p={period} onGo={goTab} />}
                            </>
                        )}
                    </section>
                )}
                {plErr && <ErrorBox message={plErr} onRetry={reload} />}
                <main key={tab}>
                    {tab === 'overview' && <OverviewTab />}
                    {tab === 'periods' && <PeriodsTab />}
                    {tab === 'schedule' && <ScheduleTab />}
                    {tab === 'rooms' && <RoomsTab />}
                    {tab === 'candidates' && <CandidatesTab />}
                    {tab === 'supervision' && <SupervisionTab />}
                    {tab === 'print' && <PrintTab />}
                </main>
            </div>
        </Ctx.Provider>
    );
}