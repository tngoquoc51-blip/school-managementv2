'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import s from './hs.module.css';
import { api, errorMessage } from './api';
import { Provider } from './ctx';
import { buildIcs, countdown, download, fmtDate, KIND_LABEL, parseLocal, serverNowMs, two } from './format';
import type { FlatItem, Overview } from './types';
import { ErrorBox, Icon, Skeleton, ToastProvider, useToast } from './ui';
import ItemDrawer from './components/ItemDrawer';
import { KindTag } from './components/bits';
import OverviewTab from './tabs/OverviewTab';
import ScheduleTab from './tabs/ScheduleTab';
import TicketTab from './tabs/TicketTab';
import StudyTab from './tabs/StudyTab';
import PeriodsTab from './tabs/PeriodsTab';

const TABS = [
    { id: 'overview', label: 'Tổng quan', icon: 'dash' },
    { id: 'schedule', label: 'Lịch thi', icon: 'calendar' },
    { id: 'ticket', label: 'Giấy báo dự thi', icon: 'ticket' },
    { id: 'study', label: 'Ôn tập & chuẩn bị', icon: 'target' },
    { id: 'periods', label: 'Kỳ thi của tôi', icon: 'history' },
] as const;
type TabId = (typeof TABS)[number]['id'];
const readTab = (): TabId => {
    if (typeof window === 'undefined') return 'overview';
    const h = window.location.hash.replace('#', '');
    return (TABS.find((t) => t.id === h)?.id || 'overview') as TabId;
};

export default function StudentExamApp() {
    return <ToastProvider><Inner /></ToastProvider>;
}

function Inner() {
    const toast = useToast();
    const pathname = usePathname() || '';
    const [tab, setTab] = useState<TabId>('overview');
    const [yearId, setYearId] = useState<number | null>(null);
    const [ov, setOv] = useState<Overview | null>(null);
    const [err, setErr] = useState('');
    const [loading, setLoading] = useState(true);
    const [item, setItem] = useState<FlatItem | null>(null);
    const [focusPeriod, setFocusPeriod] = useState<number | null>(null);
    const offset = useRef(0);
    const [nowMs, setNowMs] = useState(() => Date.now());

    useEffect(() => { setTab(readTab()); const h = () => setTab(readTab()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);

    const load = useCallback(async (quiet = false) => {
        if (!quiet) setLoading(true);
        setErr('');
        try {
            const d = await api.overview(yearId);
            offset.current = serverNowMs(d.now) - Date.now();
            setOv(d);
        } catch (e) { setErr(errorMessage(e)); }
        finally { setLoading(false); }
    }, [yearId]);
    useEffect(() => { void load(); }, [load]);

    // Đồng hồ chạy theo giờ máy chủ; tự tải lại khi quay lại tab trình duyệt.
    useEffect(() => {
        const t = setInterval(() => setNowMs(Date.now() + offset.current), 1000);
        const v = () => { if (document.visibilityState === 'visible') void load(true); };
        document.addEventListener('visibilitychange', v);
        return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); };
    }, [load]);

    const goTab = useCallback((t: string, periodId?: number) => {
        if (periodId !== undefined) setFocusPeriod(periodId);
        window.location.hash = t; setTab(t as TabId);
    }, []);

    const scheduleHref = useMemo(() => { const p = pathname.replace(/\/+$/, '').split('/'); p.pop(); return p.join('/') || '/'; }, [pathname]);

    if (loading && !ov) return <div className={s.root}><Skeleton h={190} /><Skeleton h={60} /><Skeleton h={320} /></div>;
    if (err && !ov) return <div className={s.root}><ErrorBox message={err} onRetry={() => void load()} /></div>;
    if (!ov) return null;

    return (
        <Provider value={{ ov, nowMs, reload: () => load(true), openItem: setItem, goTab, focusPeriod, scheduleHref }}>
            <div className={s.root}>
                <Hero ov={ov} nowMs={nowMs} onOpen={setItem} />
                <div className={s.toolbar}>
                    <nav className={s.tabs} aria-label="Chức năng lịch thi">
                        {TABS.map((t) => (
                            <button key={t.id} className={tab === t.id ? s.tabOn : ''} onClick={() => goTab(t.id)}><Icon name={t.icon} size={16} />{t.label}</button>
                        ))}
                    </nav>
                    <div className={s.toolRight}>
                        {ov.enrollments.length > 1 && (
                            <select className={s.input} value={ov.year?.year_id ?? ''} onChange={(e) => setYearId(Number(e.target.value))} aria-label="Năm học">
                                {ov.enrollments.map((e) => <option key={e.year_id} value={e.year_id}>Năm học {e.year_label} · Lớp {e.class_name}</option>)}
                            </select>
                        )}
                        <button className={s.iconBtn} title="Làm mới" aria-label="Làm mới" onClick={() => { void load(true); toast('info', 'Đã cập nhật dữ liệu mới nhất'); }}><Icon name="refresh" size={17} /></button>
                    </div>
                </div>
                {err && <ErrorBox message={err} onRetry={() => void load(true)} />}
                {!ov.year ? (
                    <div className={s.emptyBig}><Icon name="info" size={34} /><b>Chưa có thông tin lớp học</b><span>Tài khoản của bạn chưa được xếp lớp trong hệ thống. Vui lòng liên hệ giáo vụ.</span></div>
                ) : (
                    <>
                        {tab === 'overview' && <OverviewTab />}
                        {tab === 'schedule' && <ScheduleTab />}
                        {tab === 'ticket' && <TicketTab />}
                        {tab === 'study' && <StudyTab />}
                        {tab === 'periods' && <PeriodsTab onYear={setYearId} />}
                    </>
                )}
                {item && <ItemDrawer item={item} onClose={() => setItem(null)} />}
            </div>
        </Provider>
    );
}

