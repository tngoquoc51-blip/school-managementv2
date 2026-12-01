'use client';
import './leaves.css';
import { useCallback, useState } from 'react';
import { Overview, Toast, useGet } from './_lib/lv';
import InboxTab from './_components/InboxTab';
import CalendarTab from './_components/CalendarTab';
import StatsTab from './_components/StatsTab';

type T = { id: number; m: string; k: 'ok' | 'err'; t?: string };

/** Duyệt đơn xin nghỉ (GVCN) — dữ liệu thật từ /api/gv/teacher/homeroom/lv/* (sm_att_leaves, sm_enrollments, sm_att_records). */
export default function HomeroomLeavesPage() {
    const [tab, setTab] = useState<'inbox' | 'calendar' | 'stats'>('inbox');
    const [tick, setTick] = useState(0);
    const [toasts, setToasts] = useState<T[]>([]);
    const toast: Toast = useCallback((m, k = 'ok', t) => {
        const id = Date.now() + Math.random();
        setToasts((l) => [...l.slice(-3), { id, m, k, t }]);
        setTimeout(() => setToasts((l) => l.filter((x) => x.id !== id)), k === 'err' ? 6500 : 3800);
    }, []);
    const reload = useCallback(() => setTick((n) => n + 1), []);
    const { data: ov, err, reload: retry } = useGet<Overview>('overview', {}, tick);

    if (err) return <div className="lv"><div className="lv-card lv-empty">{err}<br /><br /><button className="lv-btn pri" onClick={retry}>Thử lại</button></div></div>;
    if (!ov) return <div className="lv"><div className="lv-empty">Đang tải đơn xin nghỉ…</div></div>;
    const c = ov.counts;

    return (
        <div className="lv">
            <header className="lv-hero">
                <h1>Duyệt đơn xin nghỉ</h1>
                <p>Lớp {ov.class.name} · {ov.class.students} học sinh · duyệt đơn sẽ tự chuyển các buổi vắng không phép trong khoảng ngày nghỉ thành vắng có phép.</p>
                <div className="lv-kpis">
                    <div className={`lv-kpi ${c.pending ? 'hot' : ''}`}><b>{c.pending}</b><span>Đơn chờ duyệt{c.overdue ? ` (${c.overdue} quá hạn)` : ''}</span></div>
                    <div className="lv-kpi"><b>{c.approved}</b><span>Đã duyệt</span></div>
                    <div className="lv-kpi"><b>{c.rejected}</b><span>Đã từ chối</span></div>
                    <div className="lv-kpi"><b>{ov.on_leave.length}</b><span>Đang nghỉ hôm nay</span></div>
                    <div className="lv-kpi"><b>{ov.avg_hours === null ? '—' : ov.avg_hours < 48 ? `${ov.avg_hours} giờ` : `${Math.round(ov.avg_hours / 24)} ngày`}</b><span>Thời gian xử lý trung bình</span></div>
                </div>
                {ov.alerts.length > 0 && <div style={{ marginBottom: 14 }}>{ov.alerts.slice(0, 3).map((a, i) => <div key={i} className={`lv-note ${a.level === 'bad' ? 'b' : a.level === 'warn' ? 'w' : ''}`} style={{ margin: '6px 0' }}>{a.level === 'bad' ? '⛔' : a.level === 'warn' ? '⚠️' : 'ℹ️'} {a.text}</div>)}</div>}
                <nav className="lv-tabs">
                    <button className={tab === 'inbox' ? 'on' : ''} onClick={() => setTab('inbox')}>Đơn xin nghỉ</button>
                    <button className={tab === 'calendar' ? 'on' : ''} onClick={() => setTab('calendar')}>Lịch nghỉ</button>
                    <button className={tab === 'stats' ? 'on' : ''} onClick={() => setTab('stats')}>Thống kê</button>
                </nav>
            </header>
            <main>
                {tab === 'inbox' && <InboxTab ov={ov} tick={tick} reload={reload} toast={toast} />}
                {tab === 'calendar' && <CalendarTab tick={tick} />}
                {tab === 'stats' && <StatsTab ov={ov} />}
            </main>
            <div className="lv-toasts">{toasts.map((t) => <div key={t.id} className={`lv-toast ${t.k === 'err' ? 'err' : ''}`}>{t.t && <b>{t.t}</b>}{t.m}</div>)}</div>
        </div>
    );
}