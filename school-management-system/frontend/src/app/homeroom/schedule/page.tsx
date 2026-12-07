'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import '@/components/homeroom/schedule/schedule.css';
import { scheduleApi } from '@/components/homeroom/schedule/api';
import { AuditPanel, ExamsPanel, StatsPanel, TeachersPanel } from '@/components/homeroom/schedule/InfoPanels';
import LessonDrawer from '@/components/homeroom/schedule/LessonDrawer';
import NoticeModal from '@/components/homeroom/schedule/NoticeModal';
import RequestsPanel, { RequestModal } from '@/components/homeroom/schedule/RequestsPanel';
import { ToastProvider, useToast } from '@/components/homeroom/schedule/Toast';
import type { Context, WeekData } from '@/components/homeroom/schedule/types';
import WeekGrid from '@/components/homeroom/schedule/WeekGrid';
import { colorVars, downloadCsv, isoToday, WEEKDAY_SHORT } from '@/components/homeroom/schedule/util';

type Tab = 'week' | 'requests' | 'teachers' | 'stats' | 'exams' | 'audit';

export default function HomeroomSchedulePage() {
    return (
        <ToastProvider>
            <ScheduleScreen />
        </ToastProvider>
    );
}

function ScheduleScreen() {
    const toast = useToast();
    const [ctx, setCtx] = useState<Context | null>(null);
    const [ctxError, setCtxError] = useState<string | null>(null);
    const [classId, setClassId] = useState<number | null>(null);
    const [date, setDate] = useState(isoToday());
    const [week, setWeek] = useState<WeekData | null>(null);
    const [loading, setLoading] = useState(false);
    const [tab, setTab] = useState<Tab>('week');
    const [subjectFilter, setSubjectFilter] = useState<number | null>(null);
    const [open, setOpen] = useState<{ date: string; period: number } | null>(null);
    const [reqPreset, setReqPreset] = useState<{ cs_id: number; date: string; period: number } | null>(null);
    const [showReq, setShowReq] = useState(false);
    const [showNotice, setShowNotice] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);

    const loadCtx = useCallback(async () => {
        setCtxError(null);
        try {
            const c = await scheduleApi.context();
            setCtx(c);
            setClassId((prev) => prev ?? c.classes[0]?.id ?? null);
        } catch (e: any) {
            setCtxError(e.message);
        }
    }, []);

    useEffect(() => { loadCtx(); }, [loadCtx]);

    const loadWeek = useCallback(async () => {
        if (!classId) return;
        setLoading(true);
        try {
            setWeek(await scheduleApi.week(classId, date));
        } catch (e: any) {
            toast.error('Không tải được thời khóa biểu', e.message);
        } finally {
            setLoading(false);
        }
    }, [classId, date]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { loadWeek(); }, [loadWeek]);

    const refreshAll = () => { setRefreshKey((k) => k + 1); loadWeek(); };

    const cls = ctx?.classes.find((c) => c.id === classId) || null;

    const subjects = useMemo(() => {
        const m = new Map<number, { id: number; name: string; color: string }>();
        week?.cells.forEach((c) => m.set(c.subject.id, c.subject));
        return Array.from(m.values());
    }, [week]);

    function exportCsv() {
        if (!week || !ctx || !cls) return;
        const head = ['Tiết', ...week.days.map((d) => `${WEEKDAY_SHORT[d.weekday]} ${d.date.slice(8, 10)}/${d.date.slice(5, 7)}`)];
        const rows = ctx.periods.map((p) => [
            `Tiết ${p.period} (${p.start}-${p.end})`,
            ...week.days.map((d) => {
                const c = week.cells.find((x) => x.weekday === d.weekday && x.period === p.period);
                return c ? `${c.subject.name} - ${c.sub ? 'Dạy thay: ' + c.sub.name : c.teacher.name}${c.room ? ' - ' + c.room : ''}` : '';
            }),
        ]);
        downloadCsv(`TKB_${cls.name}_${week.week.start}.csv`, [head, ...rows]);
        toast.success('Đã xuất file CSV', `TKB lớp ${cls.name}, tuần ${week.week.label}`);
    }

    function openRequest(cell?: { cs_id: number; date: string; period: number }) {
        setReqPreset(cell ? { cs_id: cell.cs_id, date: cell.date, period: cell.period } : null);
        setShowReq(true);
    }

    if (ctxError) {
        return (
            <div className="hrs-root"><div className="hrs-state">
                <h2>Không tải được dữ liệu</h2><p>{ctxError}</p>
                <button className="hrs-btn hrs-btn--primary" onClick={loadCtx}>Thử lại</button>
            </div></div>
        );
    }
    if (!ctx) return <div className="hrs-root"><div className="hrs-loading hrs-loading--page"><span className="hrs-spinner" /> Đang tải thời khóa biểu…</div></div>;
    if (!cls) {
        return (
            <div className="hrs-root"><div className="hrs-state">
                <h2>Chưa có lớp chủ nhiệm</h2>
                <p>Tài khoản của bạn chưa được phân công chủ nhiệm lớp nào trong năm học {ctx.year?.label}. Vui lòng liên hệ giáo vụ.</p>
            </div></div>
        );
    }

    const s = week?.summary;
    const tabs: [Tab, string, number?][] = [
        ['week', 'Lịch tuần'],
        ['requests', 'Yêu cầu', s?.pending_requests],
        ['teachers', 'Giáo viên'],
        ['stats', 'Thống kê'],
        ['exams', 'Lịch thi', s?.exams],
        ['audit', 'Nhật ký'],
    ];

    return (
        <div className="hrs-root">
            <header className="hrs-hero">
                <div className="hrs-hero__title">
                    <small>Giáo viên chủ nhiệm · {ctx.year?.label} · {ctx.semester?.name}</small>
                    <h1>Thời khóa biểu lớp {cls.name}</h1>
                    <p>
                        GVCN: <b>{cls.homeroom_name || 'Chưa phân công'}</b> · Sĩ số <b>{cls.student_count}</b>/{cls.capacity}
                        {cls.room ? <> · Phòng <b>{cls.room}</b></> : null}
                    </p>
                </div>
                <div className="hrs-hero__tools">
                    {ctx.classes.length > 1 && (
                        <select className="hrs-input hrs-input--light" value={classId ?? ''} onChange={(e) => { setClassId(Number(e.target.value)); setSubjectFilter(null); }} aria-label="Chọn lớp">
                            {ctx.classes.map((c) => <option key={c.id} value={c.id}>Lớp {c.name}{c.homeroom_name ? ` — ${c.homeroom_name}` : ''}</option>)}
                        </select>
                    )}
                    <button className="hrs-btn hrs-btn--glass" onClick={() => setShowNotice(true)}>Gửi thông báo lớp</button>
                    <button className="hrs-btn hrs-btn--glass" onClick={exportCsv} disabled={!week}>Xuất CSV</button>
                    <button className="hrs-btn hrs-btn--glass" onClick={() => window.print()}>In</button>
                    <button className="hrs-btn hrs-btn--glass" onClick={refreshAll} title="Tải lại dữ liệu">↻</button>
                </div>
            </header>

            {ctx.locked && <div className="hrs-alert hrs-alert--warn hrs-banner"><b>Thời khóa biểu đang bị khóa.</b> {ctx.lock_note || 'Giáo vụ đang rà soát, chưa thể gửi yêu cầu thay đổi.'}</div>}

            <section className="hrs-kpirow">
                <Kpi label="Tiết/tuần" value={s?.lessons} tone="blue" />
                <Kpi label="Đã điểm danh" value={s ? `${s.taken}/${s.lessons}` : undefined} tone="ok" />
                <Kpi label="Giáo viên bộ môn" value={s?.teachers} tone="violet" />
                <Kpi label="Tiết dạy thay" value={s?.substitutions} tone="warn" />
                <Kpi label="Yêu cầu chờ duyệt" value={s?.pending_requests} tone="info" />
                <Kpi label="Bài thi trong tuần" value={s?.exams} tone="bad" />
            </section>

            <nav className="hrs-mainTabs" role="tablist">
                {tabs.map(([k, label, badge]) => (
                    <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>
                        {label}{badge ? <em>{badge}</em> : null}
                    </button>
                ))}
            </nav>

            {tab === 'week' && (
                <section className="hrs-panel">
                    <div className="hrs-weekbar">
                        <div className="hrs-weekbar__nav">
                            <button className="hrs-btn" onClick={() => week && setDate(week.week.prev)} disabled={!week}>‹ Tuần trước</button>
                            <button className="hrs-btn" onClick={() => setDate(isoToday())}>Hôm nay</button>
                            <button className="hrs-btn" onClick={() => week && setDate(week.week.next)} disabled={!week}>Tuần sau ›</button>
                        </div>
                        <div className="hrs-weekbar__label">
                            <b>Tuần {week?.week.iso_week}</b><span>{week?.week.label}</span>
                        </div>
                        <input type="date" className="hrs-input" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Chọn ngày" />
                    </div>

                    <div className="hrs-legend">
                        <button className={subjectFilter === null ? 'is-active' : ''} onClick={() => setSubjectFilter(null)}>Tất cả môn</button>
                        {subjects.map((sub) => (
                            <button key={sub.id} style={colorVars(sub.color)} className={subjectFilter === sub.id ? 'is-active' : ''} onClick={() => setSubjectFilter(subjectFilter === sub.id ? null : sub.id)}>
                                <span className="hrs-dot" />{sub.name}
                            </button>
                        ))}
                    </div>

                    {loading && !week ? <div className="hrs-loading"><span className="hrs-spinner" /> Đang tải lịch tuần…</div> : week && (
                        <div className={loading ? 'hrs-fade' : ''}>
                            <WeekGrid data={week} periods={ctx.periods} highlightSubject={subjectFilter} onOpen={(c) => setOpen({ date: c.date, period: c.period })} />
                        </div>
                    )}
                    <p className="hrs-muted hrs-small">Nhấn vào một tiết để xem danh sách học sinh, điểm danh, ghi chú và gửi yêu cầu đổi tiết.</p>
                </section>
            )}

            {tab === 'requests' && classId && (
                <RequestsPanel classId={classId} locked={ctx.locked} refreshKey={refreshKey} onNew={() => openRequest()} onChanged={loadWeek} />
            )}
            {tab === 'teachers' && classId && <TeachersPanel classId={classId} refreshKey={refreshKey} />}
            {tab === 'stats' && classId && <StatsPanel classId={classId} refreshKey={refreshKey} />}
            {tab === 'exams' && classId && <ExamsPanel classId={classId} refreshKey={refreshKey} />}
            {tab === 'audit' && classId && <AuditPanel classId={classId} refreshKey={refreshKey} />}

            {open && classId && (
                <LessonDrawer
                    classId={classId} date={open.date} period={open.period} locked={ctx.locked}
                    onClose={() => setOpen(null)} onChanged={refreshAll}
                    onRequest={(l) => { setOpen(null); openRequest({ cs_id: l.cs_id, date: l.date, period: l.period }); }}
                />
            )}
            {showReq && classId && week && (
                <RequestModal
                    classId={classId} cells={week.cells} periods={ctx.periods} preset={reqPreset}
                    onClose={() => setShowReq(false)} onSaved={() => { setShowReq(false); refreshAll(); setTab('requests'); }}
                />
            )}
            {showNotice && classId && (
                <NoticeModal classId={classId} className={cls.name} weekLabel={week?.week.label || ''} studentCount={cls.student_count} onClose={() => setShowNotice(false)} />
            )}
        </div>
    );
}

function Kpi({ label, value, tone }: { label: string; value?: number | string; tone: string }) {
    return (
        <div className={`hrs-kpicard hrs-kpicard--${tone}`}>
            <b>{value ?? '–'}</b>
            <span>{label}</span>
        </div>
    );
}