function Hero({ ov, nowMs, onOpen }: { ov: Overview; nowMs: number; onOpen: (i: FlatItem) => void }) {
    const nx = ov.next;
    const start = nx ? parseLocal(nx.date, nx.start) : 0;
    const end = nx ? parseLocal(nx.date, nx.end) : 0;
    const running = !!nx && nowMs >= start && nowMs < end;
    const cd = countdown((start - nowMs) / 1000);
    return (
        <header className={s.hero}>
            <div className={s.heroMain}>
                <span className={s.eyebrow}>Cổng thông tin học sinh · Học tập</span>
                <h1>Lịch thi</h1>
                <p>{ov.student.full_name} · Mã {ov.student.code}{ov.year ? ` · Lớp ${ov.year.class_name} · Năm học ${ov.year.year_label}` : ''}</p>
                <div className={s.heroStats}>
                    <span><b>{ov.stats.upcoming}</b> buổi sắp tới</span>
                    <span><b>{ov.stats.done}</b> đã thi</span>
                    <span><b>{ov.stats.ready_pct}%</b> sẵn sàng</span>
                </div>
            </div>
            {nx ? (
                <div className={`${s.heroNext} ${running ? s.heroLive : ''}`}>
                    <span className={s.nextTag}>{running ? 'ĐANG THI' : nx.status === 'today' ? 'HÔM NAY' : 'BUỔI THI GẦN NHẤT'}</span>
                    <b className={s.nextSubj}>{nx.subject}</b>
                    <span className={s.nextMeta}>{nx.weekday}, {fmtDate(nx.date)} · {nx.start}–{nx.end}{nx.room ? ` · Phòng ${nx.room.code}` : ''}{nx.sbd ? ` · SBD ${nx.sbd}` : ''}</span>
                    {!running && (
                        <div className={s.clock} role="timer" aria-label="Đếm ngược đến giờ thi">
                            {[[cd.d, 'ngày'], [cd.h, 'giờ'], [cd.m, 'phút'], [cd.s, 'giây']].map(([v, l]) => <div key={l as string}><b>{two(v as number)}</b><i>{l}</i></div>)}
                        </div>
                    )}
                    <div className={s.btnRow}>
                        <button className={`${s.btn} ${s.light}`} onClick={() => onOpen(nx)}>Xem chi tiết</button>
                        <button className={`${s.btn} ${s.ghostLight}`} onClick={() => download('lich-thi-sap-toi.ics', 'text/calendar', buildIcs(ov.upcoming, 'Lịch thi'))}><Icon name="calendar" size={15} />Thêm vào lịch</button>
                    </div>
                </div>
            ) : (
                <div className={`${s.heroNext} ${s.heroIdle}`}>
                    <span className={s.nextTag}>KHÔNG CÒN LỊCH SẮP TỚI</span>
                    <b className={s.nextSubj}>{ov.stats.total ? 'Bạn đã hoàn thành các buổi thi' : 'Chưa có lịch thi được công bố'}</b>
                    <span className={s.nextMeta}>{ov.stats.total ? `${ov.stats.done} buổi thi trong năm học ${ov.year?.year_label ?? ''}` : 'Khi nhà trường công bố kỳ thi mới, lịch sẽ hiện tại đây.'}</span>
                    {ov.periods[0] && <div className={s.btnRow}><span className={s.nextMeta}><KindTag kind={ov.periods[0].kind} /> {ov.periods[0].name} · {KIND_LABEL[ov.periods[0].kind]}</span></div>}
                </div>
            )}
        </header>
    );
